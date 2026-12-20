import { z } from "zod";

export const vehicleTypeSchema = z.enum(["CAR", "MOTO", "BIKE", "HEAVY"]);
export const billingModeSchema = z.enum(["MINUTE", "FRACTION", "HOUR", "FLAT"]);

export const roundingStepSchema = z
  .number()
  .int()
  .refine((value) => value === 0 || value === 50 || value === 100, {
    message: "El redondeo debe ser $0, $50 o $100",
  });

export const tariffRuleInputSchema = z
  .object({
    vehicleType: vehicleTypeSchema,
    billingMode: billingModeSchema,
    unitPriceCop: z
      .number()
      .int("Debe ser un número entero en COP")
      .min(0, "El valor no puede ser negativo")
      .max(10_000_000, "El valor excede el máximo permitido"),
    fractionMinutes: z
      .number()
      .int()
      .min(1, "Mínimo 1 minuto")
      .max(1440, "Máximo 1440 minutos"),
    firstHourPriceCop: z
      .number()
      .int("Debe ser un número entero en COP")
      .min(0, "El valor no puede ser negativo")
      .max(10_000_000, "El valor excede el máximo permitido")
      .nullable(),
    graceMinutes: z
      .number()
      .int()
      .min(0, "Mínimo 0 minutos")
      .max(120, "Máximo 120 minutos"),
    dailyCapCop: z
      .number()
      .int("Debe ser un número entero en COP")
      .min(0, "El valor no puede ser negativo")
      .max(10_000_000, "El valor excede el máximo permitido")
      .nullable(),
    nightFlatPriceCop: z
      .number()
      .int("Debe ser un número entero en COP")
      .min(0, "El valor no puede ser negativo")
      .max(10_000_000, "El valor excede el máximo permitido")
      .nullable(),
    nightStartHour: z.number().int().min(0).max(23).nullable(),
    nightEndHour: z.number().int().min(0).max(23).nullable(),
    roundingStepCop: roundingStepSchema,
    isActive: z.boolean(),
  })
  .superRefine((rule, ctx) => {
    if (rule.nightFlatPriceCop !== null) {
      if (rule.nightStartHour === null || rule.nightEndHour === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Si activas la tarifa nocturna debes definir hora de inicio y fin",
          path: ["nightStartHour"],
        });
      } else if (rule.nightStartHour === rule.nightEndHour) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "La hora de inicio y fin nocturna deben ser diferentes",
          path: ["nightEndHour"],
        });
      }
    }
  });

export const parkingSettingsInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(100, "Máximo 100 caracteres"),
  address: z.string().trim().max(150, "Máximo 150 caracteres").nullable().optional(),
  city: z.string().trim().max(80, "Máximo 80 caracteres").nullable().optional(),
  phone: z.string().trim().max(30, "Máximo 30 caracteres").nullable().optional(),
  capacityCars: z.number().int().min(0).max(5000),
  capacityMotos: z.number().int().min(0).max(5000),
  capacityBikes: z.number().int().min(0).max(5000),
  ticketFooter: z
    .string()
    .trim()
    .max(300, "Máximo 300 caracteres")
    .nullable()
    .optional(),
});

export const updateTariffsPayloadSchema = z.object({
  tariffs: z.array(tariffRuleInputSchema).min(1).max(4),
  parking: parkingSettingsInputSchema.optional(),
});

export type TariffRuleInput = z.infer<typeof tariffRuleInputSchema>;
export type ParkingSettingsInput = z.infer<typeof parkingSettingsInputSchema>;
export type UpdateTariffsPayload = z.infer<typeof updateTariffsPayloadSchema>;
