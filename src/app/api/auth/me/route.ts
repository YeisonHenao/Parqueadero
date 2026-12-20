import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";

export async function GET() {
  const result = await getActiveSessionFromDb();

  if (result.status === "UNAUTHENTICATED") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  if (result.status === "SUSPENDED") {
    return NextResponse.json(
      {
        error: "Suscripción suspendida",
        parkingName: result.parkingName,
        subscriptionStatus: result.subscriptionStatus,
      },
      { status: 403 }
    );
  }

  return NextResponse.json(result.context);
}
