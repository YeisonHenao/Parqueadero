import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateSubscriptionSchema } from "@/domain/subscriptions/schemas";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await getActiveSessionFromDb();

  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (result.status === "SUSPENDED") {
    return NextResponse.json(
      { error: "Suscripción suspendida" },
      { status: 403 }
    );
  }

  const { user, parking } = result.context;
  if (!parking || user.role !== "OWNER") {
    return NextResponse.json(
      { error: "Solo el dueño puede editar o cancelar mensualidades." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const { id } = await params;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.monthlySubscription.findFirst({
        where: { id, parkingId: parking.id },
      });

      if (!existing) return null;

      const updated = await tx.monthlySubscription.update({
        where: { id: existing.id },
        data: {
          customerName: parsed.data.customerName ?? existing.customerName,
          customerPhone:
            parsed.data.customerPhone !== undefined
              ? parsed.data.customerPhone?.trim() || null
              : existing.customerPhone,
          priceCop: parsed.data.priceCop ?? existing.priceCop,
          status: parsed.data.status ?? existing.status,
          notes:
            parsed.data.notes !== undefined
              ? parsed.data.notes?.trim() || null
              : existing.notes,
        },
      });

      const metadata: Prisma.InputJsonObject = {
        plate: existing.plate,
        before: {
          customerName: existing.customerName,
          customerPhone: existing.customerPhone,
          priceCop: existing.priceCop,
          status: existing.status,
        },
        after: {
          customerName: updated.customerName,
          customerPhone: updated.customerPhone,
          priceCop: updated.priceCop,
          status: updated.status,
        },
      };

      await tx.auditLog.create({
        data: {
          parkingId: parking.id,
          userId: user.id,
          action: "SUBSCRIPTION_EDITED",
          entityType: "MonthlySubscription",
          entityId: updated.id,
          metadata,
        },
      });

      return updated;
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Mensualidad no encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      subscription: {
        ...outcome,
        startDate: outcome.startDate.toISOString(),
        endDate: outcome.endDate.toISOString(),
        createdAt: outcome.createdAt.toISOString(),
        updatedAt: outcome.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Error en PATCH /api/subscriptions/[id]:", error);
    return NextResponse.json(
      { error: "No fue posible actualizar la mensualidad." },
      { status: 500 }
    );
  }
}
