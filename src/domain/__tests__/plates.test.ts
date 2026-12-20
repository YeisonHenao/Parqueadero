import { describe, expect, it } from "vitest";
import {
  detectVehicleTypeFromPlate,
  formatCop,
  normalizePlate,
} from "@/domain/plates";

describe("normalizePlate", () => {
  it("convierte a mayúsculas y elimina espacios, guiones y símbolos", () => {
    expect(normalizePlate("abc-123")).toBe("ABC123");
    expect(normalizePlate(" xyz 98d ")).toBe("XYZ98D");
    expect(normalizePlate("k.l_m-45")).toBe("KLM45");
    expect(normalizePlate("")).toBe("");
  });
});

describe("detectVehicleTypeFromPlate", () => {
  it("detecta placas de carro en formato AAA111", () => {
    expect(detectVehicleTypeFromPlate("ABC123")).toBe("CAR");
    expect(detectVehicleTypeFromPlate("abc-123")).toBe("CAR");
    expect(detectVehicleTypeFromPlate("XYZ 987")).toBe("CAR");
  });

  it("detecta placas de moto en formato actual AAA11A y antiguo AAA11", () => {
    expect(detectVehicleTypeFromPlate("ABC12D")).toBe("MOTO");
    expect(detectVehicleTypeFromPlate("abc 12d")).toBe("MOTO");
    expect(detectVehicleTypeFromPlate("KLM45")).toBe("MOTO");
    expect(detectVehicleTypeFromPlate("klm-45")).toBe("MOTO");
  });

  it("retorna null para placas incompletas o con formato inválido", () => {
    expect(detectVehicleTypeFromPlate("")).toBeNull();
    expect(detectVehicleTypeFromPlate("AB123")).toBeNull();
    expect(detectVehicleTypeFromPlate("ABC1234")).toBeNull();
    expect(detectVehicleTypeFromPlate("123ABC")).toBeNull();
    expect(detectVehicleTypeFromPlate("ABC1")).toBeNull();
    expect(detectVehicleTypeFromPlate("BICI-04")).toBeNull();
  });
});

describe("formatCop", () => {
  it("formatea montos en pesos colombianos sin decimales", () => {
    expect(formatCop(0)).toBe("$0");
    expect(formatCop(2500)).toBe("$2.500");
    expect(formatCop(18000)).toBe("$18.000");
    expect(formatCop(4500.4)).toBe("$4.500");
  });
});
