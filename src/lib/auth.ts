import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  type SessionPayload,
  verifySessionToken,
} from "@/lib/session-token";
import type { Parking, SubscriptionStatus, UserRole } from "@prisma/client";

export {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  getHomePathForRole,
  type SessionPayload,
} from "@/lib/session-token";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export interface ActiveSessionContext {
  user: {
    id: string;
    name: string;
    identifier: string;
    role: UserRole;
    parkingId: string | null;
  };
  parking: Pick<
    Parking,
    | "id"
    | "name"
    | "address"
    | "city"
    | "phone"
    | "timezone"
    | "capacityCars"
    | "capacityMotos"
    | "capacityBikes"
    | "ticketFooter"
    | "subscriptionStatus"
    | "subscriptionEndsAt"
  > | null;
}

export async function getActiveSessionFromDb(): Promise<
  | { status: "OK"; context: ActiveSessionContext }
  | { status: "UNAUTHENTICATED" }
  | { status: "SUSPENDED"; parkingName: string; subscriptionStatus: SubscriptionStatus }
> {
  const session = await getSession();
  if (!session) return { status: "UNAUTHENTICATED" };

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      identifier: true,
      role: true,
      isActive: true,
      parkingId: true,
      parking: {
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
      },
    },
  });

  if (!user || !user.isActive) {
    return { status: "UNAUTHENTICATED" };
  }

  if (user.role !== "SUPER_ADMIN") {
    if (!user.parking) {
      return { status: "UNAUTHENTICATED" };
    }
    if (user.parking.subscriptionStatus === "SUSPENDED") {
      return {
        status: "SUSPENDED",
        parkingName: user.parking.name,
        subscriptionStatus: user.parking.subscriptionStatus,
      };
    }
  }

  return {
    status: "OK",
    context: {
      user: {
        id: user.id,
        name: user.name,
        identifier: user.identifier,
        role: user.role,
        parkingId: user.parkingId,
      },
      parking: user.parking,
    },
  };
}

export async function requireActiveSession(options?: {
  allowRoles?: UserRole[];
}): Promise<ActiveSessionContext> {
  const result = await getActiveSessionFromDb();

  if (result.status === "UNAUTHENTICATED") {
    redirect("/login");
  }
  if (result.status === "SUSPENDED") {
    redirect("/suspended");
  }

  if (
    options?.allowRoles &&
    !options.allowRoles.includes(result.context.user.role)
  ) {
    redirect(
      result.context.user.role === "SUPER_ADMIN" ? "/admin" : "/app"
    );
  }

  return result.context;
}
