"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bike,
  Calculator,
  Car,
  CheckCircle2,
  Loader2,
  Moon,
  Save,
  Store,
  Truck,
} from "lucide-react";
import { CopInput } from "@/components/CopInput";
import { formatCop } from "@/domain/currency";
import {
  calculateParkingFee,
  formatDuration,
  type TariffBillingMode,
  type TariffVehicleType,
} from "@/domain/tariffs/calculateFee";

export interface EditableTariffRule {
  vehicleType: TariffVehicleType;
  billingMode: TariffBillingMode;
  unitPriceCop: number;
  fractionMinutes: number;
  firstHourPriceCop: number | null;
  graceMinutes: number;
  dailyCapCop: number | null;
  nightFlatPriceCop: number | null;
  nightStartHour: number | null;
  nightEndHour: number | null;
  roundingStepCop: number;
  isActive: boolean;
}

export interface EditableParkingSettings {
  name: string;
  address: string;
  city: string;
  phone: string;
  capacityCars: number;
  capacityMotos: number;
  capacityBikes: number;
  ticketFooter: string;
}

interface TariffSettingsClientProps {
  initialTariffs: EditableTariffRule[];
  initialParking: EditableParkingSettings;
  timezone: string;
}

const VEHICLE_META: Record<
  TariffVehicleType,
  { label: string; short: string }
> = {
  MOTO: { label: "Moto", short: "Moto" },
  CAR: { label: "Carro", short: "Carro" },
  BIKE: { label: "Bicicleta", short: "Bici" },
  HEAVY: { label: "Pesado", short: "Pesado" },
};

const BILLING_OPTIONS: Array<{
  value: TariffBillingMode;
  label: string;
  hint: string;
}> = [
  { value: "MINUTE", label: "Por minuto", hint: "Cobra cada minuto exacto" },
  {
    value: "FRACTION",
    label: "Por fracción",
    hint: "Ej. cada 15 o 30 minutos",
  },
  { value: "HOUR", label: "Por hora", hint: "Redondea cada hora arriba" },
  { value: "FLAT", label: "Tarifa plena", hint: "Valor único por jornada" },
];

const QUICK_SCENARIOS = [
  { label: "3 min", entryTime: "10:00", hours: 0, minutes: 3 },
  { label: "45 min", entryTime: "10:00", hours: 0, minutes: 45 },
  { label: "2h 20m", entryTime: "10:00", hours: 2, minutes: 20 },
  { label: "8h", entryTime: "08:00", hours: 8, minutes: 0 },
  { label: "Nocturno", entryTime: "20:00", hours: 9, minutes: 30 },
  { label: "1d 4h", entryTime: "08:00", hours: 28, minutes: 0 },
];

function VehicleTabIcon({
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

function parseNonNegativeInt(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, "");
  return cleaned === "" ? 0 : Number.parseInt(cleaned, 10);
}

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500";

export function TariffSettingsClient({
  initialTariffs,
  initialParking,
  timezone,
}: TariffSettingsClientProps) {
  const router = useRouter();
  const [tariffs, setTariffs] = useState<EditableTariffRule[]>(initialTariffs);
  const [parking, setParking] =
    useState<EditableParkingSettings>(initialParking);
  const [selectedType, setSelectedType] = useState<TariffVehicleType>(
    initialTariffs[0]?.vehicleType ?? "MOTO"
  );

  // Estado del simulador
  const [simEntryTime, setSimEntryTime] = useState("10:00");
  const [simHours, setSimHours] = useState(2);
  const [simMinutes, setSimMinutes] = useState(20);
  const [simSubscription, setSimSubscription] = useState(false);

  // Estado de guardado
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeRule =
    tariffs.find((t) => t.vehicleType === selectedType) ?? tariffs[0];

  function updateActiveRule(patch: Partial<EditableTariffRule>) {
    setSuccessMessage(null);
    setError(null);
    setTariffs((prev) =>
      prev.map((rule) =>
        rule.vehicleType === selectedType ? { ...rule, ...patch } : rule
      )
    );
  }

  function updateParking(patch: Partial<EditableParkingSettings>) {
    setSuccessMessage(null);
    setError(null);
    setParking((prev) => ({ ...prev, ...patch }));
  }

  const nightEnabled = activeRule.nightFlatPriceCop !== null;

  function toggleNightRate(enabled: boolean) {
    if (enabled) {
      updateActiveRule({
        nightFlatPriceCop:
          activeRule.vehicleType === "MOTO"
            ? 6000
            : activeRule.vehicleType === "CAR"
              ? 10000
              : 4000,
        nightStartHour: 20,
        nightEndHour: 6,
      });
    } else {
      updateActiveRule({
        nightFlatPriceCop: null,
        nightStartHour: null,
        nightEndHour: null,
      });
    }
  }

  const simulation = useMemo(() => {
    const [hhStr, mmStr] = simEntryTime.split(":");
    const hh = String(Math.min(23, Math.max(0, Number(hhStr) || 0))).padStart(
      2,
      "0"
    );
    const mm = String(Math.min(59, Math.max(0, Number(mmStr) || 0))).padStart(
      2,
      "0"
    );
    const entryAt = new Date(`2026-12-19T${hh}:${mm}:00-05:00`);
    const durationMin = Math.max(0, simHours * 60 + simMinutes);
    const exitAt = new Date(entryAt.getTime() + durationMin * 60_000);

    return calculateParkingFee({
      entryAt,
      exitAt,
      rule: activeRule,
      hasActiveSubscription: simSubscription,
      timezone,
    });
  }, [activeRule, simEntryTime, simHours, simMinutes, simSubscription, timezone]);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/tariffs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tariffs,
          parking: {
            name: parking.name,
            address: parking.address.trim() || null,
            city: parking.city.trim() || null,
            phone: parking.phone.trim() || null,
            capacityCars: parking.capacityCars,
            capacityMotos: parking.capacityMotos,
            capacityBikes: parking.capacityBikes,
            ticketFooter: parking.ticketFooter.trim() || null,
          },
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No se pudieron guardar los cambios.");
        setSaving(false);
        return;
      }

      const changedCount = Number(data?.changedCount ?? 0);
      setSuccessMessage(
        changedCount > 0
          ? `Configuración guardada. Se actualizaron ${changedCount} ${changedCount === 1 ? "tarifa" : "tarifas"} y quedó registrado en auditoría.`
          : "Datos del parqueadero guardados sin cambios en tarifas."
      );
      router.refresh();
    } catch {
      setError("Error de conexión al guardar. Intenta nuevamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Tarifas y Configuración
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Ajusta el cobro por vehículo y prueba ejemplos en vivo antes de
          guardar. Cada cambio queda registrado en auditoría.
        </p>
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

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Selector de tipo de vehículo */}
      <div className="grid grid-cols-4 gap-2 rounded-2xl bg-slate-200/70 p-1.5 dark:bg-slate-800">
        {tariffs.map((rule) => {
          const isSelected = rule.vehicleType === selectedType;
          return (
            <button
              key={rule.vehicleType}
              type="button"
              onClick={() => setSelectedType(rule.vehicleType)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:text-sm ${
                isSelected
                  ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <VehicleTabIcon type={rule.vehicleType} className="h-4 w-4" />
              <span className="sm:hidden">
                {VEHICLE_META[rule.vehicleType].short}
              </span>
              <span className="hidden sm:inline">
                {VEHICLE_META[rule.vehicleType].label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Editor + Simulador en 2 columnas en escritorio */}
      <div className="grid gap-5 lg:grid-cols-5">
        {/* Editor de regla */}
        <section className="space-y-5 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                <VehicleTabIcon
                  type={activeRule.vehicleType}
                  className="h-5 w-5"
                />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Regla para {VEHICLE_META[activeRule.vehicleType].label}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Todos los valores se cobran en pesos colombianos (COP)
                </p>
              </div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={activeRule.isActive}
                onChange={(e) =>
                  updateActiveRule({ isActive: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Activa
            </label>
          </div>

          {/* Modo de cobro */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
              Modo de cobro
            </label>
            <div className="grid grid-cols-2 gap-2">
              {BILLING_OPTIONS.map((option) => {
                const active = activeRule.billingMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() =>
                      updateActiveRule({ billingMode: option.value })
                    }
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-500/15 dark:text-teal-200"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <p className="text-sm font-semibold">{option.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {option.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Valores numéricos */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="unitPriceCop"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {activeRule.billingMode === "MINUTE"
                  ? "Valor por minuto (COP)"
                  : activeRule.billingMode === "FRACTION"
                    ? "Valor por fracción (COP)"
                    : activeRule.billingMode === "HOUR"
                      ? "Valor por hora (COP)"
                      : "Valor tarifa plena (COP)"}
              </label>
              <CopInput
                id="unitPriceCop"
                value={activeRule.unitPriceCop}
                onValueChange={(val) =>
                  updateActiveRule({ unitPriceCop: val ?? 0 })
                }
              />
            </div>

            {activeRule.billingMode === "FRACTION" && (
              <div>
                <label
                  htmlFor="fractionMinutes"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Duración de fracción (min)
                </label>
                <input
                  id="fractionMinutes"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1440}
                  value={activeRule.fractionMinutes}
                  onChange={(e) =>
                    updateActiveRule({
                      fractionMinutes: Math.max(
                        1,
                        parseNonNegativeInt(e.target.value)
                      ),
                    })
                  }
                  className={`${INPUT_CLASS} font-semibold`}
                />
              </div>
            )}

            {activeRule.billingMode !== "FLAT" && (
              <div>
                <label
                  htmlFor="firstHourPriceCop"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Primera hora especial (opcional)
                </label>
                <CopInput
                  id="firstHourPriceCop"
                  allowEmpty
                  placeholder="Sin valor especial"
                  value={activeRule.firstHourPriceCop}
                  onValueChange={(val) =>
                    updateActiveRule({ firstHourPriceCop: val })
                  }
                />
              </div>
            )}

            <div>
              <label
                htmlFor="graceMinutes"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Minutos de gracia gratis
              </label>
              <input
                id="graceMinutes"
                type="number"
                inputMode="numeric"
                min={0}
                max={120}
                value={activeRule.graceMinutes}
                onChange={(e) =>
                  updateActiveRule({
                    graceMinutes: Math.min(
                      120,
                      parseNonNegativeInt(e.target.value)
                    ),
                  })
                }
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="dailyCapCop"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Tope máximo diario / 24h (opcional)
              </label>
              <CopInput
                id="dailyCapCop"
                allowEmpty
                placeholder="Sin tope diario"
                value={activeRule.dailyCapCop}
                onValueChange={(val) => updateActiveRule({ dailyCapCop: val })}
              />
            </div>

            <div>
              <label
                htmlFor="roundingStepCop"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Redondeo hacia arriba (COP)
              </label>
              <select
                id="roundingStepCop"
                value={activeRule.roundingStepCop}
                onChange={(e) =>
                  updateActiveRule({ roundingStepCop: Number(e.target.value) })
                }
                className={INPUT_CLASS}
              >
                <option value={0}>Sin redondeo</option>
                <option value={50}>Múltiplos de $50</option>
                <option value={100}>Múltiplos de $100</option>
              </select>
            </div>
          </div>

          {/* Tarifa nocturna */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/50">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Moon className="mt-0.5 h-4 w-4 text-slate-700 dark:text-indigo-300" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tarifa nocturna (tope nocturno)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Aplica cuando la estadía ocurre dentro del horario nocturno
                    y el cálculo normal supera este valor.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={nightEnabled}
                onChange={(e) => toggleNightRate(e.target.checked)}
                aria-label="Activar tarifa nocturna"
                className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
            </div>

            {nightEnabled && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="nightStartHour"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Hora inicio (0–23)
                  </label>
                  <input
                    id="nightStartHour"
                    type="number"
                    min={0}
                    max={23}
                    value={activeRule.nightStartHour ?? 20}
                    onChange={(e) =>
                      updateActiveRule({
                        nightStartHour: Math.min(
                          23,
                          parseNonNegativeInt(e.target.value)
                        ),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="nightEndHour"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Hora fin (0–23)
                  </label>
                  <input
                    id="nightEndHour"
                    type="number"
                    min={0}
                    max={23}
                    value={activeRule.nightEndHour ?? 6}
                    onChange={(e) =>
                      updateActiveRule({
                        nightEndHour: Math.min(
                          23,
                          parseNonNegativeInt(e.target.value)
                        ),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="nightFlatPriceCop"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Valor nocturno (COP)
                  </label>
                  <CopInput
                    id="nightFlatPriceCop"
                    value={activeRule.nightFlatPriceCop ?? 0}
                    onValueChange={(val) =>
                      updateActiveRule({ nightFlatPriceCop: val ?? 0 })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-7 pr-3 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Simulador en vivo */}
        <section className="flex flex-col rounded-2xl bg-slate-900 p-5 text-white shadow-sm dark:ring-1 dark:ring-slate-800 lg:col-span-2">
          <div className="flex items-center gap-2 text-teal-300">
            <Calculator className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Simulador en vivo · {VEHICLE_META[activeRule.vehicleType].label}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {QUICK_SCENARIOS.map((sc) => (
              <button
                key={sc.label}
                type="button"
                onClick={() => {
                  setSimEntryTime(sc.entryTime);
                  setSimHours(sc.hours);
                  setSimMinutes(sc.minutes);
                  setSimSubscription(false);
                }}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-100 transition hover:bg-teal-600"
              >
                {sc.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="simEntryTime"
                className="mb-1 block text-[11px] text-slate-300"
              >
                Entrada
              </label>
              <input
                id="simEntryTime"
                type="time"
                value={simEntryTime}
                onChange={(e) => setSimEntryTime(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white focus:border-teal-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="simHours"
                className="mb-1 block text-[11px] text-slate-300"
              >
                Horas
              </label>
              <input
                id="simHours"
                type="number"
                min={0}
                max={720}
                value={simHours}
                onChange={(e) =>
                  setSimHours(parseNonNegativeInt(e.target.value))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white focus:border-teal-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="simMinutes"
                className="mb-1 block text-[11px] text-slate-300"
              >
                Minutos
              </label>
              <input
                id="simMinutes"
                type="number"
                min={0}
                max={59}
                value={simMinutes}
                onChange={(e) =>
                  setSimMinutes(
                    Math.min(59, parseNonNegativeInt(e.target.value))
                  )
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white focus:border-teal-400 focus:outline-none"
              />
            </div>
          </div>

          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={simSubscription}
              onChange={(e) => setSimSubscription(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-teal-500 focus:ring-teal-500"
            />
            Simular con mensualidad vigente
          </label>

          <div className="mt-5 rounded-xl bg-slate-800/80 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-slate-400">
                Total ({formatDuration(simulation.totalMinutes)})
              </span>
              <span className="text-3xl font-bold tracking-tight text-teal-300">
                {formatCop(simulation.finalAmountCop)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {simulation.appliedSubscription && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Mensualidad
                </span>
              )}
              {simulation.appliedGrace && (
                <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                  Gracia
                </span>
              )}
              {simulation.appliedNightRate && (
                <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                  Nocturna
                </span>
              )}
              {simulation.appliedDailyCap && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  Tope diario
                </span>
              )}
            </div>

            <ul className="mt-3 space-y-1.5 border-t border-slate-700 pt-3 text-xs">
              {simulation.breakdown.map((item, idx) => (
                <li
                  key={`${item.label}-${idx}`}
                  className="flex items-center justify-between gap-2 text-slate-300"
                >
                  <span>{item.label}</span>
                  <span className="font-medium text-white">
                    {formatCop(item.amountCop)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Capacidad y datos del tiquete */}
      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Capacidad y datos del tiquete
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Información que aparecerá en los comprobantes de WhatsApp e
              impresión térmica
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="parkingName"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Nombre del parqueadero
            </label>
            <input
              id="parkingName"
              type="text"
              value={parking.name}
              onChange={(e) => updateParking({ name: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="parkingPhone"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Teléfono / WhatsApp
            </label>
            <input
              id="parkingPhone"
              type="text"
              value={parking.phone}
              onChange={(e) => updateParking({ phone: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="parkingAddress"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Dirección
            </label>
            <input
              id="parkingAddress"
              type="text"
              value={parking.address}
              onChange={(e) => updateParking({ address: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="parkingCity"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Ciudad
            </label>
            <input
              id="parkingCity"
              type="text"
              value={parking.city}
              onChange={(e) => updateParking({ city: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="capacityMotos"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cupos motos
            </label>
            <input
              id="capacityMotos"
              type="number"
              min={0}
              value={parking.capacityMotos}
              onChange={(e) =>
                updateParking({
                  capacityMotos: parseNonNegativeInt(e.target.value),
                })
              }
              className={`${INPUT_CLASS} font-semibold`}
            />
          </div>
          <div>
            <label
              htmlFor="capacityCars"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cupos carros
            </label>
            <input
              id="capacityCars"
              type="number"
              min={0}
              value={parking.capacityCars}
              onChange={(e) =>
                updateParking({
                  capacityCars: parseNonNegativeInt(e.target.value),
                })
              }
              className={`${INPUT_CLASS} font-semibold`}
            />
          </div>
          <div>
            <label
              htmlFor="capacityBikes"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cupos bicis
            </label>
            <input
              id="capacityBikes"
              type="number"
              min={0}
              value={parking.capacityBikes}
              onChange={(e) =>
                updateParking({
                  capacityBikes: parseNonNegativeInt(e.target.value),
                })
              }
              className={`${INPUT_CLASS} font-semibold`}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="ticketFooter"
            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Aviso legal del tiquete
          </label>
          <textarea
            id="ticketFooter"
            rows={2}
            maxLength={300}
            value={parking.ticketFooter}
            onChange={(e) => updateParking({ ticketFooter: e.target.value })}
            placeholder="Ej. No nos hacemos responsables por objetos de valor dejados dentro del vehículo."
            className={INPUT_CLASS}
          />
        </div>
      </section>

      {/* Botón guardar */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Guardando cambios...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Guardar cambios
            </>
          )}
        </button>
      </div>
    </div>
  );
}
