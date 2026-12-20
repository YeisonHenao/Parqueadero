import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  getHomePathForRole,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Ingresa tu correo o celular"),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 }
      );
    }

    const identifier = parsed.data.identifier.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { identifier },
      include: {
        parking: {
          select: {
            id: true,
            name: true,
            subscriptionStatus: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Credenciales incorrectas" },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Tu cuenta está desactivada. Contacta al administrador." },
        { status: 403 }
      );
    }

    const passwordValid = await verifyPassword(
      parsed.data.password,
      user.passwordHash
    );
    if (!passwordValid) {
      return NextResponse.json(
        { error: "Credenciales incorrectas" },
        { status: 401 }
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      role: user.role,
      parkingId: user.parkingId,
      name: user.name,
    });

    const redirectTo =
      user.role !== "SUPER_ADMIN" &&
      user.parking?.subscriptionStatus === "SUSPENDED"
        ? "/suspended"
        : getHomePathForRole(user.role);

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        identifier: user.identifier,
        role: user.role,
        parkingId: user.parkingId,
      },
      parking: user.parking,
      redirectTo,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    console.error("Error en POST /api/auth/login:", error);
    return NextResponse.json(
      { error: "No fue posible iniciar sesión. Verifica la conexión a la base de datos." },
      { status: 500 }
    );
  }
}
