import { describe, expect, it } from "vitest";
import {
  tariffRuleInputSchema,
  updateTariffsPayloadSchema,
} from "@/domain/tariffs/schemas";

const validRule = {
  vehicleType: "MOTO" as const,
  billingMode: "FRACTION" as const,
  unitPriceCop: 1500,
  fractionMinutes: 30,
  firstHourPriceCop: 2500,
  graceMinutes: 5,
  dailyCapCop: 10000,
  nightFlatPriceCop: 6000,
  nightStartHour: 20,
  nightEndHour: 6,
  roundingStepCop: 100,
  isActive: true,
};

describe("tariffRuleInputSchema", () => {
  it("acepta una regla válida incluyendo tarifa nocturna", () => {
    const parsed = tariffRuleInputSchema.safeParse(validRule);
    expect(parsed.success).toBe(true);
  });

  it("rechaza tarifa nocturna sin horas definidas", () => {
    const parsed = tariffRuleInputSchema.safeParse({
      ...validRule,
      nightStartHour: null,
      nightEndHour: null,
    });
    expect(parsed.success).toBe(false);
  });

  it("rechaza tarifa nocturna cuando hora de inicio y fin son iguales", () => {
    const parsed = tariffRuleInputSchema.safeParse({
      ...validRule,
      nightStartHour: 20,
      nightEndHour: 20,
    });
    expect(parsed.success).toBe(false);
  });

  it("rechaza redondeo distinto de 0, 50 o 100 y montos negativos", () => {
    expect(
      tariffRuleInputSchema.safeParse({ ...validRule, roundingStepCop: 25 })
        .success
    ).toBe(false);
    expect(
      tariffRuleInputSchema.safeParse({ ...validRule, unitPriceCop: -100 })
        .success
    ).toBe(false);
  });
});

describe("updateTariffsPayloadSchema", () => {
  it("acepta payload con tarifas y datos del parqueadero", () => {
    const parsed = updateTariffsPayloadSchema.safeParse({
      tariffs: [validRule],
      parking: {
        name: "Parqueadero La 14",
        address: "Cra. 14 # 45-20",
        city: "Medellín",
        phone: "3001234567",
        capacityCars: 15,
        capacityMotos: 25,
        capacityBikes: 10,
        ticketFooter: "Gracias por su visita",
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("rechaza payload sin tarifas", () => {
    expect(updateTariffsPayloadSchema.safeParse({ tariffs: [] }).success).toBe(
      false
    );
  });
});
