import { describe, expect, it } from "vitest";
import {
  describeAuditLog,
  getBogotaRange,
  getTodayBogotaDateStr,
  shiftBogotaDateStr,
  summarizeRevenue,
} from "@/domain/reports/calculations";

describe("fechas America/Bogota", () => {
  it("convierte a YYYY-MM-DD local de Colombia", () => {
    // 2026-12-20 02:00 UTC son 2026-12-19 21:00 en Colombia
    const utcNight = new Date("2026-12-20T02:00:00.000Z");
    expect(getTodayBogotaDateStr(utcNight)).toBe("2026-12-19");
  });

  it("construye rangos exactos con offset -05:00", () => {
    const { start, end } = getBogotaRange("2026-12-19", "2026-12-19");
    expect(start.toISOString()).toBe("2026-12-19T05:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-20T04:59:59.999Z");
  });

  it("desplaza fechas correctamente", () => {
    expect(shiftBogotaDateStr("2026-12-19", -1)).toBe("2026-12-18");
    expect(shiftBogotaDateStr("2026-12-19", -6)).toBe("2026-12-13");
  });
});

describe("summarizeRevenue", () => {
  it("agrupa efectivo, digitales, gastos y neto en efectivo", () => {
    const summary = summarizeRevenue(
      [
        { amountCop: 4500, method: "CASH" },
        { amountCop: 2500, method: "CASH" },
        { amountCop: 10000, method: "NEQUI" },
        { amountCop: 8000, method: "DAVIPLATA" },
        { amountCop: 5000, method: "CARD" },
      ],
      [{ amountCop: 2000 }]
    );

    expect(summary.cashCop).toBe(7000);
    expect(summary.digitalCop).toBe(23000);
    expect(summary.totalCop).toBe(30000);
    expect(summary.totalExpensesCop).toBe(2000);
    expect(summary.netCashCop).toBe(5000);
    expect(summary.paymentsCount).toBe(5);
  });
});

describe("describeAuditLog", () => {
  it("marca eventos antifraude como críticos y cambios de config como info", () => {
    const voided = describeAuditLog("VOID_SESSION", {
      ticketNumber: 12,
      plate: "ABC12D",
      reason: "Placa mal digitada",
    });
    expect(voided.severity).toBe("critical");
    expect(voided.title).toContain("#0012");
    expect(voided.title).toContain("ABC12D");

    const discount = describeAuditLog("DISCOUNT_APPLIED", {
      plate: "XYZ123",
      discountCop: 2000,
      reason: "Convenio",
    });
    expect(discount.severity).toBe("critical");
    expect(discount.title).toContain("$2.000");

    const shiftDiff = describeAuditLog("SHIFT_CLOSED_WITH_DIFF", {
      differenceCop: -5000,
      operatorName: "Mateo",
    });
    expect(shiftDiff.severity).toBe("critical");
    expect(shiftDiff.title).toContain("Faltante");
    expect(shiftDiff.title).toContain("$5.000");

    const tariff = describeAuditLog("TARIFF_CHANGED", { vehicleType: "CAR" });
    expect(tariff.severity).toBe("info");
  });
});
