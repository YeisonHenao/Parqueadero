"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Ban,
  Bike,
  CalendarCheck,
  Car,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  X,
} from "lucide-react";
import { CopInput } from "@/components/CopInput";
import { formatCop } from "@/domain/currency";
import { detectVehicleTypeFromPlate, normalizePlate } from "@/domain/plates";
import {
  buildSubscriptionReminderMessage,
  formatBogotaShortDate,
  getSubscriptionVisualStatus,
  type SubscriptionTrafficLight,
} from "@/domain/subscriptions/helpers";
import type { TariffVehicleType } from "@/domain/tariffs/calculateFee";
import {
  PAYMENT_METHOD_LABELS,
  VEHICLE_LABELS,
  buildWhatsAppUrl,
  type AppPaymentMethod,
} from "@/domain/tickets";

export interface SubscriptionItem {
  id: string;
  plate: string;
  vehicleType: TariffVehicleType;
  customerName: string;
  customerPhone: string | null;
  planType: "MONTHLY" | "BIWEEKLY";
  priceCop: number;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "EXPIRED" | "CANCELLED";
  notes: string | null;
}

interface MensualidadesClientProps {
  parkingName: string;
  timezone: string;
  userRole: "OWNER" | "ATTENDANT";
  initialSubscriptions: SubscriptionItem[];
  initialServerTime: string;
}

const PAYMENT_OPTIONS: AppPaymentMethod[] = [
  "CASH",
  "NEQUI",
  "DAVIPLATA",
  "TRANSFER",
  "CARD",
];

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500";

function VehicleIcon({
  type,
  className,
}: {
  type: TariffVehicleType;
  className?: string;
}) {
  switch (type) {
    case "MOTO":
      return <Bike className={className} />;
    case "CAR":
      return <Car className={className} />;
    case "BIKE":
      return <Bike className={className} />;
    case "HEAVY":
      return <Truck className={className} />;
  }
}

function statusBadgeClasses(code: SubscriptionTrafficLight): string {
  switch (code) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30";
    case "EXPIRING_SOON":
      return "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30";
    case "EXPIRED":
      return "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30";
    case "CANCELLED":
      return "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700";
  }
}

export function MensualidadesClient({
  parkingName,
  timezone,
  userRole,
  initialSubscriptions,
  initialServerTime,
}: MensualidadesClientProps) {
  const now = useMemo(
    () => new Date(initialServerTime),
    [initialServerTime]
  );

  const [subscriptions, setSubscriptions] =
    useState<SubscriptionItem[]>(initialSubscriptions);
  const [filter, setFilter] = useState<"ALL" | SubscriptionTrafficLight>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Modal nueva mensualidad
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlate, setNewPlate] = useState("");
  const [newVehicleType, setNewVehicleType] =
    useState<TariffVehicleType>("MOTO");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newPlanType, setNewPlanType] = useState<"MONTHLY" | "BIWEEKLY">(
    "MONTHLY"
  );
  const [newPriceCop, setNewPriceCop] = useState<number>(70000);
  const [newStartDate, setNewStartDate] = useState(() =>
    initialServerTime.slice(0, 10)
  );
  const [newRecordPayment, setNewRecordPayment] = useState(true);
  const [newPaymentMethod, setNewPaymentMethod] =
    useState<AppPaymentMethod>("CASH");
  const [newNotes, setNewNotes] = useState("");
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal renovar
  const [renewTarget, setRenewTarget] = useState<SubscriptionItem | null>(null);
  const [renewPlanType, setRenewPlanType] = useState<"MONTHLY" | "BIWEEKLY">(
    "MONTHLY"
  );
  const [renewPriceCop, setRenewPriceCop] = useState<number>(0);
  const [renewMethod, setRenewMethod] = useState<AppPaymentMethod>("CASH");
  const [renewLoading, setRenewLoading] = useState(false);
  const [renewError, setRenewError] = useState<string | null>(null);

  const enriched = useMemo(
    () =>
      subscriptions.map((sub) => ({
        sub,
        visual: getSubscriptionVisualStatus(sub, now),
      })),
    [subscriptions, now]
  );

  const counts = useMemo(() => {
    const result = { ACTIVE: 0, EXPIRING_SOON: 0, EXPIRED: 0, CANCELLED: 0 };
    for (const item of enriched) {
      result[item.visual.code] += 1;
    }
    return result;
  }, [enriched]);

  const filtered = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    const plateQ = normalizePlate(searchQuery);
    return enriched.filter(({ sub, visual }) => {
      if (filter !== "ALL" && visual.code !== filter) return false;
      if (!rawQ) return true;
      return (
        sub.plate.includes(plateQ) ||
        sub.customerName.toLowerCase().includes(rawQ) ||
        (sub.customerPhone?.toLowerCase().includes(rawQ) ?? false)
      );
    });
  }, [enriched, filter, searchQuery]);

  function handleNewPlateChange(raw: string) {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-\s]/g, "");
    setNewPlate(cleaned);
    const detected = detectVehicleTypeFromPlate(cleaned);
    if (detected) {
      setNewVehicleType(detected);
      if (detected === "CAR" && newPriceCop === 70000) setNewPriceCop(150000);
      if (detected === "MOTO" && newPriceCop === 150000) setNewPriceCop(70000);
    }
  }

  async function handleCreateSubscription(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setCreateError(null);
    setBannerSuccess(null);
    setCreateLoading(true);

    try {
      const response = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plate: newPlate,
          vehicleType: newVehicleType,
          customerName: newCustomerName,
          customerPhone: newCustomerPhone.trim() || null,
          planType: newPlanType,
          priceCop: newPriceCop,
          startDate: newStartDate,
          recordPayment: newRecordPayment,
          paymentMethod: newPaymentMethod,
          notes: newNotes.trim() || null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setCreateError(data?.error ?? "No fue posible crear la mensualidad.");
        return;
      }

      const created: SubscriptionItem = data.subscription;
      setSubscriptions((prev) =>
        [...prev, created].sort(
          (a, b) =>
            new Date(a.endDate).getTime() - new Date(b.endDate).getTime()
        )
      );
      setShowCreateModal(false);
      setNewPlate("");
      setNewCustomerName("");
      setNewCustomerPhone("");
      setNewNotes("");
      setBannerSuccess(
        `Mensualidad creada para ${created.plate} (${created.customerName}).`
      );
    } catch {
      setCreateError("Error de conexión al guardar.");
    } finally {
      setCreateLoading(false);
    }
  }

  function openRenewModal(sub: SubscriptionItem) {
    setRenewTarget(sub);
    setRenewPlanType(sub.planType);
    setRenewPriceCop(sub.priceCop);
    setRenewMethod("CASH");
    setRenewError(null);
  }

  async function handleConfirmRenew() {
    if (!renewTarget) return;
    setRenewLoading(true);
    setRenewError(null);
    setBannerSuccess(null);

    try {
      const response = await fetch(
        `/api/subscriptions/${renewTarget.id}/renew`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planType: renewPlanType,
            priceCop: renewPriceCop,
            method: renewMethod,
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setRenewError(data?.error ?? "No fue posible renovar.");
        return;
      }

      const updated: SubscriptionItem = data.subscription;
      setSubscriptions((prev) =>
        prev
          .map((item) => (item.id === updated.id ? updated : item))
          .sort(
            (a, b) =>
              new Date(a.endDate).getTime() - new Date(b.endDate).getTime()
          )
      );
      setRenewTarget(null);
      setBannerSuccess(
        `Renovada ${updated.plate} hasta el ${formatBogotaShortDate(updated.endDate, timezone)}.`
      );
    } catch {
      setRenewError("Error de conexión al renovar.");
    } finally {
      setRenewLoading(false);
    }
  }

  async function handleToggleStatus(sub: SubscriptionItem) {
    setBannerError(null);
    setBannerSuccess(null);
    const nextStatus = sub.status === "CANCELLED" ? "ACTIVE" : "CANCELLED";

    try {
      const response = await fetch(`/api/subscriptions/${sub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setBannerError(data?.error ?? "No fue posible cambiar el estado.");
        return;
      }

      const updated: SubscriptionItem = data.subscription;
      setSubscriptions((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setBannerSuccess(
        nextStatus === "CANCELLED"
          ? `Mensualidad ${updated.plate} cancelada.`
          : `Mensualidad ${updated.plate} reactivada.`
      );
    } catch {
      setBannerError("Error de conexión al actualizar.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Mensualidades y Quincenas
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Los vecinos vigentes ingresan y salen a $0 automáticamente en patio.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          Nueva mensualidad
        </button>
      </div>

      {bannerError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {/* Semáforo de vencimiento */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`rounded-2xl px-3.5 py-3 text-left ring-1 transition ${
            filter === "ALL"
              ? "bg-slate-900 text-white ring-slate-900 dark:bg-teal-600 dark:ring-teal-500"
              : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-800 dark:hover:bg-slate-800"
          }`}
        >
          <p className="text-[11px] opacity-75">Todas</p>
          <p className="text-2xl font-black">{subscriptions.length}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter("ACTIVE")}
          className={`rounded-2xl px-3.5 py-3 text-left ring-1 transition ${
            filter === "ACTIVE"
              ? "bg-emerald-600 text-white ring-emerald-600"
              : "bg-emerald-50 text-emerald-900 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/25"
          }`}
        >
          <p className="text-[11px] opacity-80">Al día</p>
          <p className="text-2xl font-black">{counts.ACTIVE}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter("EXPIRING_SOON")}
          className={`rounded-2xl px-3.5 py-3 text-left ring-1 transition ${
            filter === "EXPIRING_SOON"
              ? "bg-amber-600 text-white ring-amber-600"
              : "bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30 dark:hover:bg-amber-500/25"
          }`}
        >
          <p className="text-[11px] opacity-80">Por vencer (≤ 3d)</p>
          <p className="text-2xl font-black">{counts.EXPIRING_SOON}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter("EXPIRED")}
          className={`rounded-2xl px-3.5 py-3 text-left ring-1 transition ${
            filter === "EXPIRED"
              ? "bg-red-600 text-white ring-red-600"
              : "bg-red-50 text-red-900 ring-red-200 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-200 dark:ring-red-500/30 dark:hover:bg-red-500/25"
          }`}
        >
          <p className="text-[11px] opacity-80">Vencidas</p>
          <p className="text-2xl font-black">{counts.EXPIRED}</p>
        </button>
      </div>

      {/* Buscador */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por placa, nombre o teléfono..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>

      {/* Lista de abonados */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <CalendarCheck className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {subscriptions.length === 0
              ? "No hay mensualidades registradas"
              : "No hay coincidencias con ese filtro"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Registra tus vecinos fijos para controlar sus vencimientos desde el
            celular.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map(({ sub, visual }) => {
            const reminderUrl = buildWhatsAppUrl(
              buildSubscriptionReminderMessage({
                parkingName,
                customerName: sub.customerName,
                plate: sub.plate,
                vehicleType: sub.vehicleType,
                endDate: sub.endDate,
                priceCop: sub.priceCop,
                statusCode: visual.code,
                daysRemaining: visual.daysRemaining,
                timezone,
              }),
              sub.customerPhone
            );

            return (
              <article
                key={sub.id}
                className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                        <VehicleIcon
                          type={sub.vehicleType}
                          className="h-5 w-5"
                        />
                      </div>
                      <div>
                        <p className="font-mono text-lg font-black tracking-wide text-slate-900 dark:text-slate-100">
                          {sub.plate}
                        </p>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {sub.customerName}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${statusBadgeClasses(visual.code)}`}
                    >
                      {visual.label}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <div>
                      <span className="text-slate-400 dark:text-slate-500">
                        Plan:{" "}
                      </span>
                      <strong className="text-slate-800 dark:text-slate-200">
                        {sub.planType === "MONTHLY" ? "Mensual" : "Quincenal"}
                      </strong>
                    </div>
                    <div className="text-right">
                      <strong className="text-teal-800 dark:text-teal-300">
                        {formatCop(sub.priceCop)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-slate-500">
                        Vence:{" "}
                      </span>
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatBogotaShortDate(sub.endDate, timezone)}
                      </strong>
                    </div>
                    <div className="text-right text-[11px]">
                      {visual.code === "CANCELLED"
                        ? "Inactiva"
                        : visual.daysRemaining < 0
                          ? `Hace ${Math.abs(visual.daysRemaining)} d`
                          : visual.daysRemaining === 0
                            ? "Vence hoy"
                            : `En ${visual.daysRemaining} d`}
                    </div>
                  </div>
                  {sub.customerPhone && (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Tel: {sub.customerPhone}
                    </p>
                  )}
                </div>

                <div className="mt-3.5 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openRenewModal(sub)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Renovar
                  </button>
                  <a
                    href={reminderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Enviar recordatorio por WhatsApp"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                  {userRole === "OWNER" && (
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(sub)}
                      title={
                        sub.status === "CANCELLED"
                          ? "Reactivar mensualidad"
                          : "Cancelar mensualidad"
                      }
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      {sub.status === "CANCELLED" ? (
                        <RotateCcw className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Nueva Mensualidad */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-md sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Nueva mensualidad / quincena
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubscription} className="space-y-3.5">
              {createError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Placa
                  </label>
                  <input
                    type="text"
                    value={newPlate}
                    onChange={(e) => handleNewPlateChange(e.target.value)}
                    placeholder="ABC12D"
                    className={`${INPUT_CLASS} font-mono font-bold uppercase`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Vehículo
                  </label>
                  <select
                    value={newVehicleType}
                    onChange={(e) =>
                      setNewVehicleType(e.target.value as TariffVehicleType)
                    }
                    className={INPUT_CLASS}
                  >
                    {(["MOTO", "CAR", "BIKE", "HEAVY"] as const).map((t) => (
                      <option key={t} value={t}>
                        {VEHICLE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nombre del cliente / vecino
                </label>
                <input
                  type="text"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="Ej. María Gómez"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Celular / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="3001234567"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Fecha de inicio
                  </label>
                  <input
                    type="date"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plan
                  </label>
                  <select
                    value={newPlanType}
                    onChange={(e) =>
                      setNewPlanType(e.target.value as "MONTHLY" | "BIWEEKLY")
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="MONTHLY">Mensual (1 mes)</option>
                    <option value="BIWEEKLY">Quincenal (15 días)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Valor (COP)
                  </label>
                  <CopInput
                    value={newPriceCop}
                    onValueChange={(val) => setNewPriceCop(val ?? 0)}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={newRecordPayment}
                  onChange={(e) => setNewRecordPayment(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                Registrar cobro en la caja del turno actual
              </label>

              {newRecordPayment && (
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {PAYMENT_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setNewPaymentMethod(m)}
                      className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold ${
                        newPaymentMethod === m
                          ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-500/20 dark:text-teal-300"
                          : "border-slate-200 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
              )}

              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Nota opcional (ej. Apto 302)"
                className={`${INPUT_CLASS} text-xs`}
              />

              <button
                type="submit"
                disabled={createLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {createLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar mensualidad
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Renovar */}
      {renewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-sm sm:rounded-2xl">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  Renovar suscripción
                </p>
                <h3 className="font-mono text-xl font-black text-slate-900 dark:text-slate-100">
                  {renewTarget.plate} · {renewTarget.customerName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renewError && (
              <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {renewError}
              </p>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRenewPlanType("MONTHLY")}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    renewPlanType === "MONTHLY"
                      ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-500/20 dark:text-teal-300"
                      : "border-slate-200 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  Mensual (1 mes)
                </button>
                <button
                  type="button"
                  onClick={() => setRenewPlanType("BIWEEKLY")}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    renewPlanType === "BIWEEKLY"
                      ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-500/20 dark:text-teal-300"
                      : "border-slate-200 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  Quincenal (15 d)
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Valor a cobrar (COP)
                </label>
                <CopInput
                  value={renewPriceCop}
                  onValueChange={(val) => setRenewPriceCop(val ?? 0)}
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {PAYMENT_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRenewMethod(m)}
                    className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold ${
                      renewMethod === m
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-500/20 dark:text-teal-300"
                        : "border-slate-200 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleConfirmRenew}
                disabled={renewLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {renewLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Confirmar {formatCop(renewPriceCop)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
