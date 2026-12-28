import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BotonImprimir } from "@/app/admin/qr";
import { EncabezadoDocumento } from "@/app/encabezado-documento";

const METODOS: Record<string, string> = { efectivo: "Efectivo", transferencia: "Transferencia", cheque: "Cheque", tarjeta: "Tarjeta", en_linea: "En línea", otro: "Otro" };

/** Recibo imprimible de un pago. Funciona para el administrador y para el residente de la unidad (las políticas de la base lo permiten). */
export async function Recibo({
  supabase,
  condominioId,
  condominio,
  folio,
  volver,
}: {
  supabase: SupabaseClient;
  condominioId: string;
  condominio: { nombre: string; logo_url: string | null };
  folio: string;
  volver: { href: string; texto: string };
}) {
  const { data: abono } = await supabase
    .from("abonos")
    .select("id, folio, fecha, monto, metodo, referencia, nota, cuota_id")
    .eq("condominio_id", condominioId)
    .eq("folio", folio)
    .order("fecha", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!abono) return <p className="p-6">No se encontró el recibo.</p>;
  const { data: cuota } = await supabase.from("cuotas").select("unidad, concepto, monto, recargo, monto_pagado").eq("id", abono.cuota_id).maybeSingle();
  const { data: unidad } = cuota ? await supabase.from("unidades").select("propietario").eq("condominio_id", condominioId).eq("numero", cuota.unidad).maybeSingle() : { data: null };
  const saldo = cuota ? Math.max(0, Number(cuota.monto) + Number(cuota.recargo) - Number(cuota.monto_pagado)) : 0;

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <a href={volver.href} className="inline-flex min-h-11 print:hidden items-center text-sm underline">
          ← {volver.texto}
        </a>
        <BotonImprimir className="min-h-11 touch-manipulation border-2 border-navy bg-surface px-4 text-sm font-extrabold active:brightness-95" />
      </div>
      <article className="papel rounded-xl border border-line p-6">
        <EncabezadoDocumento
          condominio={condominio}
          titulo="Recibo de pago"
          derecha={
            <>
              <p className="text-xs font-semibold text-mute">Folio</p>
              <p className="text-lg font-extrabold">{abono.folio}</p>
            </>
          }
        />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="font-semibold text-mute">Fecha del pago</dt>
          <dd>{fechaCorta(`${abono.fecha}T12:00:00`)}</dd>
          <dt className="font-semibold text-mute">Unidad</dt>
          <dd>{cuota?.unidad}</dd>
          {unidad?.propietario && (
            <>
              <dt className="font-semibold text-mute">Propietario</dt>
              <dd>{unidad.propietario}</dd>
            </>
          )}
          <dt className="font-semibold text-mute">Concepto</dt>
          <dd className="break-words">{cuota?.concepto}</dd>
          <dt className="font-semibold text-mute">Forma de pago</dt>
          <dd>
            {METODOS[abono.metodo] ?? abono.metodo}
            {abono.referencia ? ` · ref. ${abono.referencia}` : ""}
          </dd>
        </dl>
        <div className="mt-5 rounded-lg bg-track py-4 text-center">
          <p className="text-sm font-semibold text-mute">Cantidad recibida</p>
          <p className="text-3xl font-extrabold tabular-nums">{mxn(Number(abono.monto))}</p>
        </div>
        <p className="mt-3 text-sm text-mute">
          {saldo > 0.009 ? `Saldo pendiente de esta cuota: ${mxn(saldo)}.` : "Con este pago la cuota quedó liquidada."}
        </p>
        <p className="mt-6 text-xs text-mute">Comprobante generado por Condomia. No es un comprobante fiscal.</p>
      </article>
    </div>
  );
}
