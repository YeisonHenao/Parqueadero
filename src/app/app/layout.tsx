import { requireActiveSession } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import type { SubscriptionStatus } from "@prisma/client";

function getSubscriptionBadge(
  status: SubscriptionStatus,
  endsAt: Date | null
): { label: string; tone: "trial" | "active" | "warning" } {
  if (status === "ACTIVE") {
    return { label: "Activo", tone: "active" };
  }
  if (status === "PAST_DUE") {
    return { label: "Pago pendiente", tone: "warning" };
  }
  if (endsAt) {
    const diffMs = endsAt.getTime() - Date.now();
    const daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return {
      label: daysLeft === 1 ? "Prueba: 1 día" : `Prueba: ${daysLeft} días`,
      tone: daysLeft <= 3 ? "warning" : "trial",
    };
  }
  return { label: "En prueba", tone: "trial" };
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, parking } = await requireActiveSession({
    allowRoles: ["OWNER", "ATTENDANT"],
  });

  if (!parking) {
    return null;
  }

  const badge = getSubscriptionBadge(
    parking.subscriptionStatus,
    parking.subscriptionEndsAt
  );

  return (
    <AppShell
      parkingName={parking.name}
      userName={user.name}
      role={user.role === "OWNER" ? "OWNER" : "ATTENDANT"}
      subscriptionBadge={badge}
    >
      {children}
    </AppShell>
  );
}
