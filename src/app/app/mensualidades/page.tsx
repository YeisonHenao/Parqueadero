import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  MensualidadesClient,
  type SubscriptionItem,
} from "@/components/MensualidadesClient";

export default async function MensualidadesPage() {
  const { user, parking } = await requireActiveSession({
    allowRoles: ["OWNER", "ATTENDANT"],
  });

  if (!parking) return null;

  const rows = await prisma.monthlySubscription.findMany({
    where: { parkingId: parking.id },
    orderBy: { endDate: "asc" },
  });

  const initialSubscriptions: SubscriptionItem[] = rows.map((s) => ({
    id: s.id,
    plate: s.plate,
    vehicleType: s.vehicleType,
    customerName: s.customerName,
    customerPhone: s.customerPhone,
    planType: s.planType,
    priceCop: s.priceCop,
    startDate: s.startDate.toISOString(),
    endDate: s.endDate.toISOString(),
    status: s.status,
    notes: s.notes,
  }));

  return (
    <MensualidadesClient
      parkingName={parking.name}
      timezone={parking.timezone}
      userRole={user.role === "OWNER" ? "OWNER" : "ATTENDANT"}
      initialSubscriptions={initialSubscriptions}
      initialServerTime={new Date().toISOString()}
    />
  );
}
