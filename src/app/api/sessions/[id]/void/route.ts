import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { voidSessionSchema } from "@/domain/sessions/schemas";

export async function POST(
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
  if (!parking || user.role === "SUPER_ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = voidSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Motivo inválido" },
      { status: 400 }
    );
  }

  const { id } = await params;
  const now = new Date();

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const session = await tx.parkingSession.findFirst({
        where: {
          id,
          parkingId: parking.id,
          status: "ACTIVE",
        },
      });

      if (!session) {
        return null;
      }

      const updated = await tx.parkingSession.update({
        where: { id: session.id },
        data: {
          status: "VOIDED",
          exitAt: now,
          exitUserId: user.id,
          calculatedAmountCop: 0,
          discountCop: 0,
          finalAmountCop: 0,
          voidOrDiscountReason: parsed.data.reason,
        },
        include: {
          payments: {
            select: { method: true, amountCop: true },
          },
        },
      });

      const metadata: Prisma.InputJsonObject = {
        ticketNumber: session.ticketNumber,
        plate: session.plate,
        vehicleType: session.vehicleType,
        reason: parsed.data.reason,
      };

      await tx.auditLog.create({
        data: {
          parkingId: parking.id,
          userId: user.id,
          action: "VOID_SESSION",
          entityType: "ParkingSession",
          entityId: session.id,
          metadata,
        },
      });

      return updated;
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Vehículo no encontrado o ya fue cerrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ session: outcome });
  } catch (error) {
    console.error("Error en POST /api/sessions/[id]/void:", error);
    return NextResponse.json(
      { error: "No fue posible anular el ingreso." },
      { status: 500 }
    );
  }
}
