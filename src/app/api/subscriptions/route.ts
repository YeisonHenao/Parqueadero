import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePlate } from "@/domain/plates";
import { computeNextPeriodDates } from "@/domain/subscriptions/helpers";
import { createSubscriptionSchema } from "@/domain/subscriptions/schemas";

export async function GET() {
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

  const subscriptions = await prisma.monthlySubscription.findMany({
    where: { parkingId: parking.id },
    orderBy: { endDate: "asc" },
  });

  return NextResponse.json({
    subscriptions: subscriptions.map((s) => ({
      ...s,
      startDate: s.startDate.toISOString(),
      endDate: s.endDate.toISOString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    serverTime: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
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
  const parsed = createSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const normalized = normalizePlate(parsed.data.plate ?? "");
  const plate =
    normalized.length > 0
      ? normalized
      : parsed.data.vehicleType === "BIKE"
        ? "BICI"
        : "";

  const now = new Date();
  const baseDate = parsed.data.startDate
    ? new Date(`${parsed.data.startDate}T00:00:00-05:00`)
    : now;
  const { startDate, endDate } = computeNextPeriodDates(
    parsed.data.planType,
    baseDate
  );

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      if (parsed.data.vehicleType !== "BIKE") {
        const duplicate = await tx.monthlySubscription.findFirst({
          where: {
            parkingId: parking.id,
            plate,
            status: "ACTIVE",
            endDate: { gte: now },
          },
          select: { id: true },
        });
        if (duplicate) {
          return { conflict: true as const };
        }
      }

      const sub = await tx.monthlySubscription.create({
        data: {
          parkingId: parking.id,
          plate,
          vehicleType: parsed.data.vehicleType,
          customerName: parsed.data.customerName,
          customerPhone: parsed.data.customerPhone?.trim() || null,
          planType: parsed.data.planType,
          priceCop: parsed.data.priceCop,
          startDate,
          endDate,
          status: "ACTIVE",
          notes: parsed.data.notes?.trim() || null,
        },
      });

      if (parsed.data.recordPayment && parsed.data.priceCop > 0) {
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
            subscriptionId: sub.id,
            userId: user.id,
            amountCop: parsed.data.priceCop,
            method: parsed.data.paymentMethod,
            paidAt: now,
          },
        });
      }

      // Vincular si el vehículo ya estaba adentro en patio
      if (parsed.data.vehicleType !== "BIKE") {
        await tx.parkingSession.updateMany({
          where: {
            parkingId: parking.id,
            plate,
            status: "ACTIVE",
            subscriptionId: null,
          },
          data: { subscriptionId: sub.id },
        });
      }

      return { conflict: false as const, subscription: sub };
    });

    if (outcome.conflict) {
      return NextResponse.json(
        {
          error: `Ya existe una mensualidad vigente para la placa ${plate}.`,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        subscription: {
          ...outcome.subscription,
          startDate: outcome.subscription.startDate.toISOString(),
          endDate: outcome.subscription.endDate.toISOString(),
          createdAt: outcome.subscription.createdAt.toISOString(),
          updatedAt: outcome.subscription.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error en POST /api/subscriptions:", error);
    return NextResponse.json(
      { error: "No fue posible crear la mensualidad." },
      { status: 500 }
    );
  }
}
