"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { buildWhatsAppUrl } from "@/domain/tickets";

export type AdminSubscriptionStatus =
  | "TRIAL"
  | "ACTIVE"
  | "PAST_DUE"
  | "SUSPENDED";

export interface AdminParkingItem {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  capacityMotos: number;
  capacityCars: number;
  capacityBikes: number;
  subscriptionStatus: AdminSubscriptionStatus;
  subscriptionEndsAt: string | null;
  usersCount: number;
  sessionsCount: number;
  owner: { name: string; identifier: string } | null;
}

const STATUS_STYLE: Record<
  AdminSubscriptionStatus,
  { label: string; className: string }
> = {
  TRIAL: {
    label: "Prueba",
    className:
      "bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30",
  },
  ACTIVE: {
    label: "Activo",
    className:
      "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
  },
  PAST_DUE: {
    label: "Mora",
    className:
      "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
  },
  SUSPENDED: {
    label: "Suspendido",
    className:
      "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30",
  },
};

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500";

export function AdminClient({
  initialParkings,
}: {
  initialParkings: AdminParkingItem[];
}) {
  const [parkings, setParkings] = useState<AdminParkingItem[]>(initialParkings);
  const [filter, setFilter] = useState<"ALL" | AdminSubscriptionStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal nuevo parqueadero
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [parkingName, setParkingName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerIdentifier, setOwnerIdentifier] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [trialDays, setTrialDays] = useState(14);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { TRIAL: 0, ACTIVE: 0, PAST_DUE: 0, SUSPENDED: 0 };
    for (const p of parkings) {
      c[p.subscriptionStatus] += 1;
    }
    return c;
  }, [parkings]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parkings.filter((p) => {
      if (filter !== "ALL" && p.subscriptionStatus !== filter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.city?.toLowerCase().includes(q) ?? false) ||
        (p.owner?.name.toLowerCase().includes(q) ?? false) ||
        (p.owner?.identifier.toLowerCase().includes(q) ?? false)
      );
    });
  }, [parkings, filter, searchQuery]);

  async function handleUpdateSubscription(
    parking: AdminParkingItem,
    payload: { subscriptionStatus: AdminSubscriptionStatus; extendDays?: number }
  ) {
    setBusyId(parking.id);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`/api/admin/parkings/${parking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No fue posible actualizar la suscripción.");
        return;
      }
      setParkings((prev) =>
        prev.map((item) => (item.id === parking.id ? data.parking : item))
      );
      setSuccess(`Suscripción de ${parking.name} actualizada.`);
    } catch {
      setError("Error de conexión al actualizar suscripción.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateParking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setSuccess(null);
    setCreating(true);

    try {
      const response = await fetch("/api/admin/parkings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parkingName,
          city: city.trim() || null,
          address: address.trim() || null,
          phone: phone.trim() || null,
          ownerName,
          ownerIdentifier,
          ownerPassword,
          trialDays,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setCreateError(data?.error ?? "No fue posible crear el parqueadero.");
        return;
      }

      setParkings((prev) => [data.parking, ...prev]);
      setShowCreateModal(false);
      setParkingName("");
      setCity("");
      setAddress("");
      setPhone("");
      setOwnerName("");
      setOwnerIdentifier("");
      setOwnerPassword("");
      setTrialDays(14);
      setSuccess(
        `Parqueadero ${data.parking.name} creado con ${trialDays} días de prueba y tarifas iniciales.`
      );
    } catch {
      setCreateError("Error de conexión al crear el parqueadero.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Gestión de clientes SaaS ({parkings.length})
        </h2>
        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-slate-800 dark:bg-teal-700 dark:hover:bg-teal-600"
        >
          <Plus className="h-4 w-4" />
          Nuevo parqueadero
        </button>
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

      {/* KPIs SaaS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`rounded-2xl p-4 text-left ring-1 transition ${
            filter === "ALL"
              ? "bg-slate-900 text-white ring-slate-900 dark:bg-teal-600 dark:ring-teal-500"
              : "bg-white text-slate-900 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-800 dark:hover:bg-slate-800"
          }`}
        >
          <p className="text-xs opacity-75">Total</p>
          <p className="text-2xl font-black">{parkings.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter("ACTIVE")}
          className={`rounded-2xl p-4 text-left ring-1 transition ${
            filter === "ACTIVE"
              ? "bg-emerald-600 text-white ring-emerald-600"
              : "bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30"
          }`}
        >
          <p className="text-xs opacity-80">Activos</p>
          <p className="text-2xl font-black">{counts.ACTIVE}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter("TRIAL")}
          className={`rounded-2xl p-4 text-left ring-1 transition ${
            filter === "TRIAL"
              ? "bg-teal-600 text-white ring-teal-600"
              : "bg-teal-50 text-teal-900 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-200 dark:ring-teal-500/30"
          }`}
        >
          <p className="text-xs opacity-80">En prueba</p>
          <p className="text-2xl font-black">{counts.TRIAL}</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter("SUSPENDED")}
          className={`rounded-2xl p-4 text-left ring-1 transition ${
            filter === "SUSPENDED"
              ? "bg-red-600 text-white ring-red-600"
              : "bg-red-50 text-red-900 ring-red-200 dark:bg-red-500/15 dark:text-red-200 dark:ring-red-500/30"
          }`}
        >
          <p className="text-xs opacity-80">Suspendidos</p>
          <p className="text-2xl font-black">{counts.SUSPENDED}</p>
        </button>
      </div>

      {/* Buscador */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por nombre, ciudad o dueño..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>

      {/* Tarjetas de parqueaderos */}
      <div className="grid gap-3 sm:grid-cols-2">
        {filtered.map((parking) => {
          const status = STATUS_STYLE[parking.subscriptionStatus];
          const isBusy = busyId === parking.id;
          const waUrl = parking.phone
            ? buildWhatsAppUrl(
                `Hola ${parking.owner?.name ?? ""}, te contactamos de ParqueoBarrio sobre tu cuenta *${parking.name}*.`,
                parking.phone
              )
            : null;

          return (
            <article
              key={parking.id}
              className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {parking.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {parking.city ?? "Sin ciudad"} ·{" "}
                        {parking.phone ?? "Sin teléfono"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${status.className}`}
                  >
                    {status.label}
                  </span>
                </div>

                {parking.owner && (
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                    Dueño: <strong>{parking.owner.name}</strong> (
                    {parking.owner.identifier})
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {parking.usersCount} usuarios
                  </span>
                  <span>{parking.sessionsCount} tiquetes</span>
                  <span>
                    Vence:{" "}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {parking.subscriptionEndsAt
                        ? new Intl.DateTimeFormat("es-CO", {
                            timeZone: "America/Bogota",
                          }).format(new Date(parking.subscriptionEndsAt))
                        : "Sin fecha"}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    handleUpdateSubscription(parking, {
                      subscriptionStatus: "ACTIVE",
                      extendDays: 30,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  +30 días
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    handleUpdateSubscription(parking, {
                      subscriptionStatus: "TRIAL",
                      extendDays: 14,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100 disabled:opacity-50 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30"
                >
                  <Clock className="h-3.5 w-3.5" />
                  +14d prueba
                </button>
                {parking.subscriptionStatus === "SUSPENDED" ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleUpdateSubscription(parking, {
                        subscriptionStatus: "ACTIVE",
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
                  >
                    Reactivar
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleUpdateSubscription(parking, {
                        subscriptionStatus: "SUSPENDED",
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50 dark:bg-slate-800 dark:text-red-400 dark:ring-red-500/30 dark:hover:bg-red-500/15"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Suspender
                  </button>
                )}
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Escribir por WhatsApp"
                    className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Modal crear parqueadero */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-md sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Crear nuevo parqueadero
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateParking} className="space-y-3">
              {createError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                  {createError}
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre del parqueadero
                </label>
                <input
                  type="text"
                  required
                  value={parkingName}
                  onChange={(e) => setParkingName(e.target.value)}
                  placeholder="Ej. Parqueadero El Parque"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Medellín"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="3001234567"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Dirección (opcional)"
                className={INPUT_CLASS}
              />

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  Cuenta del dueño
                </p>
                <div className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Nombre completo del dueño"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    required
                    value={ownerIdentifier}
                    onChange={(e) => setOwnerIdentifier(e.target.value)}
                    placeholder="Correo o celular del dueño"
                    className={INPUT_CLASS}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Contraseña"
                      className={`col-span-2 ${INPUT_CLASS}`}
                    />
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={trialDays}
                      onChange={(e) =>
                        setTrialDays(Math.max(1, Number(e.target.value) || 14))
                      }
                      title="Días de prueba"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-700 dark:hover:bg-teal-600"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear parqueadero ({trialDays}d prueba)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
