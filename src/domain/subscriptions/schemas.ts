import { z } from "zod";
import { normalizePlate } from "@/domain/plates";
import { vehicleTypeSchema } from "@/domain/tariffs/schemas";
import { paymentMethodSchema } from "@/domain/sessions/schemas";

export const monthlyPlanTypeSchema = z.enum(["MONTHLY", "BIWEEKLY"]);

export const createSubscriptionSchema = z
  .object({
    plate: z.string().max(20).optional().default(""),
    vehicleType: vehicleTypeSchema,
    customerName: z
      .string()
      .trim()
      .min(2, "Ingresa el nombre del cliente (mínimo 2 caracteres)")
      .max(100, "Máximo 100 caracteres"),
    customerPhone: z
      .string()
      .trim()
      .max(30, "Máximo 30 caracteres")
      .nullable()
      .optional(),
    planType: monthlyPlanTypeSchema,
    priceCop: z
      .number()
      .int("El valor debe ser un entero en COP")
      .min(0, "El valor no puede ser negativo")
      .max(10_000_000, "El valor excede el máximo permitido"),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
      .optional(),
    recordPayment: z.boolean().optional().default(true),
    paymentMethod: paymentMethodSchema.optional().default("CASH"),
    notes: z.string().trim().max(200, "Máximo 200 caracteres").nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const normalized = normalizePlate(data.plate ?? "");
    if (data.vehicleType !== "BIKE" && (normalized.length < 4 || normalized.length > 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Ingresa una placa válida (entre 4 y 10 caracteres)",
        path: ["plate"],
      });
    }
  });

export const renewSubscriptionSchema = z.object({
  planType: monthlyPlanTypeSchema,
  priceCop: z
    .number()
    .int("El valor debe ser un entero en COP")
    .min(0, "El valor no puede ser negativo")
    .max(10_000_000, "El valor excede el máximo permitido"),
  method: paymentMethodSchema,
});

export const updateSubscriptionSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Mínimo 2 caracteres")
    .max(100, "Máximo 100 caracteres")
    .optional(),
  customerPhone: z
    .string()
    .trim()
    .max(30, "Máximo 30 caracteres")
    .nullable()
    .optional(),
  priceCop: z
    .number()
    .int()
    .min(0)
    .max(10_000_000)
    .optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
  notes: z.string().trim().max(200).nullable().optional(),
});

export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type RenewSubscriptionInput = z.infer<typeof renewSubscriptionSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
