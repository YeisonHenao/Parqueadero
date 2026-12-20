import { z } from "zod";
import { normalizePlate } from "@/domain/plates";
import { vehicleTypeSchema } from "@/domain/tariffs/schemas";

export const paymentMethodSchema = z.enum([
  "CASH",
  "NEQUI",
  "DAVIPLATA",
  "TRANSFER",
  "CARD",
]);

export const createSessionSchema = z
  .object({
    plate: z.string().max(20).nullable().optional(),
    vehicleType: vehicleTypeSchema,
    leftKeys: z.boolean().optional().default(false),
    helmetsCount: z.number().int().min(0).max(10).optional().default(0),
    notes: z.string().trim().max(200, "Máximo 200 caracteres").nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const normalized = data.plate ? normalizePlate(data.plate) : "";
    if (data.vehicleType !== "BIKE") {
      if (normalized.length < 4 || normalized.length > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Ingresa una placa válida (entre 4 y 10 caracteres)",
          path: ["plate"],
        });
      }
    }
  });

export const checkoutSessionSchema = z
  .object({
    method: paymentMethodSchema,
    discountCop: z
      .number()
      .int("El descuento debe ser un entero en COP")
      .min(0, "El descuento no puede ser negativo")
      .max(10_000_000)
      .optional()
      .default(0),
    discountReason: z
      .string()
      .trim()
      .max(200, "Máximo 200 caracteres")
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.discountCop > 0) {
      const reason = data.discountReason?.trim() ?? "";
      if (reason.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Escribe el motivo del descuento (mínimo 3 caracteres)",
          path: ["discountReason"],
        });
      }
    }
  });

export const voidSessionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Escribe el motivo de la anulación (mínimo 3 caracteres)")
    .max(200, "Máximo 200 caracteres"),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type CheckoutSessionInput = z.infer<typeof checkoutSessionSchema>;
export type VoidSessionInput = z.infer<typeof voidSessionSchema>;
