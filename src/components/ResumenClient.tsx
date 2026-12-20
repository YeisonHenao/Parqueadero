"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CarFront,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldAlert,
  UserCheck,
  Users,
  UserX,
  Wallet,
  X,
} from "lucide-react";
import { formatCop } from "@/domain/currency";
import {
  shiftBogotaDateStr,
  type RevenueSummary,
} from "@/domain/reports/calculations";
import {
  PAYMENT_METHOD_LABELS,
  formatBogotaDateTime,
  type AppPaymentMethod,
} from "@/domain/tickets";

export interface OwnerSummaryData {
  range: { from: string; to: string };
  revenue: RevenueSummary;
  movements: {
    entriesCount: number;
    completedCount: number;
    voidedCount: number;
  };
  liveOccupancy: {
    MOTO: number;
    CAR: number;
    BIKE: number;
    HEAVY: number;
    total: number;
  };
  subscriptionsAlert: {
    totalActive: number;
    expiringSoonCount: number;
    expiredCount: number;
  };
  auditLogs: Array<{
    id: string;
    action: string;
    userName: string;
    createdAt: string;
    title: string;
    detail: string;
    severity: "critical" | "info";
  }>;
  recentShifts: Array<{
    id: string;
    userName: string;
    closedAt: string | null;
    expectedCashCop: number;
    countedCashCop: number;
    differenceCop: number;
  }>;
}

export interface TeamUserItem {
  id: string;
  name: string;
  identifier: string;
  role: "SUPER_ADMIN" | "OWNER" | "ATTENDANT";
  isActive: boolean;
  createdAt: string;
}

interface ResumenClientProps {
  currentUserId: string;
  timezone: string;
  todayStr: string;
  initialSummary: OwnerSummaryData;
  initialUsers: TeamUserItem[];
}

type RangePreset = "TODAY" | "YESTERDAY" | "WEEK" | "MONTH";

const PRESET_OPTIONS: Array<{ id: RangePreset; label: string }> = [
  { id: "TODAY", label: "Hoy" },
  { id: "YESTERDAY", label: "Ayer" },
  { id: "WEEK", label: "7 días" },
  { id: "MONTH", label: "Este mes" },
];

const PAYMENT_ORDER: AppPaymentMethod[] = [
  "CASH",
  "NEQUI",
  "DAVIPLATA",
  "TRANSFER",
  "CARD",
];

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500";

export function ResumenClient({
  currentUserId,
  timezone,
  todayStr,
  initialSummary,
  initialUsers,
}: ResumenClientProps) {
  const [summary, setSummary] = useState<OwnerSummaryData>(initialSummary);
  const [users, setUsers] = useState<TeamUserItem[]>(initialUsers);
  const [preset, setPreset] = useState<RangePreset>("TODAY");
  const [loadingRange, setLoadingRange] = useState(false);
  const [onlyCritical, setOnlyCritical] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal nuevo operador
  const [showUserModal, setShowUserModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIdentifier, setNewIdentifier] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"ATTENDANT" | "OWNER">("ATTENDANT");
  const [creatingUser, setCreatingUser] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  async function selectPreset(nextPreset: RangePreset) {
    setPreset(nextPreset);
    setLoadingRange(true);
    setError(null);

    let from = todayStr;
    let to = todayStr;

    if (nextPreset === "YESTERDAY") {
      from = shiftBogotaDateStr(todayStr, -1);
      to = from;
    } else if (nextPreset === "WEEK") {
      from = shiftBogotaDateStr(todayStr, -6);
      to = todayStr;
    } else if (nextPreset === "MONTH") {
      from = `${todayStr.slice(0, 7)}-01`;
      to = todayStr;
    }

    try {
      const response = await fetch(
        `/api/reports/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No fue posible cargar el resumen.");
        return;
      }
      setSummary(data);
    } catch {
      setError("Error de conexión al actualizar el reporte.");
    } finally {
      setLoadingRange(false);
    }
  }

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUserError(null);
    setSuccess(null);
    setCreatingUser(true);

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          identifier: newIdentifier,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setUserError(data?.error ?? "No fue posible crear el usuario.");
        return;
      }
      setUsers((prev) => [...prev, data.user]);
      setShowUserModal(false);
      setNewName("");
      setNewIdentifier("");
      setNewPassword("");
      setSuccess(`Usuario ${data.user.name} creado correctamente.`);
    } catch {
      setUserError("Error de conexión al crear usuario.");
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleToggleUser(target: TeamUserItem) {
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`/api/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !target.isActive }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No fue posible actualizar el usuario.");
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? data.user : u))
      );
      setSuccess(
        data.user.isActive
          ? `${data.user.name} reactivado.`
          : `${data.user.name} desactivado.`
      );
    } catch {
      setError("Error de conexión al actualizar usuario.");
    }
  }

  const visibleLogs = onlyCritical
    ? summary.auditLogs.filter((l) => l.severity === "critical")
    : summary.auditLogs;

  const criticalCount = summary.auditLogs.filter(
    (l) => l.severity === "critical"
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Panel del Dueño
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Recaudo, ocupación en vivo, alertas antifraude y equipo de trabajo.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {PRESET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => selectPreset(opt.id)}
              disabled={loadingRange}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                preset === opt.id
                  ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl bg-teal-700 p-4 text-white shadow-sm">
          <div className="flex items-center gap-1.5 text-teal-100">
            <Wallet className="h-4 w-4" />
            <span className="text-[11px] font-medium">Recaudo total</span>
          </div>
          <p className="mt-1.5 text-2xl font-black">
            {formatCop(summary.revenue.totalCop)}
          </p>
          <p className="mt-1 text-[11px] text-teal-100">
            Efec {formatCop(summary.revenue.cashCop)} · Dig{" "}
            {formatCop(summary.revenue.digitalCop)}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <CarFront className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span className="text-[11px] font-medium">Patio ahora</span>
          </div>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100">
            {summary.liveOccupancy.total}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {summary.liveOccupancy.MOTO}M · {summary.liveOccupancy.CAR}C ·{" "}
            {summary.liveOccupancy.BIKE}B
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-[11px] font-medium">Movimientos</span>
          </div>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100">
            {summary.movements.entriesCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {summary.movements.completedCount} salidas ·{" "}
            <span
              className={
                summary.movements.voidedCount > 0
                  ? "font-semibold text-red-600 dark:text-red-400"
                  : ""
              }
            >
              {summary.movements.voidedCount} anulados
            </span>
          </p>
        </div>

        <Link
          href="/app/mensualidades"
          className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition hover:ring-teal-300 dark:bg-slate-900 dark:ring-slate-800 dark:hover:ring-teal-500/50"
        >
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span className="text-[11px] font-medium">Mensualidades</span>
          </div>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100">
            {summary.subscriptionsAlert.totalActive}
          </p>
          <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
            {summary.subscriptionsAlert.expiringSoonCount} por vencer ·{" "}
            {summary.subscriptionsAlert.expiredCount} vencidas
          </p>
        </Link>
      </section>

      {/* Desglose por medio de pago */}
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Desglose por medio de pago
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Gastos caja menor:{" "}
            <strong className="text-amber-700 dark:text-amber-400">
              -{formatCop(summary.revenue.totalExpensesCop)}
            </strong>{" "}
            · Neto efectivo:{" "}
            <strong className="text-slate-900 dark:text-slate-100">
              {formatCop(summary.revenue.netCashCop)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {PAYMENT_ORDER.map((method) => (
            <div
              key={method}
              className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {PAYMENT_METHOD_LABELS[method]}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatCop(summary.revenue.byMethod[method])}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Bandeja de alertas antifraude */}
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Bandeja antifraude ({criticalCount} críticas)
            </h3>
          </div>

          <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setOnlyCritical(true)}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                onlyCritical
                  ? "bg-white text-red-700 shadow-sm dark:bg-slate-900 dark:text-red-400"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Solo críticas
            </button>
            <button
              type="button"
              onClick={() => setOnlyCritical(false)}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                !onlyCritical
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Todas
            </button>
          </div>
        </div>

        {visibleLogs.length === 0 ? (
          <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            {onlyCritical
              ? "Sin alertas críticas registradas. ¡Todo marcha en orden!"
              : "Aún no hay eventos en auditoría."}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleLogs.map((log) => (
              <li key={log.id} className="flex items-start gap-3 py-3 text-xs">
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    log.severity === "critical"
                      ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900 dark:text-slate-100">
                    {log.title}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {log.detail}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                    {log.userName} ·{" "}
                    {formatBogotaDateTime(log.createdAt, timezone)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Equipo de trabajo */}
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Equipo de trabajo ({users.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              setUserError(null);
              setShowUserModal(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo operador
          </button>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {users.map((member) => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-slate-900 dark:text-slate-100">
                    {member.name}
                  </p>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {member.role === "OWNER" ? "Dueño" : "Operador"}
                  </span>
                  {!member.isActive && (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30">
                      Desactivado
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {member.identifier}
                </p>
              </div>

              {member.id !== currentUserId && (
                <button
                  type="button"
                  onClick={() => handleToggleUser(member)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ring-1 transition ${
                    member.isActive
                      ? "bg-white text-red-600 ring-red-200 hover:bg-red-50 dark:bg-slate-800 dark:text-red-400 dark:ring-red-500/30 dark:hover:bg-red-500/15"
                      : "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                  }`}
                >
                  {member.isActive ? (
                    <>
                      <UserX className="h-3.5 w-3.5" />
                      Desactivar
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      Reactivar
                    </>
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Modal crear operador */}
      {showUserModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-sm sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Crear usuario
              </h3>
              <button
                type="button"
                onClick={() => setShowUserModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3">
              {userError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                  {userError}
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Andrés Pérez"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Correo o celular (para iniciar sesión)
                </label>
                <input
                  type="text"
                  required
                  value={newIdentifier}
                  onChange={(e) => setNewIdentifier(e.target.value)}
                  placeholder="Ej. 3009876543"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Contraseña (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Rol
                </label>
                <select
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(e.target.value as "ATTENDANT" | "OWNER")
                  }
                  className={INPUT_CLASS}
                >
                  <option value="ATTENDANT">
                    Operador (Patio, Caja y Mensualidades)
                  </option>
                  <option value="OWNER">Dueño (acceso completo)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={creatingUser}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {creatingUser && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear usuario
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
