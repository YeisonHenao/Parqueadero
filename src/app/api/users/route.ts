import { NextResponse } from "next/server";
import { getActiveSessionFromDb, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createOperatorSchema } from "@/domain/admin/schemas";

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
  if (!parking || user.role !== "OWNER") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    where: { parkingId: parking.id },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      identifier: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
    })),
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
  if (!parking || user.role !== "OWNER") {
    return NextResponse.json(
      { error: "Solo el dueño puede crear operadores." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createOperatorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const identifier = parsed.data.identifier.toLowerCase();
  const exists = await prisma.user.findUnique({
    where: { identifier },
    select: { id: true },
  });
  if (exists) {
    return NextResponse.json(
      { error: "Ese correo o celular ya está registrado en el sistema." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const created = await prisma.user.create({
    data: {
      parkingId: parking.id,
      name: parsed.data.name,
      identifier,
      passwordHash,
      role: parsed.data.role,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      identifier: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      user: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 }
  );
}
