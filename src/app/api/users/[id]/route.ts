import { NextResponse } from "next/server";
import { getActiveSessionFromDb, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateOperatorSchema } from "@/domain/admin/schemas";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const body = await request.json().catch(() => null);
  const parsed = updateOperatorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const { id } = await params;
  const target = await prisma.user.findFirst({
    where: { id, parkingId: parking.id },
    select: { id: true, name: true, isActive: true },
  });

  if (!target) {
    return NextResponse.json(
      { error: "Usuario no encontrado." },
      { status: 404 }
    );
  }

  if (target.id === user.id && parsed.data.isActive === false) {
    return NextResponse.json(
      { error: "No puedes desactivar tu propia cuenta." },
      { status: 400 }
    );
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      name: parsed.data.name ?? target.name,
      isActive:
        parsed.data.isActive !== undefined
          ? parsed.data.isActive
          : target.isActive,
      ...(parsed.data.password
        ? { passwordHash: await hashPassword(parsed.data.password) }
        : {}),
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

  return NextResponse.json({
    user: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}
