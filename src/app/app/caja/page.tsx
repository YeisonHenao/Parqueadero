import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateShiftSummary } from "@/domain/shifts/calculations";
import {
  CajaClient,
  type ClosedShiftView,
  type OpenShiftView,
} from "@/components/CajaClient";

export default async function CajaPage() {
  const { user, parking } = await requireActiveSession({
    allowRoles: ["OWNER", "ATTENDANT"],
  });

  if (!parking) return null;

  const isOwner = user.role === "OWNER";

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
          select: {
            id: true,
            amountCop: true,
            description: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.shift.findMany({
      where: isOwner
        ? { parkingId: parking.id, status: "CLOSED" }
        : { parkingId: parking.id, userId: user.id, status: "CLOSED" },
      orderBy: { closedAt: "desc" },
      take: isOwner ? 15 : 5,
      include: {
        user: { select: { name: true } },
        cashExpenses: { select: { amountCop: true } },
        payments: { select: { amountCop: true, method: true } },
      },
    }),
  ]);

  let initialOpenShift: OpenShiftView | null = null;
  if (openShiftRow) {
    const summary = calculateShiftSummary({
      openingCashCop: openShiftRow.openingCashCop,
      payments: openShiftRow.payments,
      expenses: openShiftRow.cashExpenses,
    });
    initialOpenShift = {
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
      summary: isOwner ? summary : null,
    };
  }

  const initialClosedShifts: ClosedShiftView[] = closedShiftRows.map((s) => {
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

  return (
    <CajaClient
      initialOpenShift={initialOpenShift}
      initialClosedShifts={initialClosedShifts}
      timezone={parking.timezone}
      userRole={isOwner ? "OWNER" : "ATTENDANT"}
    />
  );
}
