import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateShiftSummary } from "@/domain/shifts/calculations";
import { openShiftSchema } from "@/domain/shifts/schemas";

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

  const [openShiftRow, closedShiftRows] = await Promise.all([
    prisma.shift.findFirst({
      where: {
        parkingId: parking.id,
        userId: user.id,
        status: "OPEN",
      },
      include: {
        user: { select: { name: true } },
        payments: { select: { amountCop: true, method: true } },
        cashExpenses: {
          orderBy: { createdAt: "desc" },
          select: { id: true, amountCop: true, description: true, createdAt: true },
        },
      },
    }),
    prisma.shift.findMany({
      where:
        user.role === "OWNER"
          ? { parkingId: parking.id, status: "CLOSED" }
          : { parkingId: parking.id, userId: user.id, status: "CLOSED" },
      orderBy: { closedAt: "desc" },
      take: user.role === "OWNER" ? 15 : 5,
      include: {
        user: { select: { name: true } },
        cashExpenses: { select: { amountCop: true } },
        payments: { select: { amountCop: true, method: true } },
      },
    }),
  ]);

  let openShift = null;
  if (openShiftRow) {
    const summary = calculateShiftSummary({
      openingCashCop: openShiftRow.openingCashCop,
      payments: openShiftRow.payments,
      expenses: openShiftRow.cashExpenses,
    });
    const isOwner = user.role === "OWNER";

    openShift = {
      id: openShiftRow.id,
      userName: openShiftRow.user.name,
      openedAt: openShiftRow.openedAt.toISOString(),
      openingCashCop: openShiftRow.openingCashCop,
      notes: openShiftRow.notes,
      expenses: openShiftRow.cashExpenses.map((e) => ({
        id: e.id,
        amountCop: e.amountCop,
        description: e.description,
        createdAt: e.createdAt.toISOString(),
      })),
      totalExpensesCop: summary.totalExpensesCop,
      paymentsCount: summary.paymentsCount,
      blindMode: !isOwner,
      // Antifraude: el operador NO recibe el efectivo esperado antes del cierre ciego
      summary: isOwner ? summary : null,
    };
  }

  const closedShifts = closedShiftRows.map((s) => {
    const summary = calculateShiftSummary({
      openingCashCop: s.openingCashCop,
      payments: s.payments,
      expenses: s.cashExpenses,
    });
    return {
      id: s.id,
      userName: s.user.name,
      openedAt: s.openedAt.toISOString(),
      closedAt: s.closedAt ? s.closedAt.toISOString() : null,
      openingCashCop: s.openingCashCop,
      expectedCashCop: s.expectedCashCop ?? summary.expectedCashCop,
      countedCashCop: s.countedCashCop ?? 0,
      differenceCop: s.differenceCop ?? 0,
      totalCollectedCop: summary.totalCollectedCop,
      totalExpensesCop: summary.totalExpensesCop,
      digitalPaymentsCop: summary.digitalPaymentsCop,
      notes: s.notes,
    };
  });

  return NextResponse.json({ openShift, closedShifts });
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
  const parsed = openShiftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.shift.findFirst({
        where: {
          parkingId: parking.id,
          userId: user.id,
          status: "OPEN",
        },
        select: { id: true },
      });

      if (existing) {
        return { conflict: true as const };
      }

      const created = await tx.shift.create({
        data: {
          parkingId: parking.id,
          userId: user.id,
          openingCashCop: parsed.data.openingCashCop,
          notes: parsed.data.notes?.trim() || null,
          status: "OPEN",
        },
        include: { user: { select: { name: true } } },
      });

      return { conflict: false as const, shift: created };
    });

    if (outcome.conflict) {
      return NextResponse.json(
        { error: "Ya tienes un turno abierto actualmente." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        openShift: {
          id: outcome.shift.id,
          userName: outcome.shift.user.name,
          openedAt: outcome.shift.openedAt.toISOString(),
          openingCashCop: outcome.shift.openingCashCop,
          notes: outcome.shift.notes,
          expenses: [],
          totalExpensesCop: 0,
          paymentsCount: 0,
          blindMode: user.role !== "OWNER",
          summary:
            user.role === "OWNER"
              ? calculateShiftSummary({
                  openingCashCop: outcome.shift.openingCashCop,
                  payments: [],
                  expenses: [],
                })
              : null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error en POST /api/shifts:", error);
    return NextResponse.json(
      { error: "No fue posible abrir el turno." },
      { status: 500 }
    );
  }
}
