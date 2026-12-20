import { describe, expect, it } from "vitest";
import {
  createOperatorSchema,
  createTenantSchema,
  updateTenantSubscriptionSchema,
} from "@/domain/admin/schemas";

describe("esquemas Zod de administración", () => {
  it("valida creación de parqueadero SaaS con dueño", () => {
    const valid = createTenantSchema.safeParse({
      parkingName: "Parqueadero El Parque",
      city: "Bogotá",
      ownerName: "Laura Díaz",
      ownerIdentifier: "laura@elparque.co",
      ownerPassword: "Password123",
      trialDays: 14,
    });
    expect(valid.success).toBe(true);

    const invalid = createTenantSchema.safeParse({
      parkingName: "A",
      ownerName: "L",
      ownerIdentifier: "a",
      ownerPassword: "123",
    });
    expect(invalid.success).toBe(false);
  });

  it("valida actualización de suscripción SaaS", () => {
    expect(
      updateTenantSubscriptionSchema.safeParse({
        subscriptionStatus: "ACTIVE",
        extendDays: 30,
      }).success
    ).toBe(true);

    expect(
      updateTenantSubscriptionSchema.safeParse({
        subscriptionStatus: "SUSPENDED",
      }).success
    ).toBe(true);
  });

  it("valida creación de operador", () => {
    expect(
      createOperatorSchema.safeParse({
        name: "Pedro Operador",
        identifier: "3005556677",
        password: "Password123",
        role: "ATTENDANT",
      }).success
    ).toBe(true);

    expect(
      createOperatorSchema.safeParse({
        name: "Pedro",
        identifier: "3005556677",
        password: "123",
      }).success
    ).toBe(false);
  });
});
