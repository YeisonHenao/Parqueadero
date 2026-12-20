import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeNextPeriodDates } from "@/domain/subscriptions/helpers";
import { renewSubscriptionSchema } from "@/domain/subscriptions/schemas";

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
  const parsed = renewSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de renovación inválidos" },
      { status: 400 }
    );
  }

  const { id } = await params;
  const now = new Date();

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.monthlySubscription.findFirst({
        where: { id, parkingId: parking.id },
      });

      if (!existing) {
        return null;
      }

      // No quitar días si el vecino renueva antes de que venza
      const baseDate = existing.endDate > now ? existing.endDate : now;
      const { startDate, endDate } = computeNextPeriodDates(
        parsed.data.planType,
        baseDate
      );

      const updated = await tx.monthlySubscription.update({
        where: { id: existing.id },
        data: {
          planType: parsed.data.planType,
          priceCop: parsed.data.priceCop,
          startDate,
          endDate,
          status: "ACTIVE",
        },
      });

      if (parsed.data.priceCop > 0) {
        const openShift = await tx.shift.findFirst({
          where: {
            parkingId: parking.id,
            userId: user.id,
            status: "OPEN",
          },
          select: { id: true },
        });

        await tx.payment.create({
          data: {
            parkingId: parking.id,
            shiftId: openShift?.id ?? null,
            subscriptionId: updated.id,
            userId: user.id,
            amountCop: parsed.data.priceCop,
            method: parsed.data.method,
            paidAt: now,
          },
        });
      }

      if (updated.vehicleType !== "BIKE") {
        await tx.parkingSession.updateMany({
          where: {
            parkingId: parking.id,
            plate: updated.plate,
            status: "ACTIVE",
            subscriptionId: null,
          },
          data: { subscriptionId: updated.id },
        });
      }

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
    console.error("Error en POST /api/subscriptions/[id]/renew:", error);
    return NextResponse.json(
      { error: "No fue posible renovar la mensualidad." },
      { status: 500 }
    );
  }
}
