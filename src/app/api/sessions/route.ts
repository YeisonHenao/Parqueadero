import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePlate } from "@/domain/plates";
import { createSessionSchema } from "@/domain/sessions/schemas";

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
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const [sessions, recentCompleted] = await Promise.all([
    prisma.parkingSession.findMany({
      where: { parkingId: parking.id, status: "ACTIVE" },
      orderBy: { entryAt: "desc" },
      include: {
        entryUser: { select: { name: true } },
        subscription: {
          select: {
            id: true,
            customerName: true,
            customerPhone: true,
            endDate: true,
            status: true,
          },
        },
      },
    }),
    prisma.parkingSession.findMany({
      where: {
        parkingId: parking.id,
        status: { in: ["COMPLETED", "VOIDED"] },
      },
      orderBy: { exitAt: "desc" },
      take: 10,
      include: {
        payments: {
          select: { method: true, amountCop: true },
        },
      },
    }),
  ]);

  const occupancy = { MOTO: 0, CAR: 0, BIKE: 0, HEAVY: 0 };
  for (const s of sessions) {
    occupancy[s.vehicleType] += 1;
  }

  return NextResponse.json({
    sessions,
    recentCompleted,
    occupancy,
    serverTime: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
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
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createSessionSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const rawPlate = parsed.data.plate ? normalizePlate(parsed.data.plate) : "";
  const plate = rawPlate.length > 0 ? rawPlate : null;
  const now = new Date();

  try {
    const created = await prisma.$transaction(async (tx) => {
      if (plate !== null) {
        const duplicate = await tx.parkingSession.findFirst({
          where: {
            parkingId: parking.id,
            plate,
            status: "ACTIVE",
          },
          select: { id: true, ticketNumber: true },
        });
        if (duplicate) {
          return { conflict: true as const, plate, ticketNumber: duplicate.ticketNumber };
        }
      }

      const [subscription, openShift, maxTicket] = await Promise.all([
        plate !== null
          ? tx.monthlySubscription.findFirst({
              where: {
                parkingId: parking.id,
                plate,
                status: "ACTIVE",
                startDate: { lte: now },
                endDate: { gte: now },
              },
              orderBy: { endDate: "desc" },
              select: { id: true },
            })
          : Promise.resolve(null),
        tx.shift.findFirst({
          where: {
            parkingId: parking.id,
            userId: user.id,
            status: "OPEN",
          },
          select: { id: true },
        }),
        tx.parkingSession.aggregate({
          where: { parkingId: parking.id },
          _max: { ticketNumber: true },
        }),
      ]);

      const nextTicketNumber = (maxTicket._max.ticketNumber ?? 0) + 1;

      const session = await tx.parkingSession.create({
        data: {
          parkingId: parking.id,
          ticketNumber: nextTicketNumber,
          plate,
          vehicleType: parsed.data.vehicleType,
          entryAt: now,
          status: "ACTIVE",
          entryUserId: user.id,
          entryShiftId: openShift?.id ?? null,
          subscriptionId: subscription?.id ?? null,
          leftKeys: parsed.data.leftKeys,
          helmetsCount: parsed.data.helmetsCount,
          notes: parsed.data.notes?.trim() || null,
        },
        include: {
          entryUser: { select: { name: true } },
          subscription: {
            select: {
              id: true,
              customerName: true,
              customerPhone: true,
              endDate: true,
              status: true,
            },
          },
        },
      });

      return { conflict: false as const, session };
    });

    if (created.conflict) {
      return NextResponse.json(
        {
          error: `La placa ${created.plate} ya se encuentra adentro (Tiquete #${String(created.ticketNumber).padStart(4, "0")}).`,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { session: created.session, serverTime: now.toISOString() },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error: plate
            ? `La placa ${plate} ya se encuentra adentro o el tiquete chocó. Intenta nuevamente.`
            : "Conflicto al generar el consecutivo del tiquete. Intenta nuevamente.",
        },
        { status: 409 }
      );
    }
    console.error("Error en POST /api/sessions:", error);
    return NextResponse.json(
      { error: "No fue posible registrar el ingreso." },
      { status: 500 }
    );
  }
}
