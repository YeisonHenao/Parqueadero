import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateParkingFee } from "@/domain/tariffs/calculateFee";
import { checkoutSessionSchema } from "@/domain/sessions/schemas";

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
  const parsed = checkoutSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de cobro inválidos" },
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
        include: {
          subscription: {
            select: {
              id: true,
              endDate: true,
              status: true,
            },
          },
        },
      });

      if (!session) {
        return { errorStatus: 404 as const, error: "Vehículo no encontrado o ya registró salida." };
      }

      const rule = await tx.tariffRule.findUnique({
        where: {
          parkingId_vehicleType: {
            parkingId: parking.id,
            vehicleType: session.vehicleType,
          },
        },
      });

      if (!rule) {
        return {
          errorStatus: 400 as const,
          error: "Configura primero una tarifa para este tipo de vehículo.",
        };
      }

      let hasActiveSubscription =
        session.subscription !== null &&
        session.subscription.status === "ACTIVE" &&
        session.subscription.endDate >= now;

      if (!hasActiveSubscription && session.plate) {
        const activeSub = await tx.monthlySubscription.findFirst({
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

      const discountCop = parsed.data.discountCop;
      if (discountCop > quote.finalAmountCop) {
        return {
          errorStatus: 400 as const,
          error: "El descuento no puede superar el total calculado.",
        };
      }

      const finalAmountCop = quote.finalAmountCop - discountCop;
      const discountReason =
        discountCop > 0 ? (parsed.data.discountReason?.trim() ?? null) : null;

      const openShift = await tx.shift.findFirst({
        where: {
          parkingId: parking.id,
          userId: user.id,
          status: "OPEN",
        },
        select: { id: true },
      });

      const updatedSession = await tx.parkingSession.update({
        where: { id: session.id },
        data: {
          status: "COMPLETED",
          exitAt: now,
          exitUserId: user.id,
          exitShiftId: openShift?.id ?? null,
          calculatedAmountCop: quote.finalAmountCop,
          discountCop,
          finalAmountCop,
          voidOrDiscountReason: discountReason,
        },
        include: {
          payments: {
            select: { method: true, amountCop: true },
          },
        },
      });

      const payment =
        finalAmountCop > 0
          ? await tx.payment.create({
              data: {
                parkingId: parking.id,
                shiftId: openShift?.id ?? null,
                sessionId: session.id,
                userId: user.id,
                amountCop: finalAmountCop,
                method: parsed.data.method,
                paidAt: now,
              },
            })
          : null;

      if (discountCop > 0) {
        const metadata: Prisma.InputJsonObject = {
          ticketNumber: session.ticketNumber,
          plate: session.plate,
          calculatedAmountCop: quote.finalAmountCop,
          discountCop,
          finalAmountCop,
          reason: discountReason,
        };
        await tx.auditLog.create({
          data: {
            parkingId: parking.id,
            userId: user.id,
            action: "DISCOUNT_APPLIED",
            entityType: "ParkingSession",
            entityId: session.id,
            metadata,
          },
        });
      }

      return {
        errorStatus: null,
        session: updatedSession,
        payment,
        quote,
      };
    });

    if (outcome.errorStatus !== null) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.errorStatus }
      );
    }

    return NextResponse.json({
      session: outcome.session,
      payment: outcome.payment,
      quote: outcome.quote,
    });
  } catch (error) {
    console.error("Error en POST /api/sessions/[id]/checkout:", error);
    return NextResponse.json(
      { error: "No fue posible registrar el cobro y la salida." },
      { status: 500 }
    );
  }
}
