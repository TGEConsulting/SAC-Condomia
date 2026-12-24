import Link from "next/link";
import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { BotonImprimir } from "../../../estados-bancarios/firmas/imprimir";
import { Aviso, celda, Datos, Etiqueta, Tabla, Titulo } from "../../../ui";
import { FormularioPago } from "../../[id]/formulario-pago";

export const metadata = { title: "Estado de cuenta · Unidad · Administración" };

const TIPO: Record<string, string> = { ordinaria: "Cuota ordinaria", extraordinaria: "Extraordinaria", fondo_reserva: "Fondo de reserva", otro: "Otro" };

export default async function EstadoDeCuenta({ params, searchParams }: { params: Promise<{ numero: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { numero: crudo } = await params;
  const { ok, error } = await searchParams;
  const numero = decodeURIComponent(crudo);
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const hoy = hoyISO();

  const [{ data: cuotasBase }, { data: unidad }, { data: favor }, { data: cuentasPago }] = await Promise.all([
    supabase.from("cuotas").select("*, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", numero).neq("estado", "cancelada").order("vence"),
    supabase.from("unidades").select("cuota_mensual, notas").eq("condominio_id", condominioId).eq("numero", numero).maybeSingle(),
    supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId).eq("unidad", numero),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).eq("recibe_pagos", true).order("nombre"),
  ]);
  const aFavor = (favor ?? []).reduce((t, x) => t + Number(x.monto) - Number(x.aplicado), 0);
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
  // Cargos con saldo, como en Cobranza con el filtro «Con saldo»: cada uno se cobra aquí mismo.
  const saldoDe = (c: { monto: unknown; recargo: unknown; monto_pagado: unknown }) => Math.round((Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)) * 100) / 100;
  const conSaldo = (cuotas ?? []).filter((c) => saldoDe(c) > 0.009);
  const volver = `/admin/cobranza/unidad/${encodeURIComponent(numero)}`;
  const conceptoDe = new Map((cuotas ?? []).map((c) => [c.id, c.concepto]));

  return (
    <div className="estado-cuenta">
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <Link href="/admin/cobranza" className="inline-flex min-h-11 items-center text-sm underline">
          ← Cobranza
        </Link>
        <BotonImprimir>Imprimir o guardar PDF</BotonImprimir>
      </div>

      {condominio.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={condominio.logo_url} alt="" className="mb-2 max-h-16 max-w-[220px] object-contain" />
      )}
      <p className="text-sm font-semibold text-orange-dark">{condominio.nombre}</p>
      <Titulo>Estado de cuenta · Unidad {numero}</Titulo>
      <p className="mb-4 text-sm text-mute">Al {fechaCorta(`${hoy}T12:00:00`)}{unidad ? ` · Cuota mensual ${mxn(Number(unidad.cuota_mensual))}` : ""}</p>

      <Datos
        className="sm:grid-cols-4"
        sombra={false}
        datos={[
          ["Facturado", mxn(facturado)],
          ["Pagado", mxn(pagado)],
          ["Saldo", mxn(saldo)],
          ["Vencido", mxn(vencido), vencido > 0.009 ? "text-red" : ""],
        ]}
      />

      <Aviso ok={ok} error={error} />
      <section aria-labelledby="por-cobrar" className="mb-8 print:hidden">
        <h2 id="por-cobrar" className="mb-3 text-xl">Por cobrar</h2>
        {conSaldo.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {conSaldo.map((c) => {
              const s = saldoDe(c);
              const vencida = c.vence < hoy;
              const parcial = Number(c.monto_pagado) > 0;
              return (
                <li key={c.id} className="p-4">
                  <div className="grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))_auto] sm:items-center">
                    <div className="min-w-0">
                      <Link href={`/admin/cobranza/${c.id}`} className="break-words font-semibold underline-offset-2 hover:underline">{c.concepto}</Link>
                      <p className="text-xs text-mute">{TIPO[c.tipo] ?? c.tipo}</p>
                    </div>
                    <p className="text-sm"><span className="text-mute sm:hidden">Vence </span>{fechaCorta(`${c.vence}T12:00:00`)}</p>
                    <p className="text-sm"><span className="text-mute sm:hidden">Monto </span>{mxn(Number(c.monto))}</p>
                    <p className="text-sm"><span className="text-mute sm:hidden">Recargo </span>{Number(c.recargo) ? mxn(Number(c.recargo)) : "—"}</p>
                    <p className="text-sm"><span className="text-mute sm:hidden">Pagado </span>{parcial ? mxn(Number(c.monto_pagado)) : "—"}</p>
                    <p className="font-extrabold"><span className="text-sm font-normal text-mute sm:hidden">Saldo </span>{mxn(s)}</p>
                    <div>{vencida ? <Etiqueta tono="rojo">Vencida</Etiqueta> : parcial ? <Etiqueta tono="azul">Pago parcial</Etiqueta> : <Etiqueta tono="ambar">Pendiente</Etiqueta>}</div>
                  </div>
                  <details className="group mt-3">
                    <summary className="inline-flex min-h-11 cursor-pointer touch-manipulation list-none items-center rounded-lg border-2 border-navy px-4 text-sm font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue group-open:bg-green group-open:text-tinta-fija">
                      <span className="group-open:hidden">Cobrar<span className="sr-only">: {c.concepto}</span></span>
                      <span className="hidden group-open:inline">Cerrar</span>
                    </summary>
                    <FormularioPago
                      cuotaId={c.id}
                      monto={Number(c.monto)}
                      pagado={Number(c.monto_pagado)}
                      recargo={Number(c.recargo)}
                      aFavor={aFavor}
                      cuentasPago={cuentasPago ?? []}
                      volver={volver}
                      className="mt-3"
                    />
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-4 text-mute">La unidad {numero} no tiene saldo pendiente.</p>
        )}
      </section>

      <h2 className="mb-3 text-xl">Cuotas</h2>
      <Tabla columnas={["Concepto", "Vence", "Monto", "Recargo", "Pagado", "Saldo", "Estado"]} vacio="Esta unidad no tiene cuotas.">
        {(cuotas ?? []).map((c) => {
          const s = Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
          return (
            <tr key={c.id}>
              <td className={celda}>{c.concepto}</td>
              <td className={celda}>{fechaCorta(`${c.vence}T12:00:00`)}</td>
              <td className={celda}>{mxn(Number(c.monto))}</td>
              <td className={`${celda} ${Number(c.recargo) ? "" : "vacia-en-caja"}`}>{Number(c.recargo) ? mxn(Number(c.recargo)) : "—"}</td>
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
