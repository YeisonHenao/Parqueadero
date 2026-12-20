import { formatCop } from "@/domain/currency";
import { formatTicketNumber, type AppPaymentMethod } from "@/domain/tickets";

export interface RevenueSummary {
  totalCop: number;
  cashCop: number;
  digitalCop: number;
  byMethod: Record<AppPaymentMethod, number>;
  totalExpensesCop: number;
  netCashCop: number;
  paymentsCount: number;
}

const DATE_FMT_BOGOTA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Devuelve la fecha actual en Colombia en formato YYYY-MM-DD.
 */
export function getTodayBogotaDateStr(now: Date = new Date()): string {
  return DATE_FMT_BOGOTA.format(now);
}

/**
 * Construye un rango UTC exacto correspondiente a fechas locales en America/Bogota (UTC-5).
 */
export function getBogotaRange(
  fromDateStr: string,
  toDateStr: string
): { start: Date; end: Date } {
  const start = new Date(`${fromDateStr}T00:00:00.000-05:00`);
  const end = new Date(`${toDateStr}T23:59:59.999-05:00`);
  return { start, end };
}

export function isValidDateStr(value: string | null | undefined): value is string {
  if (!value) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function shiftBogotaDateStr(dateStr: string, deltaDays: number): string {
  const date = new Date(`${dateStr}T12:00:00.000-05:00`);
  date.setTime(date.getTime() + deltaDays * 86_400_000);
  return DATE_FMT_BOGOTA.format(date);
}

export function summarizeRevenue(
  payments: Array<{ amountCop: number; method: AppPaymentMethod }>,
  expenses: Array<{ amountCop: number }>
): RevenueSummary {
  const byMethod: Record<AppPaymentMethod, number> = {
    CASH: 0,
    NEQUI: 0,
    DAVIPLATA: 0,
    TRANSFER: 0,
    CARD: 0,
  };

  for (const payment of payments) {
    byMethod[payment.method] += payment.amountCop;
  }

  const cashCop = byMethod.CASH;
  const digitalCop =
    byMethod.NEQUI + byMethod.DAVIPLATA + byMethod.TRANSFER + byMethod.CARD;
  const totalCop = cashCop + digitalCop;
  const totalExpensesCop = expenses.reduce(
    (sum, item) => sum + item.amountCop,
    0
  );

  return {
    totalCop,
    cashCop,
    digitalCop,
    byMethod,
    totalExpensesCop,
    netCashCop: cashCop - totalExpensesCop,
    paymentsCount: payments.length,
  };
}

export interface DescribedAuditLog {
  title: string;
  detail: string;
  severity: "critical" | "info";
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function describeAuditLog(
  action: string,
  metadata: unknown
): DescribedAuditLog {
  const meta = asRecord(metadata);

  switch (action) {
    case "VOID_SESSION": {
      const ticket =
        typeof meta.ticketNumber === "number"
          ? formatTicketNumber(meta.ticketNumber)
          : "";
      const plate = typeof meta.plate === "string" ? meta.plate : "Sin placa";
      const reason =
        typeof meta.reason === "string" ? meta.reason : "Sin motivo";
      return {
        title: `Ingreso anulado ${ticket} (${plate})`.trim(),
        detail: `Motivo: ${reason}`,
        severity: "critical",
      };
    }
    case "DISCOUNT_APPLIED": {
      const plate = typeof meta.plate === "string" ? meta.plate : "Sin placa";
      const discount =
        typeof meta.discountCop === "number" ? formatCop(meta.discountCop) : "$0";
      const reason =
        typeof meta.reason === "string" ? meta.reason : "Sin motivo";
      return {
        title: `Descuento de ${discount} en ${plate}`,
        detail: `Motivo: ${reason}`,
        severity: "critical",
      };
    }
    case "SHIFT_CLOSED_WITH_DIFF": {
      const diff =
        typeof meta.differenceCop === "number" ? meta.differenceCop : 0;
      const op =
        typeof meta.operatorName === "string" ? meta.operatorName : "Operador";
      const kind = diff < 0 ? "Faltante" : "Sobrante";
      return {
        title: `${kind} de ${formatCop(Math.abs(diff))} al cerrar turno`,
        detail: `Operador: ${op}`,
        severity: "critical",
      };
    }
    case "TARIFF_CHANGED": {
      const vType =
        typeof meta.vehicleType === "string" ? meta.vehicleType : "vehículo";
      return {
        title: `Tarifa actualizada (${vType})`,
        detail: "Se modificaron las reglas de cobro",
        severity: "info",
      };
    }
    case "SUBSCRIPTION_EDITED": {
      const plate = typeof meta.plate === "string" ? meta.plate : "Sin placa";
      return {
        title: `Mensualidad editada (${plate})`,
        detail: "Se actualizaron los datos o estado de la suscripción",
        severity: "info",
      };
    }
    case "TENANT_STATUS_CHANGED": {
      return {
        title: "Estado de suscripción SaaS actualizado",
        detail: "Cambio administrativo de licencia del parqueadero",
        severity: "info",
      };
    }
    default:
      return {
        title: action,
        detail: "Evento registrado en auditoría",
        severity: "info",
      };
  }
}
