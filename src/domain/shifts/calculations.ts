import type { AppPaymentMethod } from "@/domain/tickets";

export interface ShiftPaymentRecord {
  amountCop: number;
  method: AppPaymentMethod;
}

export interface ShiftExpenseRecord {
  amountCop: number;
}

export interface ShiftSummary {
  openingCashCop: number;
  cashPaymentsCop: number;
  digitalPaymentsCop: number;
  byMethod: Record<AppPaymentMethod, number>;
  totalCollectedCop: number;
  totalExpensesCop: number;
  paymentsCount: number;
  expectedCashCop: number;
}

export function calculateShiftSummary(input: {
  openingCashCop: number;
  payments: ShiftPaymentRecord[];
  expenses: ShiftExpenseRecord[];
}): ShiftSummary {
  const byMethod: Record<AppPaymentMethod, number> = {
    CASH: 0,
    NEQUI: 0,
    DAVIPLATA: 0,
    TRANSFER: 0,
    CARD: 0,
  };

  for (const p of input.payments) {
    byMethod[p.method] += p.amountCop;
  }

  const cashPaymentsCop = byMethod.CASH;
  const digitalPaymentsCop =
    byMethod.NEQUI + byMethod.DAVIPLATA + byMethod.TRANSFER + byMethod.CARD;
  const totalCollectedCop = cashPaymentsCop + digitalPaymentsCop;
  const totalExpensesCop = input.expenses.reduce(
    (sum, item) => sum + item.amountCop,
    0
  );
  const expectedCashCop =
    input.openingCashCop + cashPaymentsCop - totalExpensesCop;

  return {
    openingCashCop: input.openingCashCop,
    cashPaymentsCop,
    digitalPaymentsCop,
    byMethod,
    totalCollectedCop,
    totalExpensesCop,
    paymentsCount: input.payments.length,
    expectedCashCop,
  };
}

/**
 * Diferencia entre efectivo contado y esperado:
 * - 0: cuadrado
 * - negativo: faltante
 * - positivo: sobrante
 */
export function calculateCashDifference(
  countedCashCop: number,
  expectedCashCop: number
): number {
  return countedCashCop - expectedCashCop;
}
