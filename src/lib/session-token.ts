import { SignJWT, jwtVerify } from "jose";

export type AppUserRole = "SUPER_ADMIN" | "OWNER" | "ATTENDANT";

export interface SessionPayload {
  userId: string;
  role: AppUserRole;
  parkingId: string | null;
  name: string;
}

export const SESSION_COOKIE_NAME = "parqueo_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 horas

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "AUTH_SECRET no está configurado o es demasiado corto (mínimo 16 caracteres)."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    role: payload.role,
    parkingId: payload.parkingId,
    name: payload.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.userId !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "SUPER_ADMIN" &&
        payload.role !== "OWNER" &&
        payload.role !== "ATTENDANT")
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      role: payload.role,
      parkingId:
        typeof payload.parkingId === "string" ? payload.parkingId : null,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

export function getHomePathForRole(role: AppUserRole): string {
  return role === "SUPER_ADMIN" ? "/admin" : "/app";
}
