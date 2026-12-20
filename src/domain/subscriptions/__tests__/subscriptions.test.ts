import { describe, expect, it } from "vitest";
import {
  buildSubscriptionReminderMessage,
  computeNextPeriodDates,
  getSubscriptionVisualStatus,
} from "@/domain/subscriptions/helpers";
import {
  createSubscriptionSchema,
  renewSubscriptionSchema,
} from "@/domain/subscriptions/schemas";

describe("getSubscriptionVisualStatus", () => {
  const now = new Date("2026-12-19T12:00:00Z");

  it("clasifica correctamente al día, por vencer, vencida y cancelada", () => {
    expect(
      getSubscriptionVisualStatus(
        { status: "ACTIVE", endDate: "2026-12-30T12:00:00Z" },
        now
      ).code
    ).toBe("ACTIVE");

    const soon = getSubscriptionVisualStatus(
      { status: "ACTIVE", endDate: "2026-12-21T12:00:00Z" },
      now
    );
    expect(soon.code).toBe("EXPIRING_SOON");
    expect(soon.daysRemaining).toBe(2);

    expect(
      getSubscriptionVisualStatus(
        { status: "ACTIVE", endDate: "2026-12-18T12:00:00Z" },
        now
      ).code
    ).toBe("EXPIRED");

    expect(
      getSubscriptionVisualStatus(
        { status: "CANCELLED", endDate: "2026-12-30T12:00:00Z" },
        now
      ).code
    ).toBe("CANCELLED");
  });
});

describe("computeNextPeriodDates", () => {
  it("suma 15 días para plan quincenal", () => {
    const base = new Date("2026-12-10T17:00:00Z");
    const { endDate } = computeNextPeriodDates("BIWEEKLY", base);
    expect(endDate.toISOString()).toBe("2026-12-25T17:00:00.000Z");
  });

  it("maneja cambio de mes incluyendo 31 de enero -> 28 de febrero", () => {
    const jan31 = new Date("2026-01-31T17:00:00Z");
    const { endDate } = computeNextPeriodDates("MONTHLY", jan31);
    expect(endDate.toISOString()).toBe("2026-02-28T17:00:00.000Z");
  });

  it("suma un mes normal", () => {
    const dec19 = new Date("2026-12-19T17:00:00Z");
    const { endDate } = computeNextPeriodDates("MONTHLY", dec19);
    expect(endDate.toISOString()).toBe("2027-01-19T17:00:00.000Z");
  });
});

describe("buildSubscriptionReminderMessage", () => {
  it("arma mensaje claro para por vencer y vencida", () => {
    const msg = buildSubscriptionReminderMessage({
      parkingName: "Parqueadero La 14",
      customerName: "Juan Pérez",
      plate: "ABC12D",
      vehicleType: "MOTO",
      endDate: "2026-12-21T17:00:00Z",
      priceCop: 70000,
      statusCode: "EXPIRING_SOON",
      daysRemaining: 2,
    });
    expect(msg).toContain("Juan Pérez");
    expect(msg).toContain("ABC12D");
    expect(msg).toContain("2 días");
    expect(msg).toContain("$70.000");
  });
});

describe("esquemas Zod de mensualidades", () => {
  it("valida creación y renovación", () => {
    expect(
      createSubscriptionSchema.safeParse({
        plate: "ABC123",
        vehicleType: "CAR",
        customerName: "Ana López",
        planType: "MONTHLY",
        priceCop: 150000,
      }).success
    ).toBe(true);

    expect(
      createSubscriptionSchema.safeParse({
        plate: "",
        vehicleType: "CAR",
        customerName: "Ana López",
        planType: "MONTHLY",
        priceCop: 150000,
      }).success
    ).toBe(false);

    expect(
      renewSubscriptionSchema.safeParse({
        planType: "BIWEEKLY",
        priceCop: 40000,
        method: "NEQUI",
      }).success
    ).toBe(true);
  });
});
