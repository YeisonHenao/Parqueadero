export type DetectedVehicleType = "CAR" | "MOTO" | null;

const CAR_PLATE_REGEX = /^[A-Z]{3}[0-9]{3}$/;
const MOTO_PLATE_REGEX = /^[A-Z]{3}[0-9]{2}[A-Z]$/;
const MOTO_LEGACY_PLATE_REGEX = /^[A-Z]{3}[0-9]{2}$/;

/**
 * Normaliza una placa colombiana: mayúsculas y sin espacios, guiones ni símbolos.
 */
export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Detecta automáticamente si una placa colombiana corresponde a Carro o Moto.
 * - Carro: AAA111
 * - Moto:  AAA11A (actual) o AAA11 (antigua)
 */
export function detectVehicleTypeFromPlate(raw: string): DetectedVehicleType {
  const plate = normalizePlate(raw);
  if (CAR_PLATE_REGEX.test(plate)) return "CAR";
  if (MOTO_PLATE_REGEX.test(plate) || MOTO_LEGACY_PLATE_REGEX.test(plate)) {
    return "MOTO";
  }
  return null;
}

export { formatCop } from "@/domain/currency";
