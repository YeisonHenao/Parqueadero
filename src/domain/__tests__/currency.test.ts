import { describe, expect, it } from "vitest";
import {
  formatCop,
  formatCopNumber,
  parseCopInput,
} from "@/domain/currency";

describe("formatCopNumber", () => {
  it("formatea enteros con punto separador de miles", () => {
    expect(formatCopNumber(0)).toBe("0");
    expect(formatCopNumber(50)).toBe("50");
    expect(formatCopNumber(1500)).toBe("1.500");
    expect(formatCopNumber(18000)).toBe("18.000");
    expect(formatCopNumber(1250000)).toBe("1.250.000");
  });

  it("retorna cadena vacía para null, undefined o valores no finitos", () => {
    expect(formatCopNumber(null)).toBe("");
    expect(formatCopNumber(undefined)).toBe("");
    expect(formatCopNumber(Number.NaN)).toBe("");
  });
});

describe("parseCopInput", () => {
  it("extrae solo dígitos y devuelve entero", () => {
    expect(parseCopInput("18.000")).toBe(18000);
    expect(parseCopInput("$ 4.500")).toBe(4500);
    expect(parseCopInput("00450")).toBe(450);
    expect(parseCopInput("1.250.000")).toBe(1250000);
  });

  it("retorna null cuando no hay dígitos", () => {
    expect(parseCopInput("")).toBeNull();
    expect(parseCopInput("abc")).toBeNull();
    expect(parseCopInput("$ . ")).toBeNull();
  });

  it("respeta el límite máximo cuando se especifica", () => {
    expect(parseCopInput("99.999.999", 10_000_000)).toBe(10_000_000);
    expect(parseCopInput("5.000", 10_000_000)).toBe(5000);
  });
});

describe("formatCop", () => {
  it("formatea montos positivos, cero y negativos con signo $", () => {
    expect(formatCop(0)).toBe("$0");
    expect(formatCop(4500)).toBe("$4.500");
    expect(formatCop(1250000)).toBe("$1.250.000");
    expect(formatCop(-1500)).toBe("-$1.500");
  });
});
