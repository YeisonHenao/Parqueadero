import { formatCop } from "@/domain/plates";

export type TariffBillingMode = "MINUTE" | "FRACTION" | "HOUR" | "FLAT";
export type TariffVehicleType = "CAR" | "MOTO" | "BIKE" | "HEAVY";

export interface TariffRuleConfig {
  vehicleType?: TariffVehicleType;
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
}

export interface FeeCalculationInput {
  entryAt: Date;
  exitAt: Date;
  rule: TariffRuleConfig;
  hasActiveSubscription?: boolean;
  timezone?: string;
}

export interface FeeBreakdownItem {
  label: string;
  amountCop: number;
}

export interface FeeCalculationResult {
  totalMinutes: number;
  billableMinutes: number;
  subtotalCop: number;
  finalAmountCop: number;
  appliedGrace: boolean;
  appliedSubscription: boolean;
  appliedDailyCap: boolean;
  appliedNightRate: boolean;
  appliedRoundingDeltaCop: number;
  breakdown: FeeBreakdownItem[];
}

const MINUTES_PER_DAY = 1440;

/**
 * Redondea hacia arriba un monto entero COP al múltiplo indicado (ej. 50 o 100).
 */
export function roundUpToStep(amount: number, step: number): number {
  if (amount <= 0) return 0;
  if (step <= 1) return Math.round(amount);
  return Math.ceil(amount / step) * step;
}

/**
 * Formatea una duración en minutos a texto legible en español (ej. "2 h 20 min").
 */
export function formatDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return "0 min";

  const days = Math.floor(safe / MINUTES_PER_DAY);
  const hours = Math.floor((safe % MINUTES_PER_DAY) / 60);
  const minutes = safe % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} d`);
  if (hours > 0) parts.push(`${hours} h`);
  if (minutes > 0) parts.push(`${minutes} min`);
  return parts.join(" ");
}

/**
 * Extrae hora, minuto y segundo locales según una zona horaria IANA (default America/Bogota).
 */
export function getLocalTimeParts(
  date: Date,
  timezone: string = "America/Bogota"
): { hour: number; minute: number; second: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const second = Number(parts.find((p) => p.type === "second")?.value ?? 0);
  return {
    hour: hour === 24 ? 0 : hour,
    minute,
    second,
  };
}

function isTimeInsideWindow(
  hour: number,
  minute: number,
  second: number,
  startHour: number,
  endHour: number,
  allowExactEnd: boolean
): boolean {
  if (allowExactEnd && hour === endHour && minute === 0 && second === 0) {
    return true;
  }
  if (startHour > endHour) {
    // Cruza medianoche (ej. 20:00 -> 06:00)
    return hour >= startHour || hour < endHour;
  }
  // Misma jornada (ej. 00:00 -> 06:00)
  return hour >= startHour && hour < endHour;
}

function computeBaseForMinutes(
  minutes: number,
  rule: TariffRuleConfig
): { amountCop: number; breakdown: FeeBreakdownItem[] } {
  if (minutes <= 0) {
    return { amountCop: 0, breakdown: [] };
  }

  const hasFirstHour =
    rule.firstHourPriceCop !== null && rule.firstHourPriceCop > 0;

  if (rule.billingMode === "FLAT") {
    return {
      amountCop: rule.unitPriceCop,
      breakdown: [{ label: "Tarifa plena", amountCop: rule.unitPriceCop }],
    };
  }

  if (rule.billingMode === "MINUTE") {
    if (hasFirstHour && rule.firstHourPriceCop !== null) {
      if (minutes <= 60) {
        return {
          amountCop: rule.firstHourPriceCop,
          breakdown: [
            { label: "Primera hora", amountCop: rule.firstHourPriceCop },
          ],
        };
      }
      const extraMinutes = minutes - 60;
      const extraAmount = extraMinutes * rule.unitPriceCop;
      return {
        amountCop: rule.firstHourPriceCop + extraAmount,
        breakdown: [
          { label: "Primera hora", amountCop: rule.firstHourPriceCop },
          {
            label: `${extraMinutes} min adicionales (${formatCop(rule.unitPriceCop)}/min)`,
            amountCop: extraAmount,
          },
        ],
      };
    }

    const total = minutes * rule.unitPriceCop;
    return {
      amountCop: total,
      breakdown: [
        {
          label: `${minutes} min × ${formatCop(rule.unitPriceCop)}`,
          amountCop: total,
        },
      ],
    };
  }

  // FRACTION o HOUR
  const stepMin =
    rule.billingMode === "HOUR" ? 60 : Math.max(1, rule.fractionMinutes);
  const unitLabel = rule.billingMode === "HOUR" ? "hora" : `fracción ${stepMin} min`;

  if (hasFirstHour && rule.firstHourPriceCop !== null) {
    if (minutes <= 60) {
      return {
        amountCop: rule.firstHourPriceCop,
        breakdown: [
          { label: "Primera hora", amountCop: rule.firstHourPriceCop },
        ],
      };
    }
    const extraMinutes = minutes - 60;
    const extraUnits = Math.ceil(extraMinutes / stepMin);
    const extraAmount = extraUnits * rule.unitPriceCop;
    const plural = extraUnits === 1 ? "" : rule.billingMode === "HOUR" ? "s" : "";
    return {
      amountCop: rule.firstHourPriceCop + extraAmount,
      breakdown: [
        { label: "Primera hora", amountCop: rule.firstHourPriceCop },
        {
          label: `${extraUnits} ${unitLabel}${plural} adicional${extraUnits === 1 ? "" : "es"} (${formatCop(rule.unitPriceCop)})`,
          amountCop: extraAmount,
        },
      ],
    };
  }

  const units = Math.ceil(minutes / stepMin);
  const total = units * rule.unitPriceCop;
  const labelText =
    rule.billingMode === "HOUR"
      ? `${units} ${units === 1 ? "hora" : "horas"} × ${formatCop(rule.unitPriceCop)}`
      : `${units} ${units === 1 ? "fracción" : "fracciones"} de ${stepMin} min × ${formatCop(rule.unitPriceCop)}`;

  return {
    amountCop: total,
    breakdown: [{ label: labelText, amountCop: total }],
  };
}

/**
 * Motor puro de cálculo de tarifas para parqueaderos de barrio en Colombia.
 * Puede ejecutarse tanto en el servidor (cobro definitivo) como en el cliente (simulador/vista previa).
 */
export function calculateParkingFee(
  input: FeeCalculationInput
): FeeCalculationResult {
  const {
    entryAt,
    exitAt,
    rule,
    hasActiveSubscription = false,
    timezone = "America/Bogota",
  } = input;

  const diffMs = Math.max(0, exitAt.getTime() - entryAt.getTime());
  const totalMinutes = diffMs === 0 ? 0 : Math.ceil(diffMs / 60_000);

  if (hasActiveSubscription) {
    return {
      totalMinutes,
      billableMinutes: 0,
      subtotalCop: 0,
      finalAmountCop: 0,
      appliedGrace: false,
      appliedSubscription: true,
      appliedDailyCap: false,
      appliedNightRate: false,
      appliedRoundingDeltaCop: 0,
      breakdown: [{ label: "Mensualidad vigente", amountCop: 0 }],
    };
  }

  if (totalMinutes <= rule.graceMinutes) {
    return {
      totalMinutes,
      billableMinutes: 0,
      subtotalCop: 0,
      finalAmountCop: 0,
      appliedGrace: true,
      appliedSubscription: false,
      appliedDailyCap: false,
      appliedNightRate: false,
      appliedRoundingDeltaCop: 0,
      breakdown: [
        {
          label: `Tiempo de gracia (≤ ${rule.graceMinutes} min)`,
          amountCop: 0,
        },
      ],
    };
  }

  const hasDailyCap = rule.dailyCapCop !== null && rule.dailyCapCop > 0;
  const dailyCap = rule.dailyCapCop ?? 0;

  let subtotalCop = 0;
  let breakdown: FeeBreakdownItem[] = [];
  let appliedDailyCap = false;
  let appliedNightRate = false;

  // Caso especial: tarifa plana de varios días (> 24h)
  if (rule.billingMode === "FLAT" && totalMinutes > MINUTES_PER_DAY) {
    const days = Math.ceil(totalMinutes / MINUTES_PER_DAY);
    const perDay = hasDailyCap
      ? Math.min(rule.unitPriceCop, dailyCap)
      : rule.unitPriceCop;
    appliedDailyCap = hasDailyCap && dailyCap < rule.unitPriceCop;
    subtotalCop = days * perDay;
    breakdown = [
      {
        label: appliedDailyCap
          ? `${days} días × tope diario (${formatCop(perDay)})`
          : `${days} días × tarifa plena (${formatCop(perDay)})`,
        amountCop: subtotalCop,
      },
    ];
  } else if (hasDailyCap && totalMinutes > MINUTES_PER_DAY) {
    // Estadía multi-día con tope diario
    const fullDays = Math.floor(totalMinutes / MINUTES_PER_DAY);
    const remMinutes = totalMinutes % MINUTES_PER_DAY;
    const rawDayResult = computeBaseForMinutes(MINUTES_PER_DAY, rule);
    const perFullDay = Math.min(rawDayResult.amountCop, dailyCap);
    const fullDayCapped = rawDayResult.amountCop > dailyCap;

    let total = fullDays * perFullDay;
    const items: FeeBreakdownItem[] = [
      {
        label: fullDayCapped
          ? `${fullDays} ${fullDays === 1 ? "día" : "días"} × tope diario (${formatCop(perFullDay)})`
          : `${fullDays} ${fullDays === 1 ? "día" : "días"} × ${formatCop(perFullDay)}`,
        amountCop: total,
      },
    ];
    if (fullDayCapped) appliedDailyCap = true;

    if (remMinutes > 0) {
      const remResult = computeBaseForMinutes(remMinutes, rule);
      const remAmount = Math.min(remResult.amountCop, dailyCap);
      if (remResult.amountCop > dailyCap) {
        appliedDailyCap = true;
        items.push({
          label: `Saldo ${formatDuration(remMinutes)} (tope diario aplicado)`,
          amountCop: remAmount,
        });
      } else {
        items.push({
          label: `Saldo ${formatDuration(remMinutes)}`,
          amountCop: remAmount,
        });
      }
      total += remAmount;
    }

    subtotalCop = total;
    breakdown = items;
  } else {
    // Estadía <= 24h (o sin tope diario)
    const baseResult = computeBaseForMinutes(totalMinutes, rule);
    subtotalCop = baseResult.amountCop;
    breakdown = [...baseResult.breakdown];

    // Tarifa nocturna (tope nocturno) si la estadía ocurre dentro de la ventana
    if (
      rule.nightFlatPriceCop !== null &&
      rule.nightFlatPriceCop > 0 &&
      rule.nightStartHour !== null &&
      rule.nightEndHour !== null &&
      rule.nightStartHour !== rule.nightEndHour
    ) {
      const windowHours =
        rule.nightStartHour > rule.nightEndHour
          ? 24 - rule.nightStartHour + rule.nightEndHour
          : rule.nightEndHour - rule.nightStartHour;
      const entryParts = getLocalTimeParts(entryAt, timezone);
      const exitParts = getLocalTimeParts(exitAt, timezone);

      const entryInNight = isTimeInsideWindow(
        entryParts.hour,
        entryParts.minute,
        entryParts.second,
        rule.nightStartHour,
        rule.nightEndHour,
        false
      );
      const exitInNight = isTimeInsideWindow(
        exitParts.hour,
        exitParts.minute,
        exitParts.second,
        rule.nightStartHour,
        rule.nightEndHour,
        true
      );

      if (
        totalMinutes <= windowHours * 60 &&
        entryInNight &&
        exitInNight &&
        rule.nightFlatPriceCop < subtotalCop
      ) {
        subtotalCop = rule.nightFlatPriceCop;
        appliedNightRate = true;
        breakdown = [
          {
            label: `Tarifa nocturna aplicada (${String(rule.nightStartHour).padStart(2, "0")}:00–${String(rule.nightEndHour).padStart(2, "0")}:00)`,
            amountCop: rule.nightFlatPriceCop,
          },
        ];
      }
    }

    // Tope diario (<= 24h)
    if (hasDailyCap && subtotalCop > dailyCap) {
      subtotalCop = dailyCap;
      appliedDailyCap = true;
      breakdown = [
        {
          label: `Tope diario aplicado`,
          amountCop: dailyCap,
        },
      ];
    }
  }

  const finalAmountCop = roundUpToStep(subtotalCop, rule.roundingStepCop);
  const appliedRoundingDeltaCop = finalAmountCop - subtotalCop;

  if (appliedRoundingDeltaCop > 0) {
    breakdown.push({
      label: `Redondeo a múltiplos de ${formatCop(rule.roundingStepCop)}`,
      amountCop: appliedRoundingDeltaCop,
    });
  }

  return {
    totalMinutes,
    billableMinutes: totalMinutes,
    subtotalCop,
    finalAmountCop,
    appliedGrace: false,
    appliedSubscription: false,
    appliedDailyCap,
    appliedNightRate,
    appliedRoundingDeltaCop,
    breakdown,
  };
}
