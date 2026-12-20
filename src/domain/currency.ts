/**
 * Utilidades puras para formatear y parsear montos enteros en pesos colombianos (COP).
 * Usa punto (.) como separador de miles de forma explícita y consistente.
 */

export function formatCopNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  const absStr = Math.abs(rounded).toString();
  const formatted = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${formatted}`;
}

export function parseCopInput(raw: string, max?: number): number | null {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits === "") return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed)) return null;
  if (max !== undefined) {
    return Math.min(parsed, max);
  }
  return parsed;
}

export function formatCop(amount: number): string {
  if (!Number.isFinite(amount)) return "$0";
  const rounded = Math.round(amount);
  const formatted = formatCopNumber(Math.abs(rounded));
  return rounded < 0 ? `-$${formatted}` : `$${formatted}`;
}
