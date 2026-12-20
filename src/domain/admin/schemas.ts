import { z } from "zod";

export const subscriptionStatusSchema = z.enum([
  "TRIAL",
  "ACTIVE",
  "PAST_DUE",
  "SUSPENDED",
]);

export const createTenantSchema = z.object({
  parkingName: z
    .string()
    .trim()
    .min(2, "El nombre del parqueadero debe tener al menos 2 caracteres")
    .max(100, "Máximo 100 caracteres"),
  city: z.string().trim().max(80).nullable().optional(),
  address: z.string().trim().max(150).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  capacityMotos: z.number().int().min(0).max(5000).optional().default(25),
  capacityCars: z.number().int().min(0).max(5000).optional().default(15),
  capacityBikes: z.number().int().min(0).max(5000).optional().default(10),
  ownerName: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre del dueño")
    .max(100, "Máximo 100 caracteres"),
  ownerIdentifier: z
    .string()
    .trim()
    .min(3, "Ingresa correo o celular del dueño")
    .max(100, "Máximo 100 caracteres"),
  ownerPassword: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres")
    .max(100, "Máximo 100 caracteres"),
  trialDays: z.number().int().min(1).max(365).optional().default(14),
});

export const updateTenantSubscriptionSchema = z.object({
  subscriptionStatus: subscriptionStatusSchema,
  extendDays: z.number().int().min(1).max(365).optional(),
});

export const createOperatorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre (mínimo 2 caracteres)")
    .max(100, "Máximo 100 caracteres"),
  identifier: z
    .string()
    .trim()
    .min(3, "Ingresa correo o celular (mínimo 3 caracteres)")
    .max(100, "Máximo 100 caracteres"),
  password: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres")
    .max(100, "Máximo 100 caracteres"),
  role: z.enum(["ATTENDANT", "OWNER"]).optional().default("ATTENDANT"),
});

export const updateOperatorSchema = z.object({
  isActive: z.boolean().optional(),
  name: z
    .string()
    .trim()
    .min(2, "Mínimo 2 caracteres")
    .max(100, "Máximo 100 caracteres")
    .optional(),
  password: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres")
    .max(100, "Máximo 100 caracteres")
    .optional(),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantSubscriptionInput = z.infer<
  typeof updateTenantSubscriptionSchema
>;
export type CreateOperatorInput = z.infer<typeof createOperatorSchema>;
export type UpdateOperatorInput = z.infer<typeof updateOperatorSchema>;
