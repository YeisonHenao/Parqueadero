import { NextResponse } from "next/server";
import { getActiveSessionFromDb } from "@/lib/auth";
import {
  getTodayBogotaDateStr,
  isValidDateStr,
} from "@/domain/reports/calculations";
import { loadOwnerSummary } from "@/lib/reports-loader";

export async function GET(request: Request) {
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
      { error: "Solo el dueño puede ver reportes y auditoría." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const today = getTodayBogotaDateStr();
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const from = isValidDateStr(fromParam) ? fromParam : today;
  const to = isValidDateStr(toParam) ? toParam : from;

  if (from > to) {
    return NextResponse.json(
      { error: "La fecha inicial no puede ser mayor a la final." },
      { status: 400 }
    );
  }

  const summary = await loadOwnerSummary(parking.id, from, to);
  return NextResponse.json(summary);
}
