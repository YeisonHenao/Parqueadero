import { prisma } from "@/lib/prisma";
import {
  describeAuditLog,
  getBogotaRange,
  summarizeRevenue,
} from "@/domain/reports/calculations";

export async function loadOwnerSummary(
  parkingId: string,
  fromDateStr: string,
  toDateStr: string
) {
  const { start, end } = getBogotaRange(fromDateStr, toDateStr);
  const now = new Date();
  const soonThreshold = new Date(now.getTime() + 3 * 86_400_000);

  const [
    payments,
    expenses,
    entriesCount,
    completedCount,
    voidedCount,
    activeSessions,
    activeSubscriptions,
    auditRows,
    recentShifts,
  ] = await Promise.all([
    prisma.payment.findMany({
      where: { parkingId, paidAt: { gte: start, lte: end } },
      select: { amountCop: true, method: true },
    }),
    prisma.cashExpense.findMany({
      where: { parkingId, createdAt: { gte: start, lte: end } },
      select: { amountCop: true },
    }),
    prisma.parkingSession.count({
      where: { parkingId, entryAt: { gte: start, lte: end } },
    }),
    prisma.parkingSession.count({
      where: {
        parkingId,
        status: "COMPLETED",
        exitAt: { gte: start, lte: end },
      },
    }),
    prisma.parkingSession.count({
      where: {
        parkingId,
        status: "VOIDED",
        exitAt: { gte: start, lte: end },
      },
    }),
    prisma.parkingSession.findMany({
      where: { parkingId, status: "ACTIVE" },
      select: { vehicleType: true },
    }),
    prisma.monthlySubscription.findMany({
      where: { parkingId, status: "ACTIVE" },
      select: { endDate: true },
    }),
    prisma.auditLog.findMany({
      where: { parkingId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { user: { select: { name: true } } },
    }),
    prisma.shift.findMany({
      where: { parkingId, status: "CLOSED" },
      orderBy: { closedAt: "desc" },
      take: 10,
      include: { user: { select: { name: true } } },
    }),
  ]);

  const revenue = summarizeRevenue(payments, expenses);

  const liveOccupancy = { MOTO: 0, CAR: 0, BIKE: 0, HEAVY: 0, total: 0 };
  for (const s of activeSessions) {
    liveOccupancy[s.vehicleType] += 1;
    liveOccupancy.total += 1;
  }

  let expiringSoonCount = 0;
  let expiredCount = 0;
  for (const sub of activeSubscriptions) {
    if (sub.endDate < now) expiredCount += 1;
    else if (sub.endDate <= soonThreshold) expiringSoonCount += 1;
  }

  const auditLogs = auditRows.map((row) => {
    const described = describeAuditLog(row.action, row.metadata);
    return {
      id: row.id,
      action: row.action,
      userName: row.user.name,
      createdAt: row.createdAt.toISOString(),
      ...described,
    };
  });

  return {
    range: { from: fromDateStr, to: toDateStr },
    revenue,
    movements: {
      entriesCount,
      completedCount,
      voidedCount,
    },
    liveOccupancy,
    subscriptionsAlert: {
      totalActive: activeSubscriptions.length,
      expiringSoonCount,
      expiredCount,
    },
    auditLogs,
    recentShifts: recentShifts.map((s) => ({
      id: s.id,
      userName: s.user.name,
      closedAt: s.closedAt ? s.closedAt.toISOString() : null,
      expectedCashCop: s.expectedCashCop ?? 0,
      countedCashCop: s.countedCashCop ?? 0,
      differenceCop: s.differenceCop ?? 0,
    })),
  };
}
