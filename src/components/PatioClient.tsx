"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Ban,
  Bike,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HardHat,
  KeyRound,
  Loader2,
  LogIn,
  MessageCircle,
  Printer,
  Search,
  Settings,
  StickyNote,
  Truck,
  X,
} from "lucide-react";
import { CopInput } from "@/components/CopInput";
import { OpenShiftModal } from "@/components/OpenShiftModal";
import { formatCop } from "@/domain/currency";
import { detectVehicleTypeFromPlate, normalizePlate } from "@/domain/plates";
import {
  calculateParkingFee,
  formatDuration,
  type FeeCalculationResult,
  type TariffRuleConfig,
  type TariffVehicleType,
} from "@/domain/tariffs/calculateFee";
import {
  PAYMENT_METHOD_LABELS,
  VEHICLE_LABELS,
  buildEntryWhatsAppMessage,
  buildExitWhatsAppMessage,
  buildWhatsAppUrl,
  formatBogotaTime,
  formatTicketNumber,
  type AppPaymentMethod,
} from "@/domain/tickets";

export interface PatioParkingInfo {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  timezone: string;
  capacityCars: number;
  capacityMotos: number;
  capacityBikes: number;
  ticketFooter: string | null;
}

export interface PatioActiveSession {
  id: string;
  ticketNumber: number;
  plate: string | null;
  vehicleType: TariffVehicleType;
  entryAt: string;
  leftKeys: boolean;
  helmetsCount: number;
  notes: string | null;
  entryUser: { name: string };
  subscription: {
    id: string;
    customerName: string;
    customerPhone: string | null;
    endDate: string;
    status: "ACTIVE" | "EXPIRED" | "CANCELLED";
  } | null;
}

export interface PatioCompletedSession {
  id: string;
  ticketNumber: number;
  plate: string | null;
  vehicleType: TariffVehicleType;
  entryAt: string;
  exitAt: string | null;
  status: "COMPLETED" | "VOIDED";
  calculatedAmountCop: number | null;
  discountCop: number;
  finalAmountCop: number | null;
  voidOrDiscountReason: string | null;
  payments: Array<{ method: AppPaymentMethod; amountCop: number }>;
}

interface PatioClientProps {
  parking: PatioParkingInfo;
  tariffs: Array<TariffRuleConfig & { vehicleType: TariffVehicleType }>;
  initialSessions: PatioActiveSession[];
  initialRecentCompleted: PatioCompletedSession[];
  initialServerTime: string;
  userRole: "OWNER" | "ATTENDANT";
  hasOpenShift: boolean;
}

const VEHICLE_PILLS: Array<{ type: TariffVehicleType; label: string }> = [
  { type: "MOTO", label: "Moto" },
  { type: "CAR", label: "Carro" },
  { type: "BIKE", label: "Bici" },
  { type: "HEAVY", label: "Pesado" },
];

const PAYMENT_OPTIONS: AppPaymentMethod[] = [
  "CASH",
  "NEQUI",
  "DAVIPLATA",
  "TRANSFER",
  "CARD",
];

const QUICK_CASH_AMOUNTS = [5000, 10000, 20000, 50000];

const VOID_REASON_CHIPS = [
  "Placa mal digitada",
  "No ingresó finalmente",
  "Registro duplicado",
];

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

function occupancyColor(count: number, capacity: number): string {
  if (capacity <= 0) {
    return "text-slate-700 bg-white ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800";
  }
  const ratio = count / capacity;
  if (ratio >= 1) {
    return "text-red-700 bg-red-50 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30";
  }
  if (ratio >= 0.85) {
    return "text-amber-800 bg-amber-50 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30";
  }
  return "text-slate-800 bg-white ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-800";
}

function isSubActiveAt(
  sub: PatioActiveSession["subscription"],
  nowMs: number
): boolean {
  if (!sub) return false;
  return sub.status === "ACTIVE" && new Date(sub.endDate).getTime() >= nowMs;
}

export function PatioClient({
  parking,
  tariffs,
  initialSessions,
  initialRecentCompleted,
  initialServerTime,
  userRole,
  hasOpenShift,
}: PatioClientProps) {
  const router = useRouter();
  const plateInputRef = useRef<HTMLInputElement>(null);

  // Estado local del turno (permite abrir sin salir de Patio)
  const [shiftOpen, setShiftOpen] = useState(hasOpenShift);
  const [showOpenShiftModal, setShowOpenShiftModal] = useState(false);
  const [shiftSuccessMsg, setShiftSuccessMsg] = useState<string | null>(null);

  // Ajuste de reloj contra la hora del servidor
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(
    () => new Date(initialServerTime).getTime() - Date.now()
  );
  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(initialServerTime).getTime()
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 30_000);
    return () => clearInterval(timer);
  }, [serverOffsetMs]);

  const tariffsByType = useMemo(
    () => new Map(tariffs.map((t) => [t.vehicleType, t])),
    [tariffs]
  );

  // Estado del patio
  const [sessions, setSessions] =
    useState<PatioActiveSession[]>(initialSessions);
  const [recentCompleted, setRecentCompleted] = useState<
    PatioCompletedSession[]
  >(initialRecentCompleted);

  // Estado de formulario de ingreso
  const [plate, setPlate] = useState("");
  const [vehicleType, setVehicleType] = useState<TariffVehicleType>("MOTO");
  const [manualOverride, setManualOverride] = useState(false);
  const [leftKeys, setLeftKeys] = useState(false);
  const [helmetsCount, setHelmetsCount] = useState(0);
  const [showNote, setShowNote] = useState(false);
  const [notes, setNotes] = useState("");
  const [submittingEntry, setSubmittingEntry] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [lastEntry, setLastEntry] = useState<PatioActiveSession | null>(null);

  // Filtros de lista
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | TariffVehicleType>("ALL");
  const [showRecent, setShowRecent] = useState(false);

  // Estado modal de cobro
  const [checkoutTarget, setCheckoutTarget] =
    useState<PatioActiveSession | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteData, setQuoteData] = useState<{
    quote: FeeCalculationResult;
    serverTime: string;
    hasActiveSubscription: boolean;
  } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<AppPaymentMethod>("CASH");
  const [cashReceived, setCashReceived] = useState<number | null>(null);
  const [showDiscount, setShowDiscount] = useState(false);
  const [discountCop, setDiscountCop] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState("");
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState<{
    session: PatioCompletedSession;
    totalMinutes: number;
    method: AppPaymentMethod;
    customerPhone?: string | null;
  } | null>(null);

  // Estado modal de anulación
  const [voidTarget, setVoidTarget] = useState<PatioActiveSession | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voidSubmitting, setVoidSubmitting] = useState(false);

  const detectedType = useMemo(() => detectVehicleTypeFromPlate(plate), [plate]);

  function handleShiftOpened(openingCashCop: number) {
    setShiftOpen(true);
    setShowOpenShiftModal(false);
    setShiftSuccessMsg(
      `Turno abierto con base ${formatCop(openingCashCop)}. Tus cobros ya se suman a caja.`
    );
    router.refresh();
  }

  function handlePlateChange(raw: string) {
    const normalized = raw.toUpperCase().replace(/[^A-Z0-9-\s]/g, "");
    setPlate(normalized);
    setEntryError(null);

    if (normalized.trim() === "") {
      setManualOverride(false);
      return;
    }

    const detected = detectVehicleTypeFromPlate(normalized);
    if (detected && !manualOverride) {
      setVehicleType(detected);
    }
  }

  function handleSelectVehicleType(type: TariffVehicleType) {
    setVehicleType(type);
    setManualOverride(true);
    setEntryError(null);
  }

  async function handleCreateEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEntryError(null);
    setLastEntry(null);

    const normalized = normalizePlate(plate);
    if (vehicleType !== "BIKE" && normalized.length < 4) {
      setEntryError("Ingresa una placa válida (mínimo 4 caracteres).");
      plateInputRef.current?.focus();
      return;
    }

    setSubmittingEntry(true);
    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plate: normalized || null,
          vehicleType,
          leftKeys,
          helmetsCount,
          notes: notes.trim() || null,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setEntryError(data?.error ?? "No fue posible registrar el ingreso.");
        return;
      }

      const created: PatioActiveSession = data.session;
      setSessions((prev) => [created, ...prev]);
      setLastEntry(created);

      if (data.serverTime) {
        const srvMs = new Date(data.serverTime).getTime();
        setServerOffsetMs(srvMs - Date.now());
        setNowMs(srvMs);
      }

      setPlate("");
      setManualOverride(false);
      setLeftKeys(false);
      setHelmetsCount(0);
      setNotes("");
      setShowNote(false);
      plateInputRef.current?.focus();
    } catch {
      setEntryError("Error de conexión. Intenta nuevamente.");
    } finally {
      setSubmittingEntry(false);
    }
  }

  async function openCheckoutModal(session: PatioActiveSession) {
    setCheckoutTarget(session);
    setQuoteLoading(true);
    setQuoteError(null);
    setQuoteData(null);
    setPaymentMethod("CASH");
    setCashReceived(null);
    setShowDiscount(false);
    setDiscountCop(0);
    setDiscountReason("");
    setCheckoutSuccess(null);

    try {
      const response = await fetch(`/api/sessions/${session.id}/quote`);
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setQuoteError(data?.error ?? "No fue posible calcular el cobro.");
        return;
      }
      setQuoteData({
        quote: data.quote,
        serverTime: data.serverTime,
        hasActiveSubscription: Boolean(data.hasActiveSubscription),
      });
    } catch {
      setQuoteError("Error de conexión al calcular el cobro.");
    } finally {
      setQuoteLoading(false);
    }
  }

  function closeCheckoutModal() {
    setCheckoutTarget(null);
    setQuoteData(null);
    setQuoteError(null);
    setCheckoutSuccess(null);
  }

  const effectiveDiscount = showDiscount
    ? Math.min(discountCop, quoteData?.quote.finalAmountCop ?? 0)
    : 0;
  const amountDue = Math.max(
    0,
    (quoteData?.quote.finalAmountCop ?? 0) - effectiveDiscount
  );
  const cashDelta = cashReceived !== null ? cashReceived - amountDue : null;

  async function handleConfirmCheckout() {
    if (!checkoutTarget || !quoteData) return;
    setQuoteError(null);

    if (showDiscount && discountCop > 0) {
      if (discountCop > quoteData.quote.finalAmountCop) {
        setQuoteError("El descuento no puede superar el total calculado.");
        return;
      }
      if (discountReason.trim().length < 3) {
        setQuoteError("Escribe el motivo del descuento (mínimo 3 caracteres).");
        return;
      }
    }

    setCheckoutSubmitting(true);
    try {
      const response = await fetch(
        `/api/sessions/${checkoutTarget.id}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            method: paymentMethod,
            discountCop: showDiscount ? discountCop : 0,
            discountReason:
              showDiscount && discountCop > 0 ? discountReason.trim() : null,
          }),
        }
      );

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setQuoteError(data?.error ?? "No fue posible registrar la salida.");
        return;
      }

      const completed: PatioCompletedSession = data.session;
      setSessions((prev) => prev.filter((s) => s.id !== checkoutTarget.id));
      setRecentCompleted((prev) => [completed, ...prev].slice(0, 10));
      setCheckoutSuccess({
        session: completed,
        totalMinutes: data.quote?.totalMinutes ?? quoteData.quote.totalMinutes,
        method: paymentMethod,
        customerPhone: checkoutTarget.subscription?.customerPhone,
      });
    } catch {
      setQuoteError("Error de conexión al confirmar la salida.");
    } finally {
      setCheckoutSubmitting(false);
    }
  }

  function openVoidModal(session: PatioActiveSession) {
    setVoidTarget(session);
    setVoidReason("");
    setVoidError(null);
  }

  async function handleConfirmVoid() {
    if (!voidTarget) return;
    if (voidReason.trim().length < 3) {
      setVoidError("Escribe el motivo de la anulación (mínimo 3 caracteres).");
      return;
    }

    setVoidSubmitting(true);
    setVoidError(null);
    try {
      const response = await fetch(`/api/sessions/${voidTarget.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: voidReason.trim() }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setVoidError(data?.error ?? "No fue posible anular el ingreso.");
        return;
      }

      const voided: PatioCompletedSession = data.session;
      setSessions((prev) => prev.filter((s) => s.id !== voidTarget.id));
      setRecentCompleted((prev) => [voided, ...prev].slice(0, 10));
      setVoidTarget(null);
    } catch {
      setVoidError("Error de conexión al anular.");
    } finally {
      setVoidSubmitting(false);
    }
  }

  const occupancy = useMemo(() => {
    const counts = { MOTO: 0, CAR: 0, BIKE: 0, HEAVY: 0 };
    for (const s of sessions) {
      counts[s.vehicleType] += 1;
    }
    return counts;
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = normalizePlate(searchQuery);
    const rawQ = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (typeFilter !== "ALL" && s.vehicleType !== typeFilter) return false;
      if (!rawQ) return true;
      const matchPlate = s.plate ? s.plate.includes(q) : false;
      const matchTicket = formatTicketNumber(s.ticketNumber)
        .toLowerCase()
        .includes(rawQ);
      const matchNote = s.notes?.toLowerCase().includes(rawQ) ?? false;
      return matchPlate || matchTicket || matchNote;
    });
  }, [sessions, searchQuery, typeFilter]);

  return (
    <div className="space-y-5">
      {!shiftOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span>
            No tienes un turno de caja abierto. Los cobros no se sumarán a un
            cierre hasta abrir caja.
          </span>
          <button
            type="button"
            onClick={() => setShowOpenShiftModal(true)}
            className="shrink-0 rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white transition hover:bg-amber-700"
          >
            Abrir turno
          </button>
        </div>
      )}

      {shiftSuccessMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {shiftSuccessMsg}
          </span>
          <button
            type="button"
            onClick={() => setShiftSuccessMsg(null)}
            aria-label="Ocultar aviso"
            className="rounded p-0.5 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Tarjeta de Ingreso Rápido */}
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 sm:p-5">
        <form onSubmit={handleCreateEntry} className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Ingreso rápido
            </h2>
            {detectedType && !manualOverride && (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30">
                Auto: {VEHICLE_LABELS[detectedType]}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              ref={plateInputRef}
              type="text"
              value={plate}
              onChange={(e) => handlePlateChange(e.target.value)}
              placeholder={
                vehicleType === "BIKE"
                  ? "Opcional (ej. BICI-04)"
                  : "Ej. ABC123 o ABC12D"
              }
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="flex-1 rounded-xl border-2 border-slate-300 bg-slate-50 px-4 py-3 text-center font-mono text-2xl font-black uppercase tracking-widest text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-800 sm:text-left"
            />
            <button
              type="submit"
              disabled={submittingEntry}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {submittingEntry ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Registrando...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Ingresar
                </>
              )}
            </button>
          </div>

          {/* Selector rápido de tipo de vehículo */}
          <div className="grid grid-cols-4 gap-1.5">
            {VEHICLE_PILLS.map((pill) => {
              const active = vehicleType === pill.type;
              return (
                <button
                  key={pill.type}
                  type="button"
                  onClick={() => handleSelectVehicleType(pill.type)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-500/15 dark:text-teal-300"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <VehicleIcon type={pill.type} className="h-3.5 w-3.5" />
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {/* Extras rápidos de barrio */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLeftKeys((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                leftKeys
                  ? "bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-500/40"
                  : "bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Llaves
            </button>

            <div className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
              <HardHat className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Cascos:
              </span>
              {[0, 1, 2, 3].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setHelmetsCount(count)}
                  className={`h-6 w-6 rounded-full text-[11px] font-bold transition ${
                    helmetsCount === count
                      ? "bg-teal-700 text-white"
                      : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowNote((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                showNote || notes.trim().length > 0
                  ? "bg-teal-50 text-teal-800 ring-teal-300 dark:bg-teal-500/20 dark:text-teal-300 dark:ring-teal-500/40"
                  : "bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700"
              }`}
            >
              <StickyNote className="h-3.5 w-3.5" />
              Nota
            </button>
          </div>

          {showNote && (
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={200}
              placeholder="Ej. Rayón puerta derecha, bicicleta roja..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          )}

          {entryError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{entryError}</span>
            </div>
          )}

          {lastEntry && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                {formatTicketNumber(lastEntry.ticketNumber)} ·{" "}
                {lastEntry.plate ?? VEHICLE_LABELS[lastEntry.vehicleType]} ingresó
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={buildWhatsAppUrl(
                    buildEntryWhatsAppMessage({
                      parkingName: parking.name,
                      ticketNumber: lastEntry.ticketNumber,
                      plate: lastEntry.plate,
                      vehicleType: lastEntry.vehicleType,
                      entryAt: lastEntry.entryAt,
                      leftKeys: lastEntry.leftKeys,
                      helmetsCount: lastEntry.helmetsCount,
                      notes: lastEntry.notes,
                      hasSubscription: isSubActiveAt(
                        lastEntry.subscription,
                        nowMs
                      ),
                      ticketFooter: parking.ticketFooter,
                      timezone: parking.timezone,
                    }),
                    lastEntry.subscription?.customerPhone
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
                <Link
                  href={`/tiquete/${lastEntry.id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  58mm
                </Link>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Ocupación en vivo */}
      <section className="grid grid-cols-3 gap-2.5">
        <div
          className={`rounded-2xl px-3.5 py-3 shadow-sm ring-1 ${occupancyColor(occupancy.MOTO, parking.capacityMotos)}`}
        >
          <p className="text-[11px] font-medium opacity-75">Motos</p>
          <p className="text-lg font-black">
            {occupancy.MOTO}
            <span className="text-xs font-medium opacity-60">
              {" "}
              / {parking.capacityMotos}
            </span>
          </p>
        </div>
        <div
          className={`rounded-2xl px-3.5 py-3 shadow-sm ring-1 ${occupancyColor(occupancy.CAR, parking.capacityCars)}`}
        >
          <p className="text-[11px] font-medium opacity-75">Carros</p>
          <p className="text-lg font-black">
            {occupancy.CAR}
            <span className="text-xs font-medium opacity-60">
              {" "}
              / {parking.capacityCars}
            </span>
          </p>
        </div>
        <div
          className={`rounded-2xl px-3.5 py-3 shadow-sm ring-1 ${occupancyColor(occupancy.BIKE, parking.capacityBikes)}`}
        >
          <p className="text-[11px] font-medium opacity-75">Bicis</p>
          <p className="text-lg font-black">
            {occupancy.BIKE}
            <span className="text-xs font-medium opacity-60">
              {" "}
              / {parking.capacityBikes}
            </span>
          </p>
        </div>
      </section>

      {/* Lista de vehículos adentro */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            En patio ahora ({sessions.length})
          </h3>
          {userRole === "OWNER" && (
            <Link
              href="/app/tarifas"
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50 dark:bg-slate-900 dark:text-teal-300 dark:ring-teal-500/30 dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5" />
              Tarifas
            </Link>
          )}
        </div>

        {/* Buscador y filtro */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por placa, #tiquete o nota..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="flex gap-1 overflow-x-auto">
            {(
              [
                { value: "ALL", label: "Todos" },
                { value: "MOTO", label: "Motos" },
                { value: "CAR", label: "Carros" },
                { value: "BIKE", label: "Bicis" },
              ] as const
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setTypeFilter(f.value)}
                className={`shrink-0 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  typeFilter === f.value
                    ? "bg-slate-900 text-white dark:bg-teal-600"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
            <Clock className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {sessions.length === 0
                ? "El patio está vacío"
                : "No hay coincidencias"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {sessions.length === 0
                ? "Digita una placa arriba para registrar el primer ingreso."
                : "Prueba con otra placa o cambia el filtro."}
            </p>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {filteredSessions.map((session) => {
              const rule = tariffsByType.get(session.vehicleType);
              const subActive = isSubActiveAt(session.subscription, nowMs);
              const entryDate = new Date(session.entryAt);
              const estimate = rule
                ? calculateParkingFee({
                    entryAt: entryDate,
                    exitAt: new Date(Math.max(nowMs, entryDate.getTime())),
                    rule,
                    hasActiveSubscription: subActive,
                    timezone: parking.timezone,
                  })
                : null;
              const liveMinutes =
                estimate?.totalMinutes ??
                Math.max(
                  0,
                  Math.ceil((nowMs - entryDate.getTime()) / 60_000)
                );

              const entryWaUrl = buildWhatsAppUrl(
                buildEntryWhatsAppMessage({
                  parkingName: parking.name,
                  ticketNumber: session.ticketNumber,
                  plate: session.plate,
                  vehicleType: session.vehicleType,
                  entryAt: session.entryAt,
                  leftKeys: session.leftKeys,
                  helmetsCount: session.helmetsCount,
                  notes: session.notes,
                  hasSubscription: subActive,
                  ticketFooter: parking.ticketFooter,
                  timezone: parking.timezone,
                }),
                session.subscription?.customerPhone
              );

              return (
                <article
                  key={session.id}
                  className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                          <VehicleIcon
                            type={session.vehicleType}
                            className="h-5 w-5"
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-mono text-lg font-black tracking-wide text-slate-900 dark:text-slate-100">
                              {session.plate ?? "SIN PLACA"}
                            </p>
                            {subActive && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                                MENSUAL
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatTicketNumber(session.ticketNumber)} ·{" "}
                            {VEHICLE_LABELS[session.vehicleType]} ·{" "}
                            {formatBogotaTime(session.entryAt, parking.timezone)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-black text-teal-800 dark:text-teal-300">
                          {estimate ? formatCop(estimate.finalAmountCop) : "—"}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {formatDuration(liveMinutes)}
                        </p>
                      </div>
                    </div>

                    {(session.leftKeys ||
                      session.helmetsCount > 0 ||
                      session.notes) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {session.leftKeys && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                            <KeyRound className="h-3 w-3" />
                            Llaves
                          </span>
                        )}
                        {session.helmetsCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <HardHat className="h-3 w-3" />
                            {session.helmetsCount}{" "}
                            {session.helmetsCount === 1 ? "casco" : "cascos"}
                          </span>
                        )}
                        {session.notes && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {session.notes}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openCheckoutModal(session)}
                      className="flex-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-800 active:scale-[0.99]"
                    >
                      Cobrar / Salir
                    </button>
                    <Link
                      href={`/tiquete/${session.id}`}
                      title="Imprimir tirilla 58mm"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <Printer className="h-4 w-4" />
                    </Link>
                    <a
                      href={entryWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Enviar tiquete por WhatsApp"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => openVoidModal(session)}
                      title="Anular ingreso"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 transition hover:bg-red-50 dark:border-red-500/30 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-500/15"
                    >
                      <Ban className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Últimas salidas recientes (colapsable) */}
      {recentCompleted.length > 0 && (
        <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <button
            type="button"
            onClick={() => setShowRecent((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-800 dark:text-slate-100"
          >
            <span>Últimas salidas recientes ({recentCompleted.length})</span>
            {showRecent ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showRecent && (
            <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
              {recentCompleted.map((item) => {
                const method = item.payments[0]?.method ?? "CASH";
                const minutes = item.exitAt
                  ? Math.max(
                      0,
                      Math.ceil(
                        (new Date(item.exitAt).getTime() -
                          new Date(item.entryAt).getTime()) /
                          60_000
                      )
                    )
                  : 0;
                const waExitUrl =
                  item.status === "COMPLETED" && item.exitAt
                    ? buildWhatsAppUrl(
                        buildExitWhatsAppMessage({
                          parkingName: parking.name,
                          ticketNumber: item.ticketNumber,
                          plate: item.plate,
                          vehicleType: item.vehicleType,
                          entryAt: item.entryAt,
                          exitAt: item.exitAt,
                          totalMinutes: minutes,
                          subtotalCop:
                            item.calculatedAmountCop ?? item.finalAmountCop ?? 0,
                          discountCop: item.discountCop,
                          finalAmountCop: item.finalAmountCop ?? 0,
                          method,
                          ticketFooter: parking.ticketFooter,
                          timezone: parking.timezone,
                        })
                      )
                    : null;

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono">
                          {item.plate ?? VEHICLE_LABELS[item.vehicleType]}
                        </span>{" "}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {formatTicketNumber(item.ticketNumber)}
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.status === "VOIDED"
                          ? `Anulado: ${item.voidOrDiscountReason ?? "Sin motivo"}`
                          : `${formatDuration(minutes)} · ${
                              (item.finalAmountCop ?? 0) === 0
                                ? "Sin cobro"
                                : PAYMENT_METHOD_LABELS[method]
                            }`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {item.status === "VOIDED" ? (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30">
                          Anulado
                        </span>
                      ) : (
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {formatCop(item.finalAmountCop ?? 0)}
                        </span>
                      )}
                      {waExitUrl && (
                        <a
                          href={waExitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300"
                          title="Reenviar recibo por WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <Link
                        href={`/tiquete/${item.id}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                        title="Reimprimir tirilla"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Modal de Cobro / Salida */}
      {checkoutTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-md sm:rounded-2xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  {checkoutSuccess ? "Salida registrada" : "Cobro y salida"} ·{" "}
                  {formatTicketNumber(checkoutTarget.ticketNumber)}
                </p>
                <h3 className="font-mono text-2xl font-black text-slate-900 dark:text-slate-100">
                  {checkoutTarget.plate ??
                    VEHICLE_LABELS[checkoutTarget.vehicleType]}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCheckoutModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {checkoutSuccess ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Total cobrado
                  </p>
                  <p className="text-3xl font-black text-slate-900 dark:text-slate-100">
                    {formatCop(checkoutSuccess.session.finalAmountCop ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {formatDuration(checkoutSuccess.totalMinutes)} ·{" "}
                    {(checkoutSuccess.session.finalAmountCop ?? 0) === 0
                      ? "Sin cobro"
                      : PAYMENT_METHOD_LABELS[checkoutSuccess.method]}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <a
                    href={buildWhatsAppUrl(
                      buildExitWhatsAppMessage({
                        parkingName: parking.name,
                        ticketNumber: checkoutSuccess.session.ticketNumber,
                        plate: checkoutSuccess.session.plate,
                        vehicleType: checkoutSuccess.session.vehicleType,
                        entryAt: checkoutSuccess.session.entryAt,
                        exitAt:
                          checkoutSuccess.session.exitAt ??
                          new Date().toISOString(),
                        totalMinutes: checkoutSuccess.totalMinutes,
                        subtotalCop:
                          checkoutSuccess.session.calculatedAmountCop ?? 0,
                        discountCop: checkoutSuccess.session.discountCop,
                        finalAmountCop:
                          checkoutSuccess.session.finalAmountCop ?? 0,
                        method: checkoutSuccess.method,
                        ticketFooter: parking.ticketFooter,
                        timezone: parking.timezone,
                      }),
                      checkoutSuccess.customerPhone
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar recibo por WhatsApp
                  </a>
                  <Link
                    href={`/tiquete/${checkoutSuccess.session.id}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <Printer className="h-4 w-4" />
                    Imprimir tirilla 58mm
                  </Link>
                  <button
                    type="button"
                    onClick={closeCheckoutModal}
                    className="w-full rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : quoteLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-slate-500 dark:text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-teal-700 dark:text-teal-400" />
                <p className="text-sm">Calculando tiempo exacto en servidor...</p>
              </div>
            ) : quoteData ? (
              <div className="space-y-4">
                {!shiftOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <span>Sin turno abierto: este cobro no se sumará a un cierre.</span>
                    <button
                      type="button"
                      onClick={() => setShowOpenShiftModal(true)}
                      className="font-bold underline hover:text-amber-700 dark:hover:text-amber-100"
                    >
                      Abrir turno
                    </button>
                  </div>
                )}

                {quoteError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{quoteError}</span>
                  </div>
                )}

                {/* Resumen de cobro */}
                <div className="rounded-xl bg-slate-900 p-4 text-white dark:bg-slate-950 dark:ring-1 dark:ring-slate-800">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-slate-300">
                      Tiempo: {formatDuration(quoteData.quote.totalMinutes)}
                    </span>
                    <span className="text-3xl font-black text-teal-300">
                      {formatCop(amountDue)}
                    </span>
                  </div>

                  <ul className="mt-3 space-y-1 border-t border-slate-700 pt-2.5 text-xs text-slate-300">
                    {quoteData.quote.breakdown.map((line, i) => (
                      <li
                        key={`${line.label}-${i}`}
                        className="flex justify-between gap-2"
                      >
                        <span>{line.label}</span>
                        <span className="font-semibold text-white">
                          {formatCop(line.amountCop)}
                        </span>
                      </li>
                    ))}
                    {effectiveDiscount > 0 && (
                      <li className="flex justify-between gap-2 text-amber-300">
                        <span>Descuento manual</span>
                        <span className="font-semibold">
                          -{formatCop(effectiveDiscount)}
                        </span>
                      </li>
                    )}
                  </ul>
                </div>

                {/* Método de pago */}
                {amountDue > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Medio de pago
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                      {PAYMENT_OPTIONS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition ${
                            paymentMethod === m
                              ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-500/20 dark:text-teal-300"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                          }`}
                        >
                          {PAYMENT_METHOD_LABELS[m]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Calculadora de devuelta */}
                {paymentMethod === "CASH" && amountDue > 0 && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="cashReceived"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Calculadora de devuelta
                      </label>
                      {cashDelta !== null && (
                        <span
                          className={`text-xs font-bold ${
                            cashDelta >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {cashDelta >= 0
                            ? `Devuelta: ${formatCop(cashDelta)}`
                            : `Faltan: ${formatCop(Math.abs(cashDelta))}`}
                        </span>
                      )}
                    </div>

                    <CopInput
                      id="cashReceived"
                      allowEmpty
                      placeholder="Recibido en efectivo"
                      value={cashReceived}
                      onValueChange={setCashReceived}
                    />

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCashReceived(amountDue)}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50 dark:bg-slate-900 dark:text-teal-300 dark:ring-teal-500/30"
                      >
                        Exacto
                      </button>
                      {QUICK_CASH_AMOUNTS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashReceived(amt)}
                          className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800"
                        >
                          {formatCop(amt)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Descuento antifraude opcional */}
                {quoteData.quote.finalAmountCop > 0 && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowDiscount((v) => !v)}
                      className="text-xs font-semibold text-slate-600 underline hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {showDiscount
                        ? "Quitar descuento"
                        : "Aplicar descuento (queda en auditoría)"}
                    </button>

                    {showDiscount && (
                      <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                        <CopInput
                          id="discountCop"
                          max={quoteData.quote.finalAmountCop}
                          value={discountCop}
                          onValueChange={(val) => setDiscountCop(val ?? 0)}
                          ariaLabel="Descuento en COP"
                        />
                        <input
                          type="text"
                          value={discountReason}
                          onChange={(e) => setDiscountReason(e.target.value)}
                          placeholder="Motivo obligatorio (ej. Convenio tienda)"
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleConfirmCheckout}
                  disabled={checkoutSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
                >
                  {checkoutSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Confirmando salida...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Confirmar {amountDue > 0 ? formatCop(amountDue) : "salida"}
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm font-medium text-red-600 dark:text-red-400">
                  {quoteError}
                </p>
                <button
                  type="button"
                  onClick={closeCheckoutModal}
                  className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Anulación (Antifraude) */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-sm sm:rounded-2xl">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                  Anular ingreso · {formatTicketNumber(voidTarget.ticketNumber)}
                </p>
                <h3 className="font-mono text-xl font-black text-slate-900 dark:text-slate-100">
                  {voidTarget.plate ?? VEHICLE_LABELS[voidTarget.vehicleType]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Este registro no se borra: quedará marcado como anulado en el
              historial de auditoría del dueño.
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {VOID_REASON_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setVoidReason(chip);
                    setVoidError(null);
                  }}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  {chip}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={voidReason}
              onChange={(e) => {
                setVoidReason(e.target.value);
                setVoidError(null);
              }}
              placeholder="Escribe el motivo de la anulación..."
              className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />

            {voidError && (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {voidError}
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmVoid}
                disabled={voidSubmitting}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {voidSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Ban className="h-4 w-4" />
                )}
                Anular
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Abrir Turno en el mismo Patio */}
      <OpenShiftModal
        open={showOpenShiftModal}
        onClose={() => setShowOpenShiftModal(false)}
        onOpened={handleShiftOpened}
      />
    </div>
  );
}
