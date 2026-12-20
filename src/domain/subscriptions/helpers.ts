import { formatCop } from "@/domain/currency";
import type { TariffVehicleType } from "@/domain/tariffs/calculateFee";
import { VEHICLE_LABELS } from "@/domain/tickets";

export type SubscriptionTrafficLight =
  | "ACTIVE"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "CANCELLED";

export interface SubscriptionVisualStatus {
  code: SubscriptionTrafficLight;
  label: string;
  daysRemaining: number;
}

const MS_PER_DAY = 86_400_000;

export function getSubscriptionVisualStatus(
  sub: { status: "ACTIVE" | "EXPIRED" | "CANCELLED"; endDate: Date | string },
  now: Date = new Date()
): SubscriptionVisualStatus {
  if (sub.status === "CANCELLED") {
    return { code: "CANCELLED", label: "Cancelada", daysRemaining: 0 };
  }

  const endDate =
    typeof sub.endDate === "string" ? new Date(sub.endDate) : sub.endDate;
  const diffMs = endDate.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / MS_PER_DAY);

  if (sub.status === "EXPIRED" || diffMs < 0) {
    return { code: "EXPIRED", label: "Vencida", daysRemaining };
  }

  if (daysRemaining <= 3) {
    return { code: "EXPIRING_SOON", label: "Por vencer", daysRemaining };
  }

  return { code: "ACTIVE", label: "Al día", daysRemaining };
}

/**
 * Calcula las fechas de inicio y fin del periodo en UTC preservando el fin de mes.
 * - BIWEEKLY: +15 días
 * - MONTHLY: +1 mes calendario (ej. 31 ene -> 28 feb o 29 feb en año bisiesto)
 */
export function computeNextPeriodDates(
  planType: "MONTHLY" | "BIWEEKLY",
  baseDate: Date
): { startDate: Date; endDate: Date } {
  const startDate = new Date(baseDate.getTime());

  if (planType === "BIWEEKLY") {
    const endDate = new Date(startDate.getTime() + 15 * MS_PER_DAY);
    return { startDate, endDate };
  }

  const targetYear = startDate.getUTCFullYear();
  const targetMonth = startDate.getUTCMonth() + 1;
  const originalDay = startDate.getUTCDate();

  // Último día del mes destino
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(originalDay, lastDayOfTargetMonth);

  const endDate = new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      startDate.getUTCHours(),
      startDate.getUTCMinutes(),
      startDate.getUTCSeconds(),
      startDate.getUTCMilliseconds()
    )
  );

  return { startDate, endDate };
}

export function formatBogotaShortDate(
  date: Date | string,
  timezone: string = "America/Bogota"
): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: timezone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

export function buildSubscriptionReminderMessage(params: {
  parkingName: string;
  customerName: string;
  plate: string;
  vehicleType: TariffVehicleType;
  endDate: Date | string;
  priceCop: number;
  statusCode: SubscriptionTrafficLight;
  daysRemaining: number;
  timezone?: string;
}): string {
  const tz = params.timezone ?? "America/Bogota";
  const formattedDate = formatBogotaShortDate(params.endDate, tz);
  const planLine = `Vehículo: ${VEHICLE_LABELS[params.vehicleType]} · Placa *${params.plate}*`;

  let statusLine: string;
  if (params.statusCode === "EXPIRED") {
    statusLine = `Te contamos que tu mensualidad venció el *${formattedDate}*.`;
  } else if (params.statusCode === "EXPIRING_SOON") {
    const dayWord = params.daysRemaining === 1 ? "día" : "días";
    statusLine = `Tu mensualidad vence en *${Math.max(0, params.daysRemaining)} ${dayWord}* (${formattedDate}).`;
  } else {
    statusLine = `Tu mensualidad está al día hasta el *${formattedDate}*.`;
  }

  return [
    `Hola ${params.customerName}, te saludamos de *${params.parkingName}*.`,
    statusLine,
    planLine,
    `Valor de renovación: *${formatCop(params.priceCop)}*`,
    "Quedamos atentos si deseas renovar. ¡Muchas gracias!",
  ].join("\n");
}
