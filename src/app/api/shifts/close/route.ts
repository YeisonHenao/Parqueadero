import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  calculateCashDifference,
  calculateShiftSummary,
} from "@/domain/shifts/calculations";
import { closeShiftSchema } from "@/domain/shifts/schemas";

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
  const parsed = closeShiftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de cierre inválidos" },
      { status: 400 }
    );
  }

  const now = new Date();

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const openShift = await tx.shift.findFirst({
        where: {
          parkingId: parking.id,
          userId: user.id,
          status: "OPEN",
        },
        include: {
          user: { select: { name: true } },
          payments: { select: { amountCop: true, method: true } },
          cashExpenses: { select: { amountCop: true } },
        },
      });

      if (!openShift) {
        return null;
      }

      const summary = calculateShiftSummary({
        openingCashCop: openShift.openingCashCop,
        payments: openShift.payments,
        expenses: openShift.cashExpenses,
      });
      const differenceCop = calculateCashDifference(
        parsed.data.countedCashCop,
        summary.expectedCashCop
      );

      const combinedNotes = [openShift.notes, parsed.data.notes?.trim()]
        .filter(Boolean)
        .join(" | ");

      const updated = await tx.shift.update({
        where: { id: openShift.id },
        data: {
          status: "CLOSED",
          closedAt: now,
          expectedCashCop: summary.expectedCashCop,
          countedCashCop: parsed.data.countedCashCop,
          differenceCop,
          notes: combinedNotes || null,
        },
      });

      if (differenceCop !== 0) {
        const metadata: Prisma.InputJsonObject = {
          operatorName: openShift.user.name,
          openingCashCop: openShift.openingCashCop,
          cashPaymentsCop: summary.cashPaymentsCop,
          totalExpensesCop: summary.totalExpensesCop,
          expectedCashCop: summary.expectedCashCop,
          countedCashCop: parsed.data.countedCashCop,
          differenceCop,
        };
        await tx.auditLog.create({
          data: {
            parkingId: parking.id,
            userId: user.id,
            action: "SHIFT_CLOSED_WITH_DIFF",
            entityType: "Shift",
            entityId: openShift.id,
            metadata,
          },
        });
      }

      return {
        shift: {
          id: updated.id,
          userName: openShift.user.name,
          openedAt: updated.openedAt.toISOString(),
          closedAt: updated.closedAt ? updated.closedAt.toISOString() : null,
          openingCashCop: updated.openingCashCop,
          expectedCashCop: summary.expectedCashCop,
          countedCashCop: parsed.data.countedCashCop,
          differenceCop,
          totalCollectedCop: summary.totalCollectedCop,
          totalExpensesCop: summary.totalExpensesCop,
          digitalPaymentsCop: summary.digitalPaymentsCop,
          notes: updated.notes,
        },
        summary,
      };
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "No tienes un turno abierto para cerrar." },
        { status: 404 }
      );
    }

    return NextResponse.json(outcome);
  } catch (error) {
    console.error("Error en POST /api/shifts/close:", error);
    return NextResponse.json(
      { error: "No fue posible cerrar el turno." },
      { status: 500 }
    );
  }
}
