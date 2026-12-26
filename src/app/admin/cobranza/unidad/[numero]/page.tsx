import Link from "next/link";
import { conVenceEfectivo, vencioSuMes } from "@/lib/cuotas";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { BotonImprimir } from "../../../estados-bancarios/firmas/imprimir";
import { Aviso, celda, Datos, Etiqueta, Tabla, Titulo } from "../../../ui";
import { FormularioPago } from "../../[id]/formulario-pago";
import { AccionesUnidad } from "./acciones-unidad";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Estado de cuenta · Unidad · Administración" };

const TIPO: Record<string, string> = { ordinaria: "Cuota ordinaria", extraordinaria: "Extraordinaria", fondo_reserva: "Fondo de reserva", otro: "Otro" };
const ESTADOS: [string, string][] = [
  ["abiertas", "Con saldo"],
  ["vencidas", "Vencidas"],
  ["pagadas", "Pagadas y parciales"],
  ["canceladas", "Canceladas"],
  ["todas", "Todas"],
];
const ORDENES: Record<string, string> = { vence: "Por vencimiento", concepto: "Por concepto", monto: "Por monto", saldo: "Por saldo", estado: "Por estado" };
const ESTADO_AVISO: Record<string, [string, "ambar" | "verde" | "rojo"]> = { pendiente: ["Por revisar", "ambar"], aprobado: ["Aprobado", "verde"], rechazado: ["Rechazado", "rojo"] };

type Cuota = { id: string; concepto: string; tipo: string; periodo: string | null; vence: string; monto: number; recargo: number; monto_pagado: number; estado: string };

export default async function EstadoDeCuenta({
  params,
  searchParams,
}: {
  params: Promise<{ numero: string }>;
  searchParams: Promise<{ ok?: string; error?: string; estado?: string; mes?: string; orden?: string }>;
}) {
  const { numero: crudo } = await params;
  const { ok, error, estado: estadoParam, mes: mesParam, orden: ordenParam } = await searchParams;
  const estado = ESTADOS.some(([k]) => k === estadoParam) ? estadoParam! : "abiertas";
  const mes = mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : "";
  const orden = ordenParam && ordenParam in ORDENES ? ordenParam : "vence";
  const numero = decodeURIComponent(crudo);
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const hoy = hoyISO();

  const [{ data: cuotasBase }, { data: unidad }, { data: favor }, { data: cuentasPago }, { data: avisos }] = await Promise.all([
    supabase.from("cuotas").select("*, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", numero).order("vence"),
    supabase.from("unidades").select("cuota_mensual, notas, propietario").eq("condominio_id", condominioId).eq("numero", numero).maybeSingle(),
    supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId).eq("unidad", numero),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).eq("recibe_pagos", true).order("nombre"),
    supabase.from("avisos_pago").select("id, monto, fecha, referencia, nota, comprobante, estado, motivo, abono_folio, creado_en").eq("condominio_id", condominioId).eq("unidad", numero).order("creado_en", { ascending: false }).limit(50),
  ]);
  const aFavor = (favor ?? []).reduce((t, x) => t + Number(x.monto) - Number(x.aplicado), 0);
  const todas = conVenceEfectivo(cuotasBase) as Cuota[];
  const cuotas = todas.filter((c) => c.estado !== "cancelada");
  const ids = cuotas.map((c) => c.id);
  const { data: abonos } = ids.length ? await supabase.from("abonos").select("*").in("cuota_id", ids).order("fecha") : { data: [] };

  const saldoDe = (c: Cuota) => (c.estado === "cancelada" ? 0 : Math.round((Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)) * 100) / 100);
  const vencida = (c: Cuota) => saldoDe(c) > 0.009 && c.vence < hoy;
  const facturado = cuotas.reduce((s, c) => s + Number(c.monto) + Number(c.recargo), 0);
  const pagado = cuotas.reduce((s, c) => s + Number(c.monto_pagado), 0);
  const porCobrar = cuotas.reduce((s, c) => s + Math.max(0, saldoDe(c)), 0);
  // En mora: lo que no se pagó antes de terminar su mes de pago.
  const enMora = cuotas.filter((c) => saldoDe(c) > 0.009 && vencioSuMes(c.vence, hoy)).reduce((s, c) => s + saldoDe(c), 0);
  const conceptoDe = new Map(cuotas.map((c) => [c.id, c.concepto]));

  // Filtros, como en Cobranza: estado, mes (periodo) y orden.
  const rango = (c: Cuota) => (c.estado === "cancelada" ? 4 : saldoDe(c) <= 0.009 ? 3 : vencida(c) ? 0 : Number(c.monto_pagado) > 0 ? 2 : 1);
  const visibles = todas
    .filter((c) => !mes || (c.periodo ?? "").startsWith(mes))
    .filter((c) => {
      if (estado === "vencidas") return vencida(c);
      if (estado === "pagadas") return c.estado !== "cancelada" && Number(c.monto_pagado) > 0;
      if (estado === "canceladas") return c.estado === "cancelada";
      if (estado === "todas") return true;
      return c.estado !== "cancelada" && saldoDe(c) > 0.009;
    })
    .sort((a, b) =>
      orden === "concepto" ? a.concepto.localeCompare(b.concepto, "es") : orden === "monto" ? Number(b.monto) - Number(a.monto) : orden === "saldo" ? saldoDe(b) - saldoDe(a) : orden === "estado" ? rango(a) - rango(b) : a.vence.localeCompare(b.vence),
    );
  const base = `/admin/cobranza/unidad/${encodeURIComponent(numero)}`;
  const enlace = (e: string) => {
    const q = new URLSearchParams();
    if (e !== "abiertas") q.set("estado", e);
    if (mes) q.set("mes", mes);
    if (orden !== "vence") q.set("orden", orden);
    return q.size ? `${base}?${q}` : base;
  };

  // Comprobantes de los avisos: enlaces temporales de 1 hora
  const comprobantes = new Map<string, string>();
  for (const a of avisos ?? []) {
    if (!a.comprobante) continue;
    const { data } = await supabase.storage.from("evidencias").createSignedUrl(a.comprobante, 3600);
    if (data?.signedUrl) comprobantes.set(a.id, data.signedUrl);
  }
  const avisosPendientes = (avisos ?? []).filter((a) => a.estado === "pendiente").length;

  return (
    <div className="estado-cuenta">
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <BotonImprimir>Imprimir o guardar PDF</BotonImprimir>
      </div>

      {condominio.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={condominio.logo_url} alt="" className="mb-2 max-h-16 max-w-[220px] object-contain" />
      )}
      <p className="text-sm font-semibold text-orange-dark">{condominio.nombre}</p>
      <Titulo>Estado de cuenta · Unidad {numero}</Titulo>
      <p className="mb-4 text-sm text-mute">
        Al {fechaCorta(`${hoy}T12:00:00`)}
        {unidad?.propietario ? ` · ${unidad.propietario}` : ""}
        {unidad ? ` · Cuota mensual ${mxn(Number(unidad.cuota_mensual))}` : ""}
      </p>
      <Aviso ok={ok} error={error} />
      <AccionesUnidad numero={numero} volver={base} hoy={hoy} cuentasPago={cuentasPago ?? []} abierto={!!error} />

      <div className="print:hidden">
        <Datos
          datos={[
            ["Por cobrar", mxn(porCobrar)],
            ["Cobrado", mxn(pagado)],
            ["En mora", mxn(enMora), enMora > 0.009 ? "text-red" : ""],
            ["Saldo a favor", mxn(Math.max(0, aFavor))],
          ]}
        />
      </div>
      <div className="hidden print:block">
        <Datos
          className="sm:grid-cols-4"
          sombra={false}
          datos={[
            ["Facturado", mxn(facturado)],
            ["Pagado", mxn(pagado)],
            ["Saldo", mxn(facturado - pagado)],
            ["Vencido", mxn(enMora)],
          ]}
        />
      </div>

      <section aria-labelledby="cargos" className="mb-8 print:hidden">
        <h2 id="cargos" className="sr-only">Cargos de la unidad</h2>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {ESTADOS.map(([k, texto]) => (
            <Link
              key={k}
              href={enlace(k)}
              aria-current={estado === k ? "page" : undefined}
              className={`flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold ${estado === k ? "bg-green text-tinta-fija" : "bg-surface"}`}
            >
              {texto}
            </Link>
          ))}
          {/* La unidad se cambia en Cobranza, que abre el estado de cuenta de la unidad escrita. */}
          <form action="/admin/cobranza" className="ml-auto flex flex-wrap items-center gap-2">
            {estado !== "abiertas" && <input type="hidden" name="estado" value={estado} />}
            <input name="mes" type="month" defaultValue={mes} aria-label="Filtrar por mes" className="min-h-11 border-2 border-navy bg-bg px-2" />
            <input name="unidad" defaultValue={numero} required placeholder="Unidad" aria-label="Ver el estado de cuenta de la unidad" className="min-h-11 w-28 border-2 border-navy bg-bg px-2" />
            <select name="orden" defaultValue={orden} aria-label="Ordenar" className="min-h-11 border-2 border-navy bg-bg px-2">
              {Object.entries(ORDENES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold">Filtrar</button>
          </form>
        </div>

        {visibles.length ? (
          <ul className="divide-y divide-line overflow-hidden border-2 border-navy bg-surface">
            {visibles.map((c) => {
              const s = saldoDe(c);
              const parcial = Number(c.monto_pagado) > 0;
              const abierta = c.estado !== "cancelada" && s > 0.009;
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
                    <p className="font-extrabold"><span className="text-sm font-normal text-mute sm:hidden">Saldo </span>{mxn(Math.max(0, s))}</p>
                    <div>
                      {c.estado === "cancelada" ? (
                        <Etiqueta tono="gris">Cancelada</Etiqueta>
                      ) : s <= 0.009 ? (
                        <Etiqueta tono="verde">Pagada</Etiqueta>
                      ) : vencida(c) ? (
                        <Etiqueta tono="rojo">Vencida</Etiqueta>
                      ) : parcial ? (
                        <Etiqueta tono="azul">Pago parcial</Etiqueta>
                      ) : (
                        <Etiqueta tono="ambar">Pendiente</Etiqueta>
                      )}
                    </div>
                  </div>
                  {abierta && (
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
                        volver={base}
                        className="mt-3"
                      />
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-2 border-navy bg-surface p-4 text-mute">{estado === "abiertas" && !mes ? `La unidad ${numero} no tiene saldo pendiente.` : "No hay cargos con este filtro."}</p>
        )}
      </section>

      <section aria-labelledby="avisos" className="mb-8 print:hidden">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="avisos" className="text-xl">
            Avisos de pago{avisosPendientes ? ` · ${avisosPendientes} por revisar` : ""}
          </h2>
          {avisosPendientes > 0 && (
            <Link href="/admin/cobranza/avisos" className="inline-flex min-h-11 items-center border-2 border-navy bg-green px-3 text-sm font-extrabold text-tinta-fija">
              Revisar avisos
            </Link>
          )}
        </div>
        {avisos?.length ? (
          <ul className="divide-y divide-line border-2 border-navy bg-surface">
            {avisos.map((a) => {
              const [texto, tono] = ESTADO_AVISO[a.estado] ?? [a.estado, "ambar"];
              return (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-extrabold">
                      {mxn(Number(a.monto))} · transferencia del {fechaCorta(`${a.fecha}T12:00:00`)}
                    </p>
                    <p className="text-sm text-mute">
                      Avisado el {fechaCorta(a.creado_en)}
                      {a.referencia ? ` · ref. ${a.referencia}` : ""}
                      {a.abono_folio ? ` · folio ${a.abono_folio}` : ""}
                      {a.estado === "rechazado" && a.motivo ? ` · ${a.motivo}` : ""}
                    </p>
                    {a.nota && <p className="mt-1 break-words text-sm">«{a.nota}»</p>}
                    {comprobantes.get(a.id) && (
                      <a href={comprobantes.get(a.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold underline">
                        Ver comprobante
                      </a>
                    )}
                  </div>
                  <Etiqueta tono={tono}>{texto}</Etiqueta>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-2 border-navy bg-surface p-4 text-mute">La unidad {numero} no ha enviado avisos de pago.</p>
        )}
      </section>

      {/* Versión para imprimir o guardar en PDF: todas las cuotas vigentes. */}
      <div className="hidden print:block">
        <h2 className="mb-3 text-xl">Cuotas</h2>
        <Tabla columnas={["Concepto", "Vence", "Monto", "Recargo", "Pagado", "Saldo", "Estado"]} vacio="Esta unidad no tiene cuotas.">
          {cuotas.map((c) => {
            const s = saldoDe(c);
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
      </div>

      <h2 className="mb-3 mt-8 text-xl">Pagos</h2>
      <Tabla columnas={["Folio", "Fecha", "Concepto", "Monto", "Método"]} vacio="Aún no hay pagos.">
        {(abonos ?? []).map((a) => (
          <tr key={a.id}>
            <FilaCorta titulo={conceptoDe.get(a.cuota_id) ?? "Pago"} detalle={`${fechaCorta(`${a.fecha}T12:00:00`)} · folio ${a.folio}`} valor={mxn(Number(a.monto))} />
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
