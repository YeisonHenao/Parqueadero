import { describe, expect, it } from "vitest";
import {
  calculateCashDifference,
  calculateShiftSummary,
} from "@/domain/shifts/calculations";
import {
  closeShiftSchema,
  createExpenseSchema,
  openShiftSchema,
} from "@/domain/shifts/schemas";

describe("calculateShiftSummary", () => {
  it("calcula efectivo esperado, digitales, gastos y totales por medio", () => {
    const summary = calculateShiftSummary({
      openingCashCop: 50000,
      payments: [
        { amountCop: 4500, method: "CASH" },
        { amountCop: 2500, method: "CASH" },
        { amountCop: 12000, method: "NEQUI" },
        { amountCop: 8000, method: "DAVIPLATA" },
        { amountCop: 15000, method: "TRANSFER" },
        { amountCop: 10000, method: "CARD" },
      ],
      expenses: [{ amountCop: 3000 }, { amountCop: 2000 }],
    });

    expect(summary.cashPaymentsCop).toBe(7000);
    expect(summary.digitalPaymentsCop).toBe(45000);
    expect(summary.totalCollectedCop).toBe(52000);
    expect(summary.totalExpensesCop).toBe(5000);
    expect(summary.paymentsCount).toBe(6);
    // 50000 + 7000 - 5000 = 52000
    expect(summary.expectedCashCop).toBe(52000);
    expect(summary.byMethod.NEQUI).toBe(12000);
    expect(summary.byMethod.CARD).toBe(10000);
  });

  it("maneja turno sin pagos ni gastos", () => {
    const summary = calculateShiftSummary({
      openingCashCop: 20000,
      payments: [],
      expenses: [],
    });
    expect(summary.expectedCashCop).toBe(20000);
    expect(summary.totalCollectedCop).toBe(0);
    expect(summary.paymentsCount).toBe(0);
  });
});

describe("calculateCashDifference", () => {
  it("identifica caja cuadrada, faltante y sobrante", () => {
    expect(calculateCashDifference(52000, 52000)).toBe(0);
    expect(calculateCashDifference(48000, 52000)).toBe(-4000);
    expect(calculateCashDifference(55000, 52000)).toBe(3000);
  });
});

describe("esquemas Zod de turnos", () => {
  it("valida apertura, gasto y cierre", () => {
    expect(openShiftSchema.safeParse({ openingCashCop: 50000 }).success).toBe(true);
    expect(openShiftSchema.safeParse({ openingCashCop: -100 }).success).toBe(false);

    expect(
      createExpenseSchema.safeParse({ amountCop: 5000, description: "Rollos térmicos" })
        .success
    ).toBe(true);
    expect(
      createExpenseSchema.safeParse({ amountCop: 0, description: "Nada" }).success
    ).toBe(false);
    expect(
      createExpenseSchema.safeParse({ amountCop: 2000, description: "ab" }).success
    ).toBe(false);

    expect(closeShiftSchema.safeParse({ countedCashCop: 0 }).success).toBe(true);
    expect(closeShiftSchema.safeParse({ countedCashCop: -50 }).success).toBe(false);
  });
});
