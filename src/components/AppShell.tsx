"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarCheck,
  CarFront,
  ParkingSquare,
  Settings,
  Wallet,
} from "lucide-react";
import { LogoutButton } from "@/components/LogoutButton";
import { ThemeToggle } from "@/components/ThemeToggle";

interface AppShellProps {
  parkingName: string;
  userName: string;
  role: "OWNER" | "ATTENDANT";
  subscriptionBadge: {
    label: string;
    tone: "trial" | "active" | "warning";
  };
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: "patio" | "caja" | "mensualidades" | "resumen" | "tarifas";
  ownerOnly?: boolean;
  comingSoon?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Patio", href: "/app", icon: "patio" },
  { label: "Caja", href: "/app/caja", icon: "caja" },
  {
    label: "Mensualidades",
    href: "/app/mensualidades",
    icon: "mensualidades",
  },
  {
    label: "Resumen",
    href: "/app/resumen",
    icon: "resumen",
    ownerOnly: true,
  },
  {
    label: "Tarifas",
    href: "/app/tarifas",
    icon: "tarifas",
    ownerOnly: true,
  },
];

function NavIcon({ name, className }: { name: NavItem["icon"]; className?: string }) {
  switch (name) {
    case "patio":
      return <CarFront className={className} />;
    case "caja":
      return <Wallet className={className} />;
    case "mensualidades":
      return <CalendarCheck className={className} />;
    case "resumen":
      return <BarChart3 className={className} />;
    case "tarifas":
      return <Settings className={className} />;
  }
}

export function AppShell({
  parkingName,
  userName,
  role,
  subscriptionBadge,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.ownerOnly || role === "OWNER"
  );

  const badgeClasses =
    subscriptionBadge.tone === "active"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
      : subscriptionBadge.tone === "warning"
        ? "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
        : "bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 md:flex md:h-screen md:overflow-hidden">
      {/* Navegación lateral fija (escritorio) */}
      <aside className="hidden md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200 md:bg-white dark:md:border-slate-800 dark:md:bg-slate-900">
        <div className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
            <ParkingSquare className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {parkingName}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              ParqueoBarrio
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleItems.map((item) => {
            const isActive =
              item.href === "/app"
                ? pathname === "/app"
                : !item.href.includes("?") && pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <NavIcon name={item.icon} className="h-4 w-4" />
                  {item.label}
                </span>
                {item.comingSoon && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    Pronto
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-100 p-4 dark:border-slate-800">
          <div className="mb-3">
            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {userName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {role === "OWNER" ? "Dueño" : "Operador"}
            </p>
          </div>
          <LogoutButton className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700" />
        </div>
      </aside>

      {/* Contenido principal con scroll independiente en escritorio */}
      <div className="flex min-h-screen flex-1 flex-col md:h-screen md:min-h-0 md:overflow-hidden">
        <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white md:hidden">
              <ParkingSquare className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 md:text-base">
                  {parkingName}
                </h1>
                <span
                  className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 sm:inline-flex ${badgeClasses}`}
                >
                  {subscriptionBadge.label}
                </span>
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {userName} · {role === "OWNER" ? "Dueño" : "Operador"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 min-[420px]:inline-flex sm:hidden ${badgeClasses}`}
            >
              {subscriptionBadge.label}
            </span>
            <ThemeToggle />
            <div className="md:hidden">
              <LogoutButton />
            </div>
          </div>
        </header>

        <main className="flex-1 md:overflow-y-auto">
          <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-5 md:px-6 md:pb-8">
            {children}
          </div>
        </main>

        {/* Navegación inferior fija (móvil) */}
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden">
          <div className="flex items-stretch justify-around">
            {visibleItems.map((item) => {
              const isActive =
                item.href === "/app"
                  ? pathname === "/app"
                  : !item.href.includes("?") && pathname.startsWith(item.href);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                    isActive
                      ? "text-teal-700 dark:text-teal-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  <NavIcon name={item.icon} className="h-5 w-5" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
