import { describe, expect, it } from "vitest";
import {
  calculateParkingFee,
  formatDuration,
  roundUpToStep,
  type TariffRuleConfig,
} from "@/domain/tariffs/calculateFee";

function bogotaDate(isoLocal: string): Date {
  // Colombia (America/Bogota) usa UTC-5 todo el año (sin DST)
  return new Date(`${isoLocal}-05:00`);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

const baseRule: TariffRuleConfig = {
  vehicleType: "CAR",
  billingMode: "FRACTION",
  unitPriceCop: 2500,
  fractionMinutes: 30,
  firstHourPriceCop: 4500,
  graceMinutes: 5,
  dailyCapCop: 18000,
  nightFlatPriceCop: null,
  nightStartHour: null,
  nightEndHour: null,
  roundingStepCop: 100,
};

describe("roundUpToStep", () => {
  it("maneja monto 0, sin redondeo y múltiplos de $50 / $100", () => {
    expect(roundUpToStep(0, 100)).toBe(0);
    expect(roundUpToStep(1530, 0)).toBe(1530);
    expect(roundUpToStep(1530, 50)).toBe(1550);
    expect(roundUpToStep(1530, 100)).toBe(1600);
    expect(roundUpToStep(1500, 100)).toBe(1500);
  });
});

describe("formatDuration", () => {
  it("formatea duraciones de forma legible en español", () => {
    expect(formatDuration(0)).toBe("0 min");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(140)).toBe("2 h 20 min");
    expect(formatDuration(1440 + 180 + 15)).toBe("1 d 3 h 15 min");
  });
});

describe("calculateParkingFee", () => {
  it("cobra $0 cuando el vehículo tiene mensualidad vigente aunque lleve 10 horas", () => {
    const entry = bogotaDate("2026-12-19T08:00:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 600),
      rule: baseRule,
      hasActiveSubscription: true,
    });
    expect(result.finalAmountCop).toBe(0);
    expect(result.appliedSubscription).toBe(true);
    expect(result.totalMinutes).toBe(600);
  });

  it("cobra $0 en duración 0 y dentro del tiempo de gracia (<= 5 min)", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: entry,
        rule: baseRule,
      }).finalAmountCop
    ).toBe(0);

    const graceResult = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 5),
      rule: baseRule,
    });
    expect(graceResult.finalAmountCop).toBe(0);
    expect(graceResult.appliedGrace).toBe(true);
  });

  it("sí cobra cuando supera el tiempo de gracia (6 min)", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 6),
      rule: baseRule,
    });
    expect(result.appliedGrace).toBe(false);
    expect(result.finalAmountCop).toBe(4500);
  });

  it("no devuelve valores negativos si exitAt < entryAt", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    const exit = bogotaDate("2026-12-19T09:50:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: exit,
      rule: baseRule,
    });
    expect(result.totalMinutes).toBe(0);
    expect(result.finalAmountCop).toBe(0);
  });

  it("calcula modo MINUTE con redondeo a $50 y a $100", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    const rule50: TariffRuleConfig = {
      ...baseRule,
      billingMode: "MINUTE",
      unitPriceCop: 90,
      firstHourPriceCop: null,
      dailyCapCop: null,
      roundingStepCop: 50,
    };
    const res50 = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 17),
      rule: rule50,
    });
    expect(res50.subtotalCop).toBe(1530);
    expect(res50.finalAmountCop).toBe(1550);
    expect(res50.appliedRoundingDeltaCop).toBe(20);

    const res100 = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 17),
      rule: { ...rule50, roundingStepCop: 100 },
    });
    expect(res100.finalAmountCop).toBe(1600);
    expect(res100.appliedRoundingDeltaCop).toBe(70);
  });

  it("calcula modo MINUTE con tarifa especial de primera hora", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    const rule: TariffRuleConfig = {
      ...baseRule,
      billingMode: "MINUTE",
      unitPriceCop: 80,
      firstHourPriceCop: 4000,
      dailyCapCop: null,
      roundingStepCop: 100,
    };
    const underHour = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 40),
      rule,
    });
    expect(underHour.finalAmountCop).toBe(4000);

    const overHour = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 75),
      rule,
    });
    // 4000 + 15 * 80 = 5200
    expect(overHour.subtotalCop).toBe(5200);
    expect(overHour.finalAmountCop).toBe(5200);
  });

  it("calcula modo FRACTION sin primera hora y con primera hora", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    const noFirstHour: TariffRuleConfig = {
      ...baseRule,
      firstHourPriceCop: null,
      unitPriceCop: 1500,
      fractionMinutes: 30,
      dailyCapCop: null,
    };
    // 45 min -> 2 fracciones de 30 min = 3000
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 45),
        rule: noFirstHour,
      }).finalAmountCop
    ).toBe(3000);

    // Con primera hora ($4500) + fracción 30 min ($2500)
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 45),
        rule: baseRule,
      }).finalAmountCop
    ).toBe(4500);
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 60),
        rule: baseRule,
      }).finalAmountCop
    ).toBe(4500);
    // 61 min -> 1ra hora (4500) + 1 fracción (2500) = 7000
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 61),
        rule: baseRule,
      }).finalAmountCop
    ).toBe(7000);
    // 2h 20m (140 min) -> 1ra hora (4500) + ceil(80/30)=3 fracciones (7500) = 12000
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 140),
        rule: baseRule,
      }).finalAmountCop
    ).toBe(12000);
  });

  it("calcula modo HOUR redondeando hacia arriba", () => {
    const entry = bogotaDate("2026-12-19T10:00:00");
    const rule: TariffRuleConfig = {
      ...baseRule,
      billingMode: "HOUR",
      unitPriceCop: 7000,
      firstHourPriceCop: null,
      dailyCapCop: 30000,
    };
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 60),
        rule,
      }).finalAmountCop
    ).toBe(7000);
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 61),
        rule,
      }).finalAmountCop
    ).toBe(14000);
  });

  it("calcula modo FLAT en estadía corta y de varios días", () => {
    const entry = bogotaDate("2026-12-19T09:00:00");
    const rule: TariffRuleConfig = {
      ...baseRule,
      vehicleType: "BIKE",
      billingMode: "FLAT",
      unitPriceCop: 2000,
      firstHourPriceCop: null,
      dailyCapCop: null,
    };
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 30),
        rule,
      }).finalAmountCop
    ).toBe(2000);
    expect(
      calculateParkingFee({
        entryAt: entry,
        exitAt: addMinutes(entry, 1440 + 60),
        rule,
      }).finalAmountCop
    ).toBe(4000);
  });

  it("aplica tope diario en estadía menor a 24h", () => {
    const entry = bogotaDate("2026-12-19T08:00:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 480), // 8 horas
      rule: baseRule,
    });
    expect(result.appliedDailyCap).toBe(true);
    expect(result.finalAmountCop).toBe(18000);
  });

  it("calcula estadías multi-día con tope diario correctamente", () => {
    const entry = bogotaDate("2026-12-19T08:00:00");
    // 1 día + 3 horas: 18000 + (4500 + 4*2500 = 14500) = 32500
    const oneDayPlus3h = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 1440 + 180),
      rule: baseRule,
    });
    expect(oneDayPlus3h.appliedDailyCap).toBe(true);
    expect(oneDayPlus3h.finalAmountCop).toBe(32500);

    // 2 días + 10 horas: 2 * 18000 + 18000 = 54000
    const twoDaysPlus10h = calculateParkingFee({
      entryAt: entry,
      exitAt: addMinutes(entry, 2 * 1440 + 600),
      rule: baseRule,
    });
    expect(twoDaysPlus10h.appliedDailyCap).toBe(true);
    expect(twoDaysPlus10h.finalAmountCop).toBe(54000);
  });

  it("aplica tarifa nocturna cruzando medianoche cuando es más favorable", () => {
    const rule: TariffRuleConfig = {
      ...baseRule,
      nightFlatPriceCop: 8000,
      nightStartHour: 20,
      nightEndHour: 6,
    };
    const entry = bogotaDate("2026-12-19T20:00:00");
    const exit = bogotaDate("2026-12-20T05:30:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: exit,
      rule,
      timezone: "America/Bogota",
    });
    expect(result.appliedNightRate).toBe(true);
    expect(result.finalAmountCop).toBe(8000);
  });

  it("NO aplica tope nocturno si la estadía corta cuesta menos que el valor nocturno", () => {
    const rule: TariffRuleConfig = {
      ...baseRule,
      nightFlatPriceCop: 8000,
      nightStartHour: 20,
      nightEndHour: 6,
    };
    const entry = bogotaDate("2026-12-19T20:00:00");
    const exit = bogotaDate("2026-12-19T20:25:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: exit,
      rule,
      timezone: "America/Bogota",
    });
    expect(result.appliedNightRate).toBe(false);
    expect(result.finalAmountCop).toBe(4500);
  });

  it("NO aplica tarifa nocturna si inicia de día y termina de noche", () => {
    const rule: TariffRuleConfig = {
      ...baseRule,
      nightFlatPriceCop: 8000,
      nightStartHour: 20,
      nightEndHour: 6,
    };
    const entry = bogotaDate("2026-12-19T17:00:00");
    const exit = bogotaDate("2026-12-19T22:00:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: exit,
      rule,
      timezone: "America/Bogota",
    });
    expect(result.appliedNightRate).toBe(false);
    expect(result.finalAmountCop).toBe(18000);
  });

  it("sí aplica tarifa nocturna al salir exactamente al final de la ventana (06:00)", () => {
    const rule: TariffRuleConfig = {
      ...baseRule,
      nightFlatPriceCop: 8000,
      nightStartHour: 20,
      nightEndHour: 6,
    };
    const entry = bogotaDate("2026-12-19T20:00:00");
    const exit = bogotaDate("2026-12-20T06:00:00");
    const result = calculateParkingFee({
      entryAt: entry,
      exitAt: exit,
      rule,
      timezone: "America/Bogota",
    });
    expect(result.appliedNightRate).toBe(true);
    expect(result.finalAmountCop).toBe(8000);
  });
});
