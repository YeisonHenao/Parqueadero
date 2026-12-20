import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateTariffsPayloadSchema } from "@/domain/tariffs/schemas";

const COMPARED_FIELDS = [
  "billingMode",
  "unitPriceCop",
  "fractionMinutes",
  "firstHourPriceCop",
  "graceMinutes",
  "dailyCapCop",
  "nightFlatPriceCop",
  "nightStartHour",
  "nightEndHour",
  "roundingStepCop",
  "isActive",
] as const;

function extractSnapshot(rule: {
  billingMode: string;
  unitPriceCop: number;
  fractionMinutes: number;
  firstHourPriceCop: number | null;
  graceMinutes: number;
  dailyCapCop: number | null;
  nightFlatPriceCop: number | null;
  nightStartHour: number | null;
  nightEndHour: number | null;
  roundingStepCop: number;
  isActive: boolean;
}) {
  return {
    billingMode: rule.billingMode,
    unitPriceCop: rule.unitPriceCop,
    fractionMinutes: rule.fractionMinutes,
    firstHourPriceCop: rule.firstHourPriceCop,
    graceMinutes: rule.graceMinutes,
    dailyCapCop: rule.dailyCapCop,
    nightFlatPriceCop: rule.nightFlatPriceCop,
    nightStartHour: rule.nightStartHour,
    nightEndHour: rule.nightEndHour,
    roundingStepCop: rule.roundingStepCop,
    isActive: rule.isActive,
  };
}

export async function GET() {
  const result = await getActiveSessionFromDb();

  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (result.status === "SUSPENDED") {
    return NextResponse.json(
      { error: "Suscripción suspendida" },
      { status: 403 }
    );
  }

  const { user, parking } = result.context;
  if (!parking || user.role === "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "No autorizado para consultar tarifas de un parqueadero" },
      { status: 403 }
    );
  }

  const tariffs = await prisma.tariffRule.findMany({
    where: { parkingId: parking.id },
    orderBy: { vehicleType: "asc" },
  });

  return NextResponse.json({ parking, tariffs });
}

export async function PUT(request: Request) {
  const result = await getActiveSessionFromDb();

  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (result.status === "SUSPENDED") {
    return NextResponse.json(
      { error: "Suscripción suspendida" },
      { status: 403 }
    );
  }

  const { user, parking } = result.context;
  if (!parking || user.role !== "OWNER") {
    return NextResponse.json(
      { error: "Solo el dueño puede modificar tarifas y configuración" },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateTariffsPayloadSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Datos de tarifas inválidos",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  try {
    const output = await prisma.$transaction(async (tx) => {
      const existing = await tx.tariffRule.findMany({
        where: { parkingId: parking.id },
      });
      const existingByType = new Map(
        existing.map((rule) => [rule.vehicleType, rule])
      );

      let changedCount = 0;

      for (const incoming of parsed.data.tariffs) {
        const previous = existingByType.get(incoming.vehicleType);
        const normalized = {
          billingMode: incoming.billingMode,
          unitPriceCop: incoming.unitPriceCop,
          fractionMinutes: incoming.fractionMinutes,
          firstHourPriceCop: incoming.firstHourPriceCop,
          graceMinutes: incoming.graceMinutes,
          dailyCapCop: incoming.dailyCapCop,
          nightFlatPriceCop: incoming.nightFlatPriceCop,
          nightStartHour:
            incoming.nightFlatPriceCop !== null ? incoming.nightStartHour : null,
          nightEndHour:
            incoming.nightFlatPriceCop !== null ? incoming.nightEndHour : null,
          roundingStepCop: incoming.roundingStepCop,
          isActive: incoming.isActive,
        };

        const hasChanges =
          !previous ||
          COMPARED_FIELDS.some(
            (field) => previous[field] !== normalized[field]
          );

        const saved = await tx.tariffRule.upsert({
          where: {
            parkingId_vehicleType: {
              parkingId: parking.id,
              vehicleType: incoming.vehicleType,
            },
          },
          update: normalized,
          create: {
            parkingId: parking.id,
            vehicleType: incoming.vehicleType,
            ...normalized,
          },
        });

        if (hasChanges) {
          changedCount += 1;
          const metadata: Prisma.InputJsonObject = {
            vehicleType: incoming.vehicleType,
            before: previous ? extractSnapshot(previous) : null,
            after: extractSnapshot(saved),
          };
          await tx.auditLog.create({
            data: {
              parkingId: parking.id,
              userId: user.id,
              action: "TARIFF_CHANGED",
              entityType: "TariffRule",
              entityId: saved.id,
              metadata,
            },
          });
        }
      }

      const updatedParking = parsed.data.parking
        ? await tx.parking.update({
            where: { id: parking.id },
            data: {
              name: parsed.data.parking.name,
              address: parsed.data.parking.address ?? null,
              city: parsed.data.parking.city ?? null,
              phone: parsed.data.parking.phone ?? null,
              capacityCars: parsed.data.parking.capacityCars,
              capacityMotos: parsed.data.parking.capacityMotos,
              capacityBikes: parsed.data.parking.capacityBikes,
              ticketFooter: parsed.data.parking.ticketFooter ?? null,
            },
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
              phone: true,
              timezone: true,
              capacityCars: true,
              capacityMotos: true,
              capacityBikes: true,
              ticketFooter: true,
              subscriptionStatus: true,
              subscriptionEndsAt: true,
            },
          })
        : parking;

      const updatedTariffs = await tx.tariffRule.findMany({
        where: { parkingId: parking.id },
        orderBy: { vehicleType: "asc" },
      });

      return {
        parking: updatedParking,
        tariffs: updatedTariffs,
        changedCount,
      };
    });

    return NextResponse.json(output);
  } catch (error) {
    console.error("Error en PUT /api/tariffs:", error);
    return NextResponse.json(
      { error: "No fue posible guardar la configuración de tarifas." },
      { status: 500 }
    );
  }
}
