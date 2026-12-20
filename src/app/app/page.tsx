import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  PatioClient,
  type PatioActiveSession,
  type PatioCompletedSession,
} from "@/components/PatioClient";

export default async function AppHomePage() {
  const { user, parking } = await requireActiveSession({
    allowRoles: ["OWNER", "ATTENDANT"],
  });

  if (!parking) return null;

  const [tariffRows, activeRows, recentRows, openShift] = await Promise.all([
    prisma.tariffRule.findMany({
      where: { parkingId: parking.id },
      orderBy: { vehicleType: "asc" },
    }),
    prisma.parkingSession.findMany({
      where: { parkingId: parking.id, status: "ACTIVE" },
      orderBy: { entryAt: "desc" },
      include: {
        entryUser: { select: { name: true } },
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
    }),
    prisma.parkingSession.findMany({
      where: {
        parkingId: parking.id,
        status: { in: ["COMPLETED", "VOIDED"] },
      },
      orderBy: { exitAt: "desc" },
      take: 10,
      include: {
        payments: {
          select: { method: true, amountCop: true },
        },
      },
    }),
    prisma.shift.findFirst({
      where: {
        parkingId: parking.id,
        userId: user.id,
        status: "OPEN",
      },
      select: { id: true },
    }),
  ]);

  const initialSessions: PatioActiveSession[] = activeRows.map((s) => ({
    id: s.id,
    ticketNumber: s.ticketNumber,
    plate: s.plate,
    vehicleType: s.vehicleType,
    entryAt: s.entryAt.toISOString(),
    leftKeys: s.leftKeys,
    helmetsCount: s.helmetsCount,
    notes: s.notes,
    entryUser: s.entryUser,
    subscription: s.subscription
      ? {
          ...s.subscription,
          endDate: s.subscription.endDate.toISOString(),
        }
      : null,
  }));

  const initialRecentCompleted: PatioCompletedSession[] = recentRows.map(
    (s) => ({
      id: s.id,
      ticketNumber: s.ticketNumber,
      plate: s.plate,
      vehicleType: s.vehicleType,
      entryAt: s.entryAt.toISOString(),
      exitAt: s.exitAt ? s.exitAt.toISOString() : null,
      status: s.status === "VOIDED" ? "VOIDED" : "COMPLETED",
      calculatedAmountCop: s.calculatedAmountCop,
      discountCop: s.discountCop,
      finalAmountCop: s.finalAmountCop,
      voidOrDiscountReason: s.voidOrDiscountReason,
      payments: s.payments,
    })
  );

  return (
    <PatioClient
      parking={{
        id: parking.id,
        name: parking.name,
        address: parking.address,
        city: parking.city,
        phone: parking.phone,
        timezone: parking.timezone,
        capacityCars: parking.capacityCars,
        capacityMotos: parking.capacityMotos,
        capacityBikes: parking.capacityBikes,
        ticketFooter: parking.ticketFooter,
      }}
      tariffs={tariffRows.map((r) => ({
        vehicleType: r.vehicleType,
        billingMode: r.billingMode,
        unitPriceCop: r.unitPriceCop,
        fractionMinutes: r.fractionMinutes,
        firstHourPriceCop: r.firstHourPriceCop,
        graceMinutes: r.graceMinutes,
        dailyCapCop: r.dailyCapCop,
        nightFlatPriceCop: r.nightFlatPriceCop,
        nightStartHour: r.nightStartHour,
        nightEndHour: r.nightEndHour,
        roundingStepCop: r.roundingStepCop,
      }))}
      initialSessions={initialSessions}
      initialRecentCompleted={initialRecentCompleted}
      initialServerTime={new Date().toISOString()}
      userRole={user.role === "OWNER" ? "OWNER" : "ATTENDANT"}
      hasOpenShift={openShift !== null}
    />
  );
}
