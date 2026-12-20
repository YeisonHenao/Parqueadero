import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateTenantSubscriptionSchema } from "@/domain/admin/schemas";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await getActiveSessionFromDb();
  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (result.status !== "OK" || result.context.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateTenantSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const { id } = await params;
  const now = new Date();

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.parking.findUnique({ where: { id } });
      if (!existing) return null;

      let nextEndsAt = existing.subscriptionEndsAt;
      if (parsed.data.extendDays) {
        const base =
          existing.subscriptionEndsAt && existing.subscriptionEndsAt > now
            ? existing.subscriptionEndsAt
            : now;
        nextEndsAt = new Date(
          base.getTime() + parsed.data.extendDays * 86_400_000
        );
      }

      const updated = await tx.parking.update({
        where: { id: existing.id },
        data: {
          subscriptionStatus: parsed.data.subscriptionStatus,
          subscriptionEndsAt: nextEndsAt,
        },
        include: {
          _count: { select: { users: true, sessions: true } },
          users: {
            where: { role: "OWNER" },
            take: 1,
            select: { name: true, identifier: true },
          },
        },
      });

      const metadata: Prisma.InputJsonObject = {
        before: {
          subscriptionStatus: existing.subscriptionStatus,
          subscriptionEndsAt: existing.subscriptionEndsAt
            ? existing.subscriptionEndsAt.toISOString()
            : null,
        },
        after: {
          subscriptionStatus: updated.subscriptionStatus,
          subscriptionEndsAt: updated.subscriptionEndsAt
            ? updated.subscriptionEndsAt.toISOString()
            : null,
        },
        extendDays: parsed.data.extendDays ?? null,
      };

      await tx.auditLog.create({
        data: {
          parkingId: existing.id,
          userId: result.context.user.id,
          action: "TENANT_STATUS_CHANGED",
          entityType: "Parking",
          entityId: existing.id,
          metadata,
        },
      });

      return {
        id: updated.id,
        name: updated.name,
        city: updated.city,
        address: updated.address,
        phone: updated.phone,
        capacityMotos: updated.capacityMotos,
        capacityCars: updated.capacityCars,
        capacityBikes: updated.capacityBikes,
        subscriptionStatus: updated.subscriptionStatus,
        subscriptionEndsAt: updated.subscriptionEndsAt
          ? updated.subscriptionEndsAt.toISOString()
          : null,
        usersCount: updated._count.users,
        sessionsCount: updated._count.sessions,
        owner: updated.users[0] ?? null,
      };
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Parqueadero no encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ parking: outcome });
  } catch (error) {
    console.error("Error en PATCH /api/admin/parkings/[id]:", error);
    return NextResponse.json(
      { error: "No fue posible actualizar la suscripción." },
      { status: 500 }
    );
  }
}
