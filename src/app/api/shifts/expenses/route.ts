import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createExpenseSchema } from "@/domain/shifts/schemas";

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
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de gasto inválidos" },
      { status: 400 }
    );
  }

  const openShift = await prisma.shift.findFirst({
    where: {
      parkingId: parking.id,
      userId: user.id,
      status: "OPEN",
    },
    select: { id: true },
  });

  if (!openShift) {
    return NextResponse.json(
      { error: "Debes abrir un turno antes de registrar gastos." },
      { status: 400 }
    );
  }

  const expense = await prisma.cashExpense.create({
    data: {
      parkingId: parking.id,
      shiftId: openShift.id,
      userId: user.id,
      amountCop: parsed.data.amountCop,
      description: parsed.data.description,
    },
    select: {
      id: true,
      amountCop: true,
      description: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      expense: {
        ...expense,
        createdAt: expense.createdAt.toISOString(),
      },
    },
    { status: 201 }
  );
}
