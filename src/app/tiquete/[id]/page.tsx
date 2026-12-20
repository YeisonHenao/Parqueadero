import { notFound } from "next/navigation";
import { requireActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCop } from "@/domain/currency";
import { formatDuration } from "@/domain/tariffs/calculateFee";
import {
  PAYMENT_METHOD_LABELS,
  VEHICLE_LABELS,
  buildEntryWhatsAppMessage,
  buildExitWhatsAppMessage,
  buildWhatsAppUrl,
  formatBogotaDateTime,
  formatTicketNumber,
} from "@/domain/tickets";
import { PrintReceiptActions } from "@/components/PrintReceiptActions";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { parking } = await requireActiveSession({
    allowRoles: ["OWNER", "ATTENDANT"],
  });

  if (!parking) return null;

  const { id } = await params;
  const session = await prisma.parkingSession.findFirst({
    where: {
      id,
      parkingId: parking.id,
    },
    include: {
      payments: {
        select: { method: true, amountCop: true },
        take: 1,
      },
      entryUser: { select: { name: true } },
      exitUser: { select: { name: true } },
      subscription: { select: { customerPhone: true, endDate: true, status: true } },
    },
  });

  if (!session) {
    notFound();
  }

  const totalMinutes =
    session.exitAt !== null
      ? Math.max(
          0,
          Math.ceil(
            (session.exitAt.getTime() - session.entryAt.getTime()) / 60_000
          )
        )
      : 0;

  const paymentMethod = session.payments[0]?.method ?? "CASH";
  const hasSubscription =
    session.subscription !== null &&
    session.subscription.status === "ACTIVE" &&
    session.subscription.endDate >= session.entryAt;

  const whatsappMessage =
    session.status === "COMPLETED" && session.exitAt
      ? buildExitWhatsAppMessage({
          parkingName: parking.name,
          ticketNumber: session.ticketNumber,
          plate: session.plate,
          vehicleType: session.vehicleType,
          entryAt: session.entryAt,
          exitAt: session.exitAt,
          totalMinutes,
          subtotalCop: session.calculatedAmountCop ?? session.finalAmountCop ?? 0,
          discountCop: session.discountCop,
          finalAmountCop: session.finalAmountCop ?? 0,
          method: paymentMethod,
          ticketFooter: parking.ticketFooter,
          timezone: parking.timezone,
        })
      : buildEntryWhatsAppMessage({
          parkingName: parking.name,
          ticketNumber: session.ticketNumber,
          plate: session.plate,
          vehicleType: session.vehicleType,
          entryAt: session.entryAt,
          leftKeys: session.leftKeys,
          helmetsCount: session.helmetsCount,
          notes: session.notes,
          hasSubscription,
          ticketFooter: parking.ticketFooter,
          timezone: parking.timezone,
        });

  const whatsappUrl = buildWhatsAppUrl(
    whatsappMessage,
    session.subscription?.customerPhone
  );

  const headingLabel =
    session.status === "COMPLETED"
      ? "RECIBO DE PAGO"
      : session.status === "VOIDED"
        ? "TIQUETE ANULADO"
        : "TIQUETE DE INGRESO";

  return (
    <main className="flex min-h-screen flex-col items-center justify-start bg-slate-100 px-4 py-8 dark:bg-slate-950 print:min-h-0 print:bg-white print:p-0">
      <article className="w-full max-w-[240px] rounded-xl bg-white p-4 font-mono text-[11px] leading-snug text-black shadow-sm ring-1 ring-slate-200 print:max-w-none print:rounded-none print:p-1 print:shadow-none print:ring-0">
        {/* Encabezado */}
        <header className="text-center">
          <h1 className="text-sm font-bold uppercase tracking-tight">
            {parking.name}
          </h1>
          {parking.address && <p>{parking.address}</p>}
          {parking.city && <p>{parking.city}</p>}
          {parking.phone && <p>Tel: {parking.phone}</p>}
        </header>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="text-center">
          <p className="font-bold tracking-wide">{headingLabel}</p>
          <p className="text-xs font-bold">
            {formatTicketNumber(session.ticketNumber)}
          </p>
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        {/* Placa destacada */}
        <div className="my-2 text-center">
          <p className="text-[10px] uppercase">
            {VEHICLE_LABELS[session.vehicleType]}
          </p>
          <p className="text-xl font-black tracking-widest">
            {session.plate ?? "SIN PLACA"}
          </p>
          {hasSubscription && (
            <p className="mt-0.5 text-[10px] font-bold">
              [MENSUALIDAD VIGENTE]
            </p>
          )}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        {/* Detalles */}
        <dl className="space-y-1">
          <div className="flex justify-between gap-2">
            <dt>Ingreso:</dt>
            <dd className="text-right font-semibold">
              {formatBogotaDateTime(session.entryAt, parking.timezone)}
            </dd>
          </div>
          {session.exitAt && (
            <div className="flex justify-between gap-2">
              <dt>Salida:</dt>
              <dd className="text-right font-semibold">
                {formatBogotaDateTime(session.exitAt, parking.timezone)}
              </dd>
            </div>
          )}
          {session.status === "COMPLETED" && (
            <div className="flex justify-between gap-2">
              <dt>Tiempo:</dt>
              <dd className="text-right font-semibold">
                {formatDuration(totalMinutes)}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <dt>Atiende:</dt>
            <dd className="text-right truncate">{session.entryUser.name}</dd>
          </div>
          {session.leftKeys && (
            <div className="flex justify-between gap-2">
              <dt>Llaves:</dt>
              <dd className="font-bold">SI (en custodia)</dd>
            </div>
          )}
          {session.helmetsCount > 0 && (
            <div className="flex justify-between gap-2">
              <dt>Cascos:</dt>
              <dd className="font-bold">{session.helmetsCount}</dd>
            </div>
          )}
          {session.notes && (
            <div className="pt-0.5">
              <dt className="font-semibold">Nota:</dt>
              <dd>{session.notes}</dd>
            </div>
          )}
        </dl>

        {/* Totales si ya salió */}
        {session.status === "COMPLETED" && (
          <>
            <div className="my-2 border-t border-dashed border-black" />
            <div className="space-y-1">
              {session.discountCop > 0 && (
                <>
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>{formatCop(session.calculatedAmountCop ?? 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Descuento:</span>
                    <span>-{formatCop(session.discountCop)}</span>
                  </div>
                </>
              )}
              <div className="flex items-baseline justify-between text-sm font-black">
                <span>TOTAL:</span>
                <span>{formatCop(session.finalAmountCop ?? 0)}</span>
              </div>
              <div className="flex justify-between text-[10px]">
                <span>Pago:</span>
                <span className="font-semibold">
                  {(session.finalAmountCop ?? 0) === 0
                    ? "Sin cobro"
                    : PAYMENT_METHOD_LABELS[paymentMethod]}
                </span>
              </div>
            </div>
          </>
        )}

        {session.status === "VOIDED" && session.voidOrDiscountReason && (
          <>
            <div className="my-2 border-t border-dashed border-black" />
            <p className="font-semibold">Motivo anulación:</p>
            <p>{session.voidOrDiscountReason}</p>
          </>
        )}

        {parking.ticketFooter && (
          <>
            <div className="my-2 border-t border-dashed border-black" />
            <p className="text-center text-[9px] leading-tight">
              {parking.ticketFooter}
            </p>
          </>
        )}

        <p className="mt-2 text-center text-[9px]">
          ParqueoBarrio · Gracias por su visita
        </p>
      </article>

      <PrintReceiptActions whatsappUrl={whatsappUrl} />
    </main>
  );
}
