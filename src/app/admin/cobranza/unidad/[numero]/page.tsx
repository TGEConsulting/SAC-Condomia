import Link from "next/link";
import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { celda, Etiqueta, Tabla, Titulo } from "../../../ui";

export default async function EstadoDeCuenta({ params }: { params: Promise<{ numero: string }> }) {
  const { numero: crudo } = await params;
  const numero = decodeURIComponent(crudo);
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const hoy = hoyISO();

  const [{ data: cuotasBase }, { data: unidad }] = await Promise.all([
    supabase.from("cuotas").select("*, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", numero).neq("estado", "cancelada").order("vence"),
    supabase.from("unidades").select("cuota_mensual, notas").eq("condominio_id", condominioId).eq("numero", numero).maybeSingle(),
  ]);
  const cuotas = conVenceEfectivo(cuotasBase);
  const ids = cuotas.map((c) => c.id);
  const { data: abonos } = ids.length
    ? await supabase.from("abonos").select("*").in("cuota_id", ids).order("fecha")
    : { data: [] };

  const facturado = (cuotas ?? []).reduce((s, c) => s + Number(c.monto) + Number(c.recargo), 0);
  const pagado = (cuotas ?? []).reduce((s, c) => s + Number(c.monto_pagado), 0);
  const saldo = facturado - pagado;
  const vencido = (cuotas ?? []).filter((c) => Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado) > 0.009 && c.vence < hoy)
    .reduce((s, c) => s + Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado), 0);
  const conceptoDe = new Map((cuotas ?? []).map((c) => [c.id, c.concepto]));

  return (
    <div className="estado-cuenta">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/admin/cobranza" className="inline-flex min-h-11 items-center text-sm underline">
          ← Cobranza
        </Link>
        <p className="text-sm text-mute">Para imprimir o guardar como PDF usa Imprimir del navegador (Ctrl + P).</p>
      </div>

      {condominio.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={condominio.logo_url} alt="" className="mb-2 max-h-16 max-w-[220px] object-contain" />
      )}
      <p className="text-sm font-semibold text-orange-dark">{condominio.nombre}</p>
      <Titulo>Estado de cuenta · Unidad {numero}</Titulo>
      <p className="mb-4 text-sm text-mute">Al {fechaCorta(`${hoy}T12:00:00`)}{unidad ? ` · Cuota mensual ${mxn(Number(unidad.cuota_mensual))}` : ""}</p>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        {[
          ["Facturado", mxn(facturado)],
          ["Pagado", mxn(pagado)],
          ["Saldo", mxn(saldo)],
          ["Vencido", mxn(vencido)],
        ].map(([e, v]) => (
          <div key={e} className="border-2 border-navy bg-surface p-4">
            <p className="text-sm font-semibold text-mute">{e}</p>
            <p className="text-2xl font-extrabold">{v}</p>
          </div>
        ))}
      </div>

      <h2 className="mb-3 text-xl">Cuotas</h2>
      <Tabla columnas={["Concepto", "Vence", "Monto", "Recargo", "Pagado", "Saldo", "Estado"]} vacio="Esta unidad no tiene cuotas.">
        {(cuotas ?? []).map((c) => {
          const s = Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
          return (
            <tr key={c.id}>
              <td className={celda}>{c.concepto}</td>
              <td className={celda}>{fechaCorta(`${c.vence}T12:00:00`)}</td>
              <td className={celda}>{mxn(Number(c.monto))}</td>
              <td className={celda}>{Number(c.recargo) ? mxn(Number(c.recargo)) : "—"}</td>
              <td className={celda}>{mxn(Number(c.monto_pagado))}</td>
              <td className={`${celda} font-extrabold`}>{mxn(Math.max(0, s))}</td>
              <td className={celda}>
                {s <= 0.009 ? <Etiqueta tono="verde">Pagada</Etiqueta> : c.vence < hoy ? <Etiqueta tono="rojo">Vencida</Etiqueta> : <Etiqueta tono="ambar">Pendiente</Etiqueta>}
              </td>
            </tr>
          );
        })}
      </Tabla>

      <h2 className="mb-3 mt-8 text-xl">Pagos</h2>
      <Tabla columnas={["Folio", "Fecha", "Concepto", "Monto", "Método"]} vacio="Aún no hay pagos.">
        {(abonos ?? []).map((a) => (
          <tr key={a.id}>
            <td className={`${celda} font-mono`}>{a.folio}</td>
            <td className={celda}>{fechaCorta(`${a.fecha}T12:00:00`)}</td>
            <td className={celda}>{conceptoDe.get(a.cuota_id)}</td>
            <td className={`${celda} font-extrabold`}>{mxn(Number(a.monto))}</td>
            <td className={`${celda} capitalize`}>{String(a.metodo).replace("_", " ")}</td>
          </tr>
        ))}
      </Tabla>
    </div>
  );
}
