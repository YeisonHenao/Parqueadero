import { describe, expect, it } from "vitest";
import {
  buildEntryWhatsAppMessage,
  buildExitWhatsAppMessage,
  buildWhatsAppUrl,
  formatTicketNumber,
  normalizeColombiaPhone,
} from "@/domain/tickets";

describe("formatTicketNumber", () => {
  it("formatea el consecutivo con 4 dígitos y prefijo #", () => {
    expect(formatTicketNumber(1)).toBe("#0001");
    expect(formatTicketNumber(42)).toBe("#0042");
    expect(formatTicketNumber(1234)).toBe("#1234");
    expect(formatTicketNumber(10500)).toBe("#10500");
  });
});

describe("normalizeColombiaPhone", () => {
  it("normaliza celulares colombianos con prefijo 57", () => {
    expect(normalizeColombiaPhone("3001234567")).toBe("573001234567");
    expect(normalizeColombiaPhone("300 123-4567")).toBe("573001234567");
    expect(normalizeColombiaPhone("+57 3109876543")).toBe("573109876543");
  });

  it("retorna null para teléfonos inválidos o vacíos", () => {
    expect(normalizeColombiaPhone(null)).toBeNull();
    expect(normalizeColombiaPhone("")).toBeNull();
    expect(normalizeColombiaPhone("12345")).toBeNull();
    expect(normalizeColombiaPhone("6042345678")).toBeNull();
  });
});

describe("buildWhatsAppUrl", () => {
  it("arma enlace wa.me con o sin número de teléfono", () => {
    const withPhone = buildWhatsAppUrl("Hola mundo", "3001234567");
    expect(withPhone).toBe("https://wa.me/573001234567?text=Hola%20mundo");

    const withoutPhone = buildWhatsAppUrl("Hola mundo");
    expect(withoutPhone).toBe("https://wa.me/?text=Hola%20mundo");
  });
});

describe("mensajes WhatsApp", () => {
  it("incluye datos clave en el tiquete de ingreso", () => {
    const msg = buildEntryWhatsAppMessage({
      parkingName: "Parqueadero La 14",
      ticketNumber: 12,
      plate: "ABC12D",
      vehicleType: "MOTO",
      entryAt: "2026-12-19T15:00:00Z",
      leftKeys: true,
      helmetsCount: 2,
      notes: "Rayón tanque",
      hasSubscription: true,
      ticketFooter: "Conserve este mensaje.",
    });

    expect(msg).toContain("Parqueadero La 14");
    expect(msg).toContain("#0012");
    expect(msg).toContain("ABC12D");
    expect(msg).toContain("Mensualidad vigente");
    expect(msg).toContain("Llaves: Dejadas en custodia");
    expect(msg).toContain("Cascos: 2");
    expect(msg).toContain("Rayón tanque");
    expect(msg).toContain("Conserve este mensaje.");
  });

  it("incluye desglose de descuento y total pagado en el recibo de salida", () => {
    const msg = buildExitWhatsAppMessage({
      parkingName: "Parqueadero La 14",
      ticketNumber: 12,
      plate: "ABC123",
      vehicleType: "CAR",
      entryAt: "2026-12-19T15:00:00Z",
      exitAt: "2026-12-19T17:20:00Z",
      totalMinutes: 140,
      subtotalCop: 12000,
      discountCop: 2000,
      finalAmountCop: 10000,
      method: "NEQUI",
    });

    expect(msg).toContain("RECIBO DE PAGO #0012");
    expect(msg).toContain("2 h 20 min");
    expect(msg).toContain("Subtotal: $12.000");
    expect(msg).toContain("Descuento: -$2.000");
    expect(msg).toContain("Total pagado: $10.000");
    expect(msg).toContain("Nequi");
  });
});
