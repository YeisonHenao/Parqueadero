import { z } from "zod";

export const openShiftSchema = z.object({
  openingCashCop: z
    .number()
    .int("La base debe ser un entero en COP")
    .min(0, "La base no puede ser negativa")
    .max(50_000_000, "El valor excede el máximo permitido"),
  notes: z.string().trim().max(200, "Máximo 200 caracteres").nullable().optional(),
});

export const createExpenseSchema = z.object({
  amountCop: z
    .number()
    .int("El gasto debe ser un entero en COP")
    .min(1, "El monto del gasto debe ser mayor a $0")
    .max(50_000_000, "El valor excede el máximo permitido"),
  description: z
    .string()
    .trim()
    .min(3, "Describe brevemente el gasto (mínimo 3 caracteres)")
    .max(150, "Máximo 150 caracteres"),
});

export const closeShiftSchema = z.object({
  countedCashCop: z
    .number()
    .int("El efectivo contado debe ser un entero en COP")
    .min(0, "El valor no puede ser negativo")
    .max(100_000_000, "El valor excede el máximo permitido"),
  notes: z.string().trim().max(200, "Máximo 200 caracteres").nullable().optional(),
});

export type OpenShiftInput = z.infer<typeof openShiftSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CloseShiftInput = z.infer<typeof closeShiftSchema>;
