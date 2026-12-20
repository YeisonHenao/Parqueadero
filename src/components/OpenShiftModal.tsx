"use client";

import { useState } from "react";
import { AlertCircle, Loader2, PlusCircle, Wallet, X } from "lucide-react";
import { CopInput } from "@/components/CopInput";
import { formatCop } from "@/domain/currency";

interface OpenShiftModalProps {
  open: boolean;
  onClose: () => void;
  onOpened: (openingCashCop: number) => void;
}

const OPENING_CHIPS = [0, 20000, 50000, 100000];

export function OpenShiftModal({
  open,
  onClose,
  onOpened,
}: OpenShiftModalProps) {
  const [openingCashCop, setOpeningCashCop] = useState<number>(50000);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingCashCop,
          notes: notes.trim() || null,
        }),
      });
      const data = await response.json().catch(() => null);

      if (response.status === 409) {
        // Ya tenía un turno abierto (ej. en otra pestaña) — sincronizamos sin error
        setNotes("");
        onOpened(openingCashCop);
        return;
      }

      if (!response.ok) {
        setError(data?.error ?? "No fue posible abrir el turno.");
        return;
      }

      setNotes("");
      onOpened(openingCashCop);
    } catch {
      setError("Error de conexión al abrir el turno.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Abrir turno de caja"
    >
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 sm:max-w-sm sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Abrir turno de caja
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sin salir del patio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="modalOpeningCashCop"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Base inicial en efectivo (COP)
            </label>
            <CopInput
              id="modalOpeningCashCop"
              value={openingCashCop}
              onValueChange={(val) => setOpeningCashCop(val ?? 0)}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {OPENING_CHIPS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setOpeningCashCop(amt)}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-teal-50 hover:text-teal-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-teal-500/20 dark:hover:text-teal-300"
                >
                  {formatCop(amt)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="modalOpeningNotes"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Nota de apertura (opcional)
            </label>
            <input
              id="modalOpeningNotes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Turno mañana / noche"
              maxLength={200}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              Abrir turno
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
