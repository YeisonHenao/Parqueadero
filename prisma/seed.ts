import { PrismaClient, BillingMode, SubscriptionStatus, UserRole, VehicleType } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

const DEMO_PARKING_ID = "demo-parqueadero-la-14";

async function applyPartialIndexes() {
  const sqlPath = path.join(process.cwd(), "prisma", "sql", "partial-indexes.sql");
  const sql = fs.readFileSync(sqlPath, "utf-8");
  const statements = sql
    .split(";")
    .map((s) =>
      s
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter(Boolean);

  for (const statement of statements) {
    await prisma.$executeRawUnsafe(statement);
  }
}

async function main() {
  console.log("Aplicando índices únicos parciales...");
  await applyPartialIndexes();

  console.log("Creando usuarios y parqueadero demo...");
  const [adminHash, ownerHash, attendantHash] = await Promise.all([
    bcrypt.hash("Admin123!", 10),
    bcrypt.hash("Dueno123!", 10),
    bcrypt.hash("Cajero123!", 10),
  ]);

  const trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  await prisma.user.upsert({
    where: { identifier: "admin@parqueadero.co" },
    update: {
      name: "Administrador SaaS",
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      parkingId: null,
    },
    create: {
      name: "Administrador SaaS",
      identifier: "admin@parqueadero.co",
      passwordHash: adminHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      parkingId: null,
    },
  });

  const parking = await prisma.parking.upsert({
    where: { id: DEMO_PARKING_ID },
    update: {
      name: "Parqueadero La 14",
      city: "Medellín",
    },
    create: {
      id: DEMO_PARKING_ID,
      name: "Parqueadero La 14",
      address: "Cra. 14 # 45-20",
      city: "Medellín",
      phone: "3001234567",
      timezone: "America/Bogota",
      capacityCars: 15,
      capacityMotos: 25,
      capacityBikes: 10,
      ticketFooter:
        "No nos hacemos responsables por objetos de valor dejados dentro del vehículo.",
      subscriptionStatus: SubscriptionStatus.TRIAL,
      subscriptionEndsAt: trialEndsAt,
    },
  });

  await prisma.user.upsert({
    where: { identifier: "dueno@la14.co" },
    update: {
      name: "Carlos Gómez (Dueño)",
      role: UserRole.OWNER,
      parkingId: parking.id,
      isActive: true,
    },
    create: {
      name: "Carlos Gómez (Dueño)",
      identifier: "dueno@la14.co",
      passwordHash: ownerHash,
      role: UserRole.OWNER,
      parkingId: parking.id,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { identifier: "cajero@la14.co" },
    update: {
      name: "Mateo Ruiz (Operador)",
      role: UserRole.ATTENDANT,
      parkingId: parking.id,
      isActive: true,
    },
    create: {
      name: "Mateo Ruiz (Operador)",
      identifier: "cajero@la14.co",
      passwordHash: attendantHash,
      role: UserRole.ATTENDANT,
      parkingId: parking.id,
      isActive: true,
    },
  });

  const defaultTariffs: Array<{
    vehicleType: VehicleType;
    billingMode: BillingMode;
    unitPriceCop: number;
    fractionMinutes: number;
    firstHourPriceCop: number | null;
    graceMinutes: number;
    dailyCapCop: number | null;
    roundingStepCop: number;
  }> = [
    {
      vehicleType: VehicleType.MOTO,
      billingMode: BillingMode.FRACTION,
      fractionMinutes: 30,
      firstHourPriceCop: 2500,
      unitPriceCop: 1500,
      dailyCapCop: 10000,
      graceMinutes: 5,
      roundingStepCop: 100,
    },
    {
      vehicleType: VehicleType.CAR,
      billingMode: BillingMode.FRACTION,
      fractionMinutes: 30,
      firstHourPriceCop: 4500,
      unitPriceCop: 2500,
      dailyCapCop: 18000,
      graceMinutes: 5,
      roundingStepCop: 100,
    },
    {
      vehicleType: VehicleType.BIKE,
      billingMode: BillingMode.FLAT,
      fractionMinutes: 60,
      firstHourPriceCop: null,
      unitPriceCop: 2000,
      dailyCapCop: null,
      graceMinutes: 5,
      roundingStepCop: 100,
    },
    {
      vehicleType: VehicleType.HEAVY,
      billingMode: BillingMode.HOUR,
      fractionMinutes: 60,
      firstHourPriceCop: null,
      unitPriceCop: 7000,
      dailyCapCop: 30000,
      graceMinutes: 5,
      roundingStepCop: 100,
    },
  ];

  for (const tariff of defaultTariffs) {
    await prisma.tariffRule.upsert({
      where: {
        parkingId_vehicleType: {
          parkingId: parking.id,
          vehicleType: tariff.vehicleType,
        },
      },
      update: tariff,
      create: {
        parkingId: parking.id,
        ...tariff,
      },
    });
  }

  console.log("Seed completado correctamente.");
  console.log("Credenciales demo:");
  console.log("  SUPER_ADMIN: admin@parqueadero.co / Admin123!");
  console.log("  OWNER:       dueno@la14.co / Dueno123!");
  console.log("  ATTENDANT:   cajero@la14.co / Cajero123!");
}

main()
  .catch((error) => {
    console.error("Error ejecutando el seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
