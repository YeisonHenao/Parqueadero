"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Loader2,
  Lock,
  MinusCircle,
  PlusCircle,
  Wallet,
} from "lucide-react";
import { CopInput } from "@/components/CopInput";
import { formatCop } from "@/domain/currency";
import type { ShiftSummary } from "@/domain/shifts/calculations";
import {
  PAYMENT_METHOD_LABELS,
  formatBogotaDateTime,
  formatBogotaTime,
} from "@/domain/tickets";

export interface ShiftExpenseItem {
  id: string;
  amountCop: number;
  description: string;
  createdAt: string;
}

export interface OpenShiftView {
  id: string;
  userName: string;
  openedAt: string;
  openingCashCop: number;
  notes: string | null;
  expenses: ShiftExpenseItem[];
  totalExpensesCop: number;
  paymentsCount: number;
  blindMode: boolean;
  summary: ShiftSummary | null;
}

export interface ClosedShiftView {
  id: string;
  userName: string;
  openedAt: string;
  closedAt: string | null;
  openingCashCop: number;
  expectedCashCop: number;
  countedCashCop: number;
  differenceCop: number;
  totalCollectedCop: number;
  totalExpensesCop: number;
  digitalPaymentsCop: number;
  notes: string | null;
}

interface CajaClientProps {
  initialOpenShift: OpenShiftView | null;
  initialClosedShifts: ClosedShiftView[];
  timezone: string;
  userRole: "OWNER" | "ATTENDANT";
}

const OPENING_CHIPS = [0, 20000, 50000, 100000];
const EXPENSE_CHIPS = ["Aseo", "Agua / Café", "Rollos tiquete", "Sencillo / Otro"];

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500";

function DifferenceBadge({ differenceCop }: { differenceCop: number }) {
  if (differenceCop === 0) {
    return (
      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
        Cuadrado
      </span>
    );
  }
  if (differenceCop < 0) {
    return (
      <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30">
        Faltante: {formatCop(differenceCop)}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
      Sobrante: +{formatCop(differenceCop)}
    </span>
  );
}

export function CajaClient({
  initialOpenShift,
  initialClosedShifts,
  timezone,
  userRole,
}: CajaClientProps) {
  const router = useRouter();
  const [openShift, setOpenShift] = useState<OpenShiftView | null>(
    initialOpenShift
  );
  const [closedShifts, setClosedShifts] =
    useState<ClosedShiftView[]>(initialClosedShifts);

  // Abrir turno
  const [openingCashCop, setOpeningCashCop] = useState<number>(50000);
  const [openingNotes, setOpeningNotes] = useState("");
  const [openingLoading, setOpeningLoading] = useState(false);

  // Registrar gasto
  const [expenseAmountCop, setExpenseAmountCop] = useState<number | null>(null);
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseLoading, setExpenseLoading] = useState(false);

  // Cerrar turno (cierre ciego)
  const [countedCashCop, setCountedCashCop] = useState<number | null>(null);
  const [closeNotes, setCloseNotes] = useState("");
  const [closingLoading, setClosingLoading] = useState(false);
  const [lastClosedResult, setLastClosedResult] =
    useState<ClosedShiftView | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleOpenShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setLastClosedResult(null);
    setOpeningLoading(true);

    try {
      const response = await fetch("/api/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingCashCop,
          notes: openingNotes.trim() || null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No fue posible abrir el turno.");
        return;
      }
      setOpenShift(data.openShift);
      setOpeningNotes("");
      setSuccess("Turno abierto correctamente.");
      router.refresh();
    } catch {
      setError("Error de conexión al abrir el turno.");
    } finally {
      setOpeningLoading(false);
    }
  }

  async function handleAddExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openShift) return;
    setError(null);
    setSuccess(null);

    if (!expenseAmountCop || expenseAmountCop <= 0) {
      setError("Ingresa un monto de gasto mayor a $0.");
      return;
    }
    if (expenseDescription.trim().length < 3) {
      setError("Describe brevemente el gasto (mínimo 3 caracteres).");
      return;
    }

    setExpenseLoading(true);
    try {
      const response = await fetch("/api/shifts/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountCop: expenseAmountCop,
          description: expenseDescription.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No fue posible registrar el gasto.");
        return;
      }

      const newExpense: ShiftExpenseItem = data.expense;
      setOpenShift((prev) => {
        if (!prev) return null;
        const newTotal = prev.totalExpensesCop + newExpense.amountCop;
        return {
          ...prev,
          expenses: [newExpense, ...prev.expenses],
          totalExpensesCop: newTotal,
          summary: prev.summary
            ? {
                ...prev.summary,
                totalExpensesCop: newTotal,
                expectedCashCop:
                  prev.summary.openingCashCop +
                  prev.summary.cashPaymentsCop -
                  newTotal,
              }
            : null,
        };
      });
      setExpenseAmountCop(null);
      setExpenseDescription("");
      setSuccess("Gasto registrado y descontado del efectivo esperado.");
    } catch {
      setError("Error de conexión al registrar el gasto.");
    } finally {
      setExpenseLoading(false);
    }
  }

  async function handleCloseShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openShift) return;
    setError(null);
    setSuccess(null);

    if (countedCashCop === null || countedCashCop < 0) {
      setError("Ingresa cuánto efectivo contaste físicamente en caja.");
      return;
    }

    setClosingLoading(true);
    try {
      const response = await fetch("/api/shifts/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countedCashCop,
          notes: closeNotes.trim() || null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error ?? "No fue posible cerrar el turno.");
        return;
      }

      const closed: ClosedShiftView = data.shift;
      setOpenShift(null);
      setLastClosedResult(closed);
      setClosedShifts((prev) => [closed, ...prev]);
      setCountedCashCop(null);
      setCloseNotes("");
      router.refresh();
    } catch {
      setError("Error de conexión al cerrar el turno.");
    } finally {
      setClosingLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Mi Turno / Caja
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {userRole === "OWNER"
            ? "Controla la caja en vivo, gastos menores y los cierres de cada turno."
            : "Abre tu turno con la base en efectivo, anota gastos menores y realiza el cierre ciego al terminar."}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Resultado recién cerrado */}
      {lastClosedResult && (
        <section className="rounded-2xl bg-slate-900 p-5 text-white shadow-sm dark:ring-1 dark:ring-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-300">
                Turno cerrado correctamente
              </p>
              <h3 className="mt-1 text-lg font-bold">
                Resumen del cuadre de caja
              </h3>
            </div>
            <DifferenceBadge differenceCop={lastClosedResult.differenceCop} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-800 p-3">
              <p className="text-[11px] text-slate-400">Esperado en efectivo</p>
              <p className="mt-0.5 text-lg font-bold">
                {formatCop(lastClosedResult.expectedCashCop)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800 p-3">
              <p className="text-[11px] text-slate-400">Contado por ti</p>
              <p className="mt-0.5 text-lg font-bold text-teal-300">
                {formatCop(lastClosedResult.countedCashCop)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800 p-3">
              <p className="text-[11px] text-slate-400">Recaudo digital</p>
              <p className="mt-0.5 text-lg font-bold">
                {formatCop(lastClosedResult.digitalPaymentsCop)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800 p-3">
              <p className="text-[11px] text-slate-400">Gastos caja menor</p>
              <p className="mt-0.5 text-lg font-bold text-amber-300">
                {formatCop(lastClosedResult.totalExpensesCop)}
              </p>
            </div>
          </div>
        </section>
      )}

      {!openShift ? (
        /* Abrir turno */
        <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Abrir turno de caja
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Indica cuánto sencillo recibes como base al iniciar
              </p>
            </div>
          </div>

          <form onSubmit={handleOpenShift} className="space-y-4">
            <div>
              <label
                htmlFor="openingCashCop"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Base inicial en efectivo (COP)
              </label>
              <CopInput
                id="openingCashCop"
                value={openingCashCop}
                onValueChange={(val) => setOpeningCashCop(val ?? 0)}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {OPENING_CHIPS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setOpeningCashCop(amt)}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-teal-500/20 dark:hover:text-teal-300"
                  >
                    {formatCop(amt)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="openingNotes"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Nota de apertura (opcional)
              </label>
              <input
                id="openingNotes"
                type="text"
                value={openingNotes}
                onChange={(e) => setOpeningNotes(e.target.value)}
                placeholder="Ej. Turno mañana"
                maxLength={200}
                className={INPUT_CLASS}
              />
            </div>

            <button
              type="submit"
              disabled={openingLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60 sm:w-auto"
            >
              {openingLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Abriendo...
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  Abrir turno
                </>
              )}
            </button>
          </form>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Estado actual del turno */}
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                  Turno abierto
                </span>
                <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100">
                  {openShift.userName} · Inicio{" "}
                  {formatBogotaTime(openShift.openedAt, timezone)}
                </h3>
              </div>
              <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                <p>
                  Base:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatCop(openShift.openingCashCop)}
                  </strong>
                </p>
                <p>
                  Cobros registrados:{" "}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {openShift.paymentsCount}
                  </strong>
                </p>
              </div>
            </div>

            {openShift.blindMode ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                <p>
                  <strong>Cierre ciego activo:</strong> por control de caja, el
                  sistema revelará el efectivo esperado únicamente después de
                  que ingreses el dinero contado al cerrar tu turno.
                </p>
              </div>
            ) : (
              openShift.summary && (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-teal-50 p-3 ring-1 ring-teal-200 dark:bg-teal-500/15 dark:ring-teal-500/30">
                      <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                        Efectivo esperado
                      </p>
                      <p className="mt-0.5 text-lg font-black text-teal-900 dark:text-teal-100">
                        {formatCop(openShift.summary.expectedCashCop)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Cobros efectivo
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                        {formatCop(openShift.summary.cashPaymentsCop)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Digitales
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                        {formatCop(openShift.summary.digitalPaymentsCop)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:ring-amber-500/30">
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        Gastos
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-amber-900 dark:text-amber-200">
                        -{formatCop(openShift.summary.totalExpensesCop)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    {(["NEQUI", "DAVIPLATA", "TRANSFER", "CARD"] as const).map(
                      (m) => (
                        <span
                          key={m}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium dark:bg-slate-800"
                        >
                          {PAYMENT_METHOD_LABELS[m]}:{" "}
                          {formatCop(openShift.summary?.byMethod[m] ?? 0)}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Gastos menores */}
            <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MinusCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Gastos menores de caja
                  </h3>
                </div>
                <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  Total: {formatCop(openShift.totalExpensesCop)}
                </span>
              </div>

              <form onSubmit={handleAddExpense} className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {EXPENSE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setExpenseDescription(chip)}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-amber-500/20 dark:hover:text-amber-300"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <CopInput
                    id="expenseAmountCop"
                    allowEmpty
                    placeholder="Monto del gasto"
                    value={expenseAmountCop}
                    onValueChange={setExpenseAmountCop}
                  />
                  <input
                    type="text"
                    value={expenseDescription}
                    onChange={(e) => setExpenseDescription(e.target.value)}
                    placeholder="Descripción"
                    maxLength={150}
                    className={INPUT_CLASS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={expenseLoading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
                >
                  {expenseLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MinusCircle className="h-4 w-4" />
                  )}
                  Registrar gasto
                </button>
              </form>

              {openShift.expenses.length > 0 && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs dark:divide-slate-800 dark:border-slate-800">
                  {openShift.expenses.map((exp) => (
                    <li
                      key={exp.id}
                      className="flex items-center justify-between py-2"
                    >
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {exp.description}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatBogotaTime(exp.createdAt, timezone)}
                        </p>
                      </div>
                      <span className="font-bold text-amber-700 dark:text-amber-400">
                        -{formatCop(exp.amountCop)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Cerrar turno */}
            <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Cerrar turno (arqueo)
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Cuenta todo el efectivo físico que tienes en caja (incluyendo la
                base inicial) y escríbelo abajo.
              </p>

              <form onSubmit={handleCloseShift} className="space-y-3">
                <div>
                  <label
                    htmlFor="countedCashCop"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Efectivo contado físicamente en caja
                  </label>
                  <CopInput
                    id="countedCashCop"
                    allowEmpty
                    placeholder="Ej. 85.000"
                    value={countedCashCop}
                    onValueChange={setCountedCashCop}
                  />
                </div>

                <div>
                  <label
                    htmlFor="closeNotes"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Observación de cierre (opcional)
                  </label>
                  <input
                    id="closeNotes"
                    type="text"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder="Ej. Todo en orden"
                    maxLength={200}
                    className={INPUT_CLASS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={closingLoading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-700 dark:hover:bg-teal-600"
                >
                  {closingLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cerrando turno...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Cerrar turno y cuadrar caja
                    </>
                  )}
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* Historial de turnos cerrados */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
          Historial de turnos cerrados ({closedShifts.length})
        </h3>
        {closedShifts.length === 0 ? (
          <div className="rounded-2xl bg-white p-6 text-center text-xs text-slate-500 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-800">
            Aún no hay turnos cerrados registrados.
          </div>
        ) : (
          <div className="space-y-2.5">
            {closedShifts.map((shift) => (
              <article
                key={shift.id}
                className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {shift.userName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatBogotaDateTime(shift.openedAt, timezone)} →{" "}
                      {shift.closedAt
                        ? formatBogotaTime(shift.closedAt, timezone)
                        : "—"}
                    </p>
                  </div>
                  <DifferenceBadge differenceCop={shift.differenceCop} />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800 sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      Esperado:{" "}
                    </span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formatCop(shift.expectedCashCop)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      Contado:{" "}
                    </span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formatCop(shift.countedCashCop)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      Recaudo total:{" "}
                    </span>
                    <strong className="text-teal-800 dark:text-teal-300">
                      {formatCop(shift.totalCollectedCop)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      Gastos:{" "}
                    </span>
                    <strong className="text-amber-700 dark:text-amber-400">
                      {formatCop(shift.totalExpensesCop)}
                    </strong>
                  </div>
                </div>
                {shift.notes && (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Nota: {shift.notes}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
