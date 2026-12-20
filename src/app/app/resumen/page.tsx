import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTodayBogotaDateStr } from "@/domain/reports/calculations";
import { loadOwnerSummary } from "@/lib/reports-loader";
import { ResumenClient } from "@/components/ResumenClient";

export default async function ResumenPage() {
  const { user, parking } = await requireActiveSession({
    allowRoles: ["OWNER"],
  });

  if (!parking) return null;

  const today = getTodayBogotaDateStr();
  const [summary, users] = await Promise.all([
    loadOwnerSummary(parking.id, today, today),
    prisma.user.findMany({
      where: { parkingId: parking.id },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        identifier: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    }),
  ]);

  return (
    <ResumenClient
      currentUserId={user.id}
      timezone={parking.timezone}
      todayStr={today}
      initialSummary={summary}
      initialUsers={users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      }))}
    />
  );
}
