import { formatCop } from "@/domain/currency";
import {
  formatDuration,
  type TariffVehicleType,
} from "@/domain/tariffs/calculateFee";

export type AppPaymentMethod =
  | "CASH"
  | "NEQUI"
  | "DAVIPLATA"
  | "TRANSFER"
  | "CARD";

export const VEHICLE_LABELS: Record<TariffVehicleType, string> = {
  MOTO: "Moto",
  CAR: "Carro",
  BIKE: "Bicicleta",
  HEAVY: "Pesado",
};

export const PAYMENT_METHOD_LABELS: Record<AppPaymentMethod, string> = {
  CASH: "Efectivo",
  NEQUI: "Nequi",
  DAVIPLATA: "Daviplata",
  TRANSFER: "Transferencia",
  CARD: "Datáfono",
};

export function formatTicketNumber(ticketNumber: number): string {
  return `#${String(ticketNumber).padStart(4, "0")}`;
}

export function formatBogotaDateTime(
  date: Date | string,
  timezone: string = "America/Bogota"
): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: timezone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(parsed);
}

export function formatBogotaTime(
  date: Date | string,
  timezone: string = "America/Bogota"
): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(parsed);
}

/**
 * Normaliza un celular colombiano para enlaces wa.me (57 + 10 dígitos).
 */
export function normalizeColombiaPhone(
  phone?: string | null
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length === 10 && digits.startsWith("3")) {
    return `57${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("573")) {
    return digits;
  }
  return null;
}

export function buildWhatsAppUrl(
  message: string,
  phone?: string | null
): string {
  const normalized = normalizeColombiaPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export interface EntryWhatsAppParams {
  parkingName: string;
  ticketNumber: number;
  plate: string | null;
  vehicleType: TariffVehicleType;
  entryAt: Date | string;
  leftKeys?: boolean;
  helmetsCount?: number;
  notes?: string | null;
  hasSubscription?: boolean;
  ticketFooter?: string | null;
  timezone?: string;
}

export function buildEntryWhatsAppMessage(
  params: EntryWhatsAppParams
): string {
  const tz = params.timezone ?? "America/Bogota";
  const lines: string[] = [
    `*${params.parkingName}*`,
    `TIQUETE DE INGRESO ${formatTicketNumber(params.ticketNumber)}`,
    "----------------------",
    `Vehículo: ${VEHICLE_LABELS[params.vehicleType]}`,
    `Placa: ${params.plate ?? "Sin placa"}`,
    `Ingreso: ${formatBogotaDateTime(params.entryAt, tz)}`,
  ];

  if (params.hasSubscription) {
    lines.push("Estado: Mensualidad vigente");
  }
  if (params.leftKeys) {
    lines.push("Llaves: Dejadas en custodia");
  }
  if (params.helmetsCount && params.helmetsCount > 0) {
    lines.push(`Cascos: ${params.helmetsCount}`);
  }
  if (params.notes?.trim()) {
    lines.push(`Nota: ${params.notes.trim()}`);
  }
  if (params.ticketFooter?.trim()) {
    lines.push("----------------------");
    lines.push(params.ticketFooter.trim());
  }

  return lines.join("\n");
}

export interface ExitWhatsAppParams {
  parkingName: string;
  ticketNumber: number;
  plate: string | null;
  vehicleType: TariffVehicleType;
  entryAt: Date | string;
  exitAt: Date | string;
  totalMinutes: number;
  subtotalCop: number;
  discountCop: number;
  finalAmountCop: number;
  method: AppPaymentMethod;
  ticketFooter?: string | null;
  timezone?: string;
}

export function buildExitWhatsAppMessage(params: ExitWhatsAppParams): string {
  const tz = params.timezone ?? "America/Bogota";
  const lines: string[] = [
    `*${params.parkingName}*`,
    `RECIBO DE PAGO ${formatTicketNumber(params.ticketNumber)}`,
    "----------------------",
    `Vehículo: ${VEHICLE_LABELS[params.vehicleType]}`,
    `Placa: ${params.plate ?? "Sin placa"}`,
    `Ingreso: ${formatBogotaDateTime(params.entryAt, tz)}`,
    `Salida: ${formatBogotaDateTime(params.exitAt, tz)}`,
    `Tiempo: ${formatDuration(params.totalMinutes)}`,
    "----------------------",
  ];

  if (params.discountCop > 0) {
    lines.push(`Subtotal: ${formatCop(params.subtotalCop)}`);
    lines.push(`Descuento: -${formatCop(params.discountCop)}`);
  }

  lines.push(`*Total pagado: ${formatCop(params.finalAmountCop)}*`);
  lines.push(
    `Medio de pago: ${
      params.finalAmountCop === 0
        ? "Sin cobro"
        : PAYMENT_METHOD_LABELS[params.method]
    }`
  );

  if (params.ticketFooter?.trim()) {
    lines.push("----------------------");
    lines.push(params.ticketFooter.trim());
  }

  return lines.join("\n");
}
