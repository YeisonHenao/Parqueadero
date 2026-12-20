import { ShieldCheck } from "lucide-react";
import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LogoutButton } from "@/components/LogoutButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AdminClient, type AdminParkingItem } from "@/components/AdminClient";

export default async function AdminPage() {
  const { user } = await requireActiveSession({
    allowRoles: ["SUPER_ADMIN"],
  });

  const rows = await prisma.parking.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { users: true, sessions: true },
      },
      users: {
        where: { role: "OWNER" },
        take: 1,
        select: { name: true, identifier: true },
      },
    },
  });

  const initialParkings: AdminParkingItem[] = rows.map((p) => ({
    id: p.id,
    name: p.name,
    city: p.city,
    address: p.address,
    phone: p.phone,
    capacityMotos: p.capacityMotos,
    capacityCars: p.capacityCars,
    capacityBikes: p.capacityBikes,
    subscriptionStatus: p.subscriptionStatus,
    subscriptionEndsAt: p.subscriptionEndsAt
      ? p.subscriptionEndsAt.toISOString()
      : null,
    usersCount: p._count.users,
    sessionsCount: p._count.sessions,
    owner: p.users[0] ?? null,
  }));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-teal-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                Panel Super-Admin · ParqueoBarrio
              </h1>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {user.name}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <LogoutButton label="Salir" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <AdminClient initialParkings={initialParkings} />
      </main>
    </div>
  );
}
