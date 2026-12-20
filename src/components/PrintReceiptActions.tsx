"use client";

import Link from "next/link";
import { ArrowLeft, MessageCircle, Printer } from "lucide-react";

interface PrintReceiptActionsProps {
  whatsappUrl: string;
}

export function PrintReceiptActions({ whatsappUrl }: PrintReceiptActionsProps) {
  return (
    <div className="mt-5 flex w-full max-w-[280px] flex-col gap-2.5 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
      >
        <Printer className="h-4 w-4" />
        Imprimir tirilla 58mm
      </button>

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
      >
        <MessageCircle className="h-4 w-4" />
        Enviar por WhatsApp
      </a>

      <Link
        href="/app"
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al patio
      </Link>
    </div>
  );
}
