import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateParkingFee } from "@/domain/tariffs/calculateFee";

export async function GET(
  _request: Request,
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

  const { id } = await params;
  const session = await prisma.parkingSession.findFirst({
    where: {
      id,
      parkingId: parking.id,
      status: "ACTIVE",
    },
    include: {
      subscription: {
        select: {
          id: true,
          customerName: true,
          customerPhone: true,
          endDate: true,
          status: true,
        },
      },
    },
  });

  if (!session) {
    return NextResponse.json(
      { error: "Vehículo no encontrado o ya registró salida." },
      { status: 404 }
    );
  }

  const rule = await prisma.tariffRule.findUnique({
    where: {
      parkingId_vehicleType: {
        parkingId: parking.id,
        vehicleType: session.vehicleType,
      },
    },
  });

  if (!rule) {
    return NextResponse.json(
      { error: "Configura primero una tarifa para este tipo de vehículo." },
      { status: 400 }
    );
  }

  const now = new Date();
  let hasActiveSubscription =
    session.subscription !== null &&
    session.subscription.status === "ACTIVE" &&
    session.subscription.endDate >= now;

  if (!hasActiveSubscription && session.plate) {
    const activeSub = await prisma.monthlySubscription.findFirst({
      where: {
        parkingId: parking.id,
        plate: session.plate,
        status: "ACTIVE",
        startDate: { lte: now },
        endDate: { gte: now },
      },
      select: { id: true },
    });
    hasActiveSubscription = activeSub !== null;
  }

  const quote = calculateParkingFee({
    entryAt: session.entryAt,
    exitAt: now,
    rule: {
      vehicleType: rule.vehicleType,
      billingMode: rule.billingMode,
      unitPriceCop: rule.unitPriceCop,
      fractionMinutes: rule.fractionMinutes,
      firstHourPriceCop: rule.firstHourPriceCop,
      graceMinutes: rule.graceMinutes,
      dailyCapCop: rule.dailyCapCop,
      nightFlatPriceCop: rule.nightFlatPriceCop,
      nightStartHour: rule.nightStartHour,
      nightEndHour: rule.nightEndHour,
      roundingStepCop: rule.roundingStepCop,
    },
    hasActiveSubscription,
    timezone: parking.timezone,
  });

  return NextResponse.json({
    session,
    quote,
    serverTime: now.toISOString(),
    hasActiveSubscription,
  });
}
