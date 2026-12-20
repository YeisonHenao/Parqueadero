import { describe, expect, it } from "vitest";
import {
  checkoutSessionSchema,
  createSessionSchema,
  voidSessionSchema,
} from "@/domain/sessions/schemas";

describe("createSessionSchema", () => {
  it("acepta carro con placa válida y bicicleta sin placa", () => {
    expect(
      createSessionSchema.safeParse({
        plate: "abc-123",
        vehicleType: "CAR",
        leftKeys: true,
        helmetsCount: 0,
      }).success
    ).toBe(true);

    expect(
      createSessionSchema.safeParse({
        plate: "",
        vehicleType: "BIKE",
        notes: "Bici roja",
      }).success
    ).toBe(true);
  });

  it("rechaza carro o moto sin placa válida", () => {
    expect(
      createSessionSchema.safeParse({
        plate: "",
        vehicleType: "CAR",
      }).success
    ).toBe(false);

    expect(
      createSessionSchema.safeParse({
        plate: "AB",
        vehicleType: "MOTO",
      }).success
    ).toBe(false);
  });
});

describe("checkoutSessionSchema", () => {
  it("acepta cobro sin descuento", () => {
    expect(
      checkoutSessionSchema.safeParse({
        method: "CASH",
        discountCop: 0,
      }).success
    ).toBe(true);
  });

  it("rechaza descuento mayor a cero sin motivo", () => {
    expect(
      checkoutSessionSchema.safeParse({
        method: "NEQUI",
        discountCop: 1000,
        discountReason: "",
      }).success
    ).toBe(false);
  });

  it("acepta descuento con motivo válido", () => {
    expect(
      checkoutSessionSchema.safeParse({
        method: "CASH",
        discountCop: 1500,
        discountReason: "Convenio tienda vecina",
      }).success
    ).toBe(true);
  });
});

describe("voidSessionSchema", () => {
  it("exige motivo de al menos 3 caracteres", () => {
    expect(voidSessionSchema.safeParse({ reason: "no" }).success).toBe(false);
    expect(
      voidSessionSchema.safeParse({ reason: "Placa mal digitada" }).success
    ).toBe(true);
  });
});
