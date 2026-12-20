import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getActiveSessionFromDb, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createTenantSchema } from "@/domain/admin/schemas";

export async function GET() {
  const result = await getActiveSessionFromDb();
  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (result.status !== "OK" || result.context.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const parkings = await prisma.parking.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { users: true, sessions: true } },
      users: {
        where: { role: "OWNER" },
        take: 1,
        select: { name: true, identifier: true },
      },
    },
  });

  return NextResponse.json({
    parkings: parkings.map((p) => ({
      id: p.id,
      name: p.name,
      city: p.city,
      address: p.address,
      phone: p.phone,
      capacityMotos: p.capacityMotos,
      capacityCars: p.capacityCars,
      capacityBikes: p.capacityBikes,
      subscriptionStatus: p.subscriptionStatus,
      subscriptionEndsAt: p.subscriptionEndsAt
        ? p.subscriptionEndsAt.toISOString()
        : null,
      usersCount: p._count.users,
      sessionsCount: p._count.sessions,
      owner: p.users[0] ?? null,
    })),
  });
}

export async function POST(request: Request) {
  const result = await getActiveSessionFromDb();
  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (result.status !== "OK" || result.context.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createTenantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const ownerIdentifier = parsed.data.ownerIdentifier.toLowerCase();
  const exists = await prisma.user.findUnique({
    where: { identifier: ownerIdentifier },
    select: { id: true },
  });
  if (exists) {
    return NextResponse.json(
      { error: "El correo/celular del dueño ya existe en el sistema." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.ownerPassword);
  const now = new Date();
  const trialEndsAt = new Date(
    now.getTime() + parsed.data.trialDays * 86_400_000
  );

  try {
    const created = await prisma.$transaction(async (tx) => {
      const parking = await tx.parking.create({
        data: {
          name: parsed.data.parkingName,
          city: parsed.data.city?.trim() || null,
          address: parsed.data.address?.trim() || null,
          phone: parsed.data.phone?.trim() || null,
          capacityMotos: parsed.data.capacityMotos,
          capacityCars: parsed.data.capacityCars,
          capacityBikes: parsed.data.capacityBikes,
          ticketFooter:
            "No nos hacemos responsables por objetos de valor dejados dentro del vehículo.",
          subscriptionStatus: "TRIAL",
          subscriptionEndsAt: trialEndsAt,
        },
      });

      const owner = await tx.user.create({
        data: {
          parkingId: parking.id,
          name: parsed.data.ownerName,
          identifier: ownerIdentifier,
          passwordHash,
          role: "OWNER",
          isActive: true,
        },
        select: { name: true, identifier: true },
      });

      await tx.tariffRule.createMany({
        data: [
          {
            parkingId: parking.id,
            vehicleType: "MOTO",
            billingMode: "FRACTION",
            fractionMinutes: 30,
            firstHourPriceCop: 2500,
            unitPriceCop: 1500,
            dailyCapCop: 10000,
            graceMinutes: 5,
            roundingStepCop: 100,
          },
          {
            parkingId: parking.id,
            vehicleType: "CAR",
            billingMode: "FRACTION",
            fractionMinutes: 30,
            firstHourPriceCop: 4500,
            unitPriceCop: 2500,
            dailyCapCop: 18000,
            graceMinutes: 5,
            roundingStepCop: 100,
          },
          {
            parkingId: parking.id,
            vehicleType: "BIKE",
            billingMode: "FLAT",
            fractionMinutes: 60,
            firstHourPriceCop: null,
            unitPriceCop: 2000,
            dailyCapCop: null,
            graceMinutes: 5,
            roundingStepCop: 100,
          },
          {
            parkingId: parking.id,
            vehicleType: "HEAVY",
            billingMode: "HOUR",
            fractionMinutes: 60,
            firstHourPriceCop: null,
            unitPriceCop: 7000,
            dailyCapCop: 30000,
            graceMinutes: 5,
            roundingStepCop: 100,
          },
        ],
      });

      const metadata: Prisma.InputJsonObject = {
        before: null,
        after: {
          subscriptionStatus: "TRIAL",
          trialDays: parsed.data.trialDays,
        },
      };

      await tx.auditLog.create({
        data: {
          parkingId: parking.id,
          userId: result.context.user.id,
          action: "TENANT_STATUS_CHANGED",
          entityType: "Parking",
          entityId: parking.id,
          metadata,
        },
      });

      return {
        id: parking.id,
        name: parking.name,
        city: parking.city,
        address: parking.address,
        phone: parking.phone,
        capacityMotos: parking.capacityMotos,
        capacityCars: parking.capacityCars,
        capacityBikes: parking.capacityBikes,
        subscriptionStatus: parking.subscriptionStatus,
        subscriptionEndsAt: parking.subscriptionEndsAt
          ? parking.subscriptionEndsAt.toISOString()
          : null,
        usersCount: 1,
        sessionsCount: 0,
        owner,
      };
    });

    return NextResponse.json({ parking: created }, { status: 201 });
  } catch (error) {
    console.error("Error en POST /api/admin/parkings:", error);
    return NextResponse.json(
      { error: "No fue posible crear el parqueadero." },
      { status: 500 }
    );
  }
}
