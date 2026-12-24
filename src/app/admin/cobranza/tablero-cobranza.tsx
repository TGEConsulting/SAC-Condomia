import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { conVenceEfectivo } from "@/lib/cuotas";
import { MESES_LARGO as MESES, mxn } from "@/lib/finanzas";
import { BuscadorTabla } from "../componentes";
import { celda, Datos, Etiqueta, Tabla } from "../ui";

type C = { unidad: string; vence: string; monto: number; recargo: number; monto_pagado: number; estado: string };
type Bloqueo = { unidad: string; propietario: string | null; saldo_morosidad: number; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean };

const pct = (a: number, b: number) => (b > 0.009 ? `${((a / b) * 100).toFixed(1)}%` : "—");
const facturadoDe = (c: C) => Number(c.monto) + Number(c.recargo);
const saldoDe = (c: C) => Math.max(0, Math.round((facturadoDe(c) - Number(c.monto_pagado)) * 100) / 100);
const porNumero = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

/** Resumen de cuotas: lo facturado, cobrado, por cobrar y en mora de una lista. */
function resumen(lista: C[], hoy: string) {
  const facturado = lista.reduce((s, c) => s + facturadoDe(c), 0);
  const cobrado = lista.reduce((s, c) => s + Number(c.monto_pagado), 0);
  const porCobrar = lista.reduce((s, c) => s + saldoDe(c), 0);
  const vencidas = lista.filter((c) => c.vence < hoy);
  const enMora = vencidas.reduce((s, c) => s + saldoDe(c), 0);
  const facturadoVencido = vencidas.reduce((s, c) => s + facturadoDe(c), 0);
  return { facturado, cobrado, porCobrar, enMora, facturadoVencido };
}

/** Tablero de la sección Cobranza: indicadores del año, comparativo mes por mes, unidades bloqueadas y resumen por unidad. */
export async function TableroCobranza({ supabase, condominioId, anio, hoy }: { supabase: SupabaseClient; condominioId: string; anio: string; hoy: string }) {
  // Supabase entrega como máximo 1,000 filas por consulta: las cuotas se traen por páginas para no cortar el tablero.
  const traerCuotas = async () => {
    const filas: (C & { vence_efectiva?: string | null })[] = [];
    for (let desde = 0; desde < 50000; desde += 1000) {
      const { data, error } = await supabase.from("cuotas").select("id, unidad, vence, vence_efectiva, monto, recargo, monto_pagado, estado").eq("condominio_id", condominioId).neq("estado", "cancelada").order("id").range(desde, desde + 999);
      if (error) throw new Error(`No se pudieron leer las cuotas: ${error.message}`);
      filas.push(...((data ?? []) as (C & { vence_efectiva?: string | null })[]));
      if (!data || data.length < 1000) break;
    }
    return filas;
  };
  const [cuotasBase, { data: unidades }, { data: favor }, { data: bloqueos }, { count: avisosPendientes }] = await Promise.all([
    traerCuotas(),
    supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId).eq("activa", true),
    supabase.from("saldos_favor").select("unidad, monto, aplicado").eq("condominio_id", condominioId),
    supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId }),
    supabase.from("avisos_pago").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
  ]);
  const cuotas = conVenceEfectivo(cuotasBase) as C[];
  const delAnio = cuotas.filter((c) => c.vence.startsWith(anio));
  const anioPrevio = String(Number(anio) - 1);
  const delPrevio = cuotas.filter((c) => c.vence.startsWith(anioPrevio));
  const r = resumen(delAnio, hoy);
  const total = resumen(cuotas, hoy);

  const favorDe = new Map<string, number>();
  for (const f of favor ?? []) favorDe.set(f.unidad, (favorDe.get(f.unidad) ?? 0) + Number(f.monto) - Number(f.aplicado));
  const aFavor = [...favorDe.values()].reduce((s, v) => s + Math.max(0, v), 0);

  const bloqueadas = ((bloqueos ?? []) as Bloqueo[]).filter((b) => b.por_morosidad || b.por_fondo).sort((a, b) => porNumero(a.unidad, b.unidad));
  const bloqueoDe = new Map(bloqueadas.map((b) => [b.unidad, b]));

  const anios = [...new Set([...cuotas.map((c) => c.vence.slice(0, 4)), hoy.slice(0, 4)])].filter((a) => /^\d{4}$/.test(a)).sort().reverse();

  // Comparativo mensual del año (cuotas por su mes de vencimiento)
  const meses = MESES.map((nombre, i) => {
    const clave = `${anio}-${String(i + 1).padStart(2, "0")}`;
    const m = resumen(delAnio.filter((c) => c.vence.startsWith(clave)), hoy);
    const previo = delPrevio.filter((c) => c.vence.slice(5, 7) === clave.slice(5, 7)).reduce((s, c) => s + Number(c.monto_pagado), 0);
    return { nombre, ...m, previo };
  });
  const previoTotal = meses.reduce((s, m) => s + m.previo, 0);
  const mesesConCobro = meses.filter((m) => m.cobrado > 0.009).length;

  // Resumen por unidad: el año elegido y el saldo acumulado de todos los años
  const numeros = [...new Set([...(unidades ?? []).map((u) => u.numero as string), ...cuotas.map((c) => c.unidad)])].sort(porNumero);
  const propietario = new Map((unidades ?? []).map((u) => [u.numero as string, u.propietario as string | null]));
  const porUnidad = numeros.map((u) => {
    const anioU = resumen(delAnio.filter((c) => c.unidad === u), hoy);
    const todo = resumen(cuotas.filter((c) => c.unidad === u), hoy);
    return { unidad: u, facturado: anioU.facturado, cobrado: anioU.cobrado, saldo: todo.porCobrar, mora: todo.enMora, favor: Math.max(0, favorDe.get(u) ?? 0), bloqueo: bloqueoDe.get(u) };
  });
  const alCorriente = porUnidad.filter((u) => u.mora <= 0.009).length;
  const enMoraU = porUnidad.filter((u) => u.mora > 0.009).length;

  const indicadores: [string, string, string][] = [
    ["Facturado", mxn(r.facturado), mxn(total.facturado)],
    ["Cobrado", mxn(r.cobrado), mxn(total.cobrado)],
    ["Por cobrar", mxn(r.porCobrar), mxn(total.porCobrar)],
    ["En mora (vencido sin pagar)", mxn(r.enMora), mxn(total.enMora)],
    ["Porcentaje de cobranza (cobrado ÷ facturado)", pct(r.cobrado, r.facturado), pct(total.cobrado, total.facturado)],
    ["Índice de morosidad (en mora ÷ facturado vencido)", pct(r.enMora, r.facturadoVencido), pct(total.enMora, total.facturadoVencido)],
    ["Cobrado promedio por mes", mesesConCobro ? mxn(r.cobrado / mesesConCobro) : "—", "—"],
    ["Unidades al corriente (sin adeudo vencido)", "—", `${alCorriente} de ${porUnidad.length}`],
    ["Unidades con adeudo vencido", "—", String(enMoraU)],
    ["Unidades bloqueadas", "—", String(bloqueadas.length)],
    ["Saldos a favor", "—", mxn(aFavor)],
    ["Avisos de pago por revisar", "—", String(avisosPendientes ?? 0)],
  ];

  return (
    <section aria-labelledby="tablero" className="mb-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tablero" className="text-2xl">Tablero de cobranza {anio}</h2>
        <nav aria-label="Año" className="flex flex-wrap gap-2">
          {anios.map((a) => (
            <Link
              key={a}
              href={a === hoy.slice(0, 4) ? "/admin/cobranza" : `/admin/cobranza?anio=${a}`}
              aria-current={a === anio ? "page" : undefined}
              className={`flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold ${a === anio ? "bg-green text-tinta-fija" : "bg-surface"}`}
            >
              {a}
            </Link>
          ))}
        </nav>
      </div>

      <Datos
        datos={[
          ["Por cobrar", mxn(r.porCobrar)],
          ["Cobrado", mxn(r.cobrado)],
          ["En mora", mxn(r.enMora), r.enMora > 0.009 ? "text-red" : ""],
          ["Saldos a favor", mxn(aFavor)],
        ]}
      />
      <p className="-mt-4 text-xs text-mute">Cuotas que vencen en {anio}. El saldo a favor es el disponible hoy en todas las unidades.</p>

      <div>
        <h3 className="mb-3 text-xl">Comparativo mes por mes · {anio}</h3>
        <Tabla columnas={["Mes", "Facturado", "Cobrado", "Por cobrar", "En mora", "% cobrado", `Cobrado ${anioPrevio}`]}>
          {[
            ...meses.map((m) => (
              <tr key={m.nombre}>
                <th scope="row" className={`${celda} text-left font-extrabold capitalize`}>{m.nombre}</th>
                <td className={`${celda} tabular-nums`}>{m.facturado ? mxn(m.facturado) : "—"}</td>
                <td className={`${celda} tabular-nums`}>{m.cobrado ? mxn(m.cobrado) : "—"}</td>
                <td className={`${celda} tabular-nums`}>{m.porCobrar ? mxn(m.porCobrar) : "—"}</td>
                <td className={`${celda} tabular-nums ${m.enMora > 0.009 ? "font-extrabold text-red" : ""}`}>{m.enMora ? mxn(m.enMora) : "—"}</td>
                <td className={`${celda} tabular-nums`}>{pct(m.cobrado, m.facturado)}</td>
                <td className={`${celda} tabular-nums text-mute`}>{m.previo ? mxn(m.previo) : "—"}</td>
              </tr>
            )),
            <tr key="total" className="border-t-2 border-navy bg-track font-extrabold">
              <th scope="row" className={`${celda} text-left`}>Total {anio}</th>
              <td className={`${celda} tabular-nums`}>{mxn(r.facturado)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(r.cobrado)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(r.porCobrar)}</td>
              <td className={`${celda} tabular-nums ${r.enMora > 0.009 ? "text-red" : ""}`}>{mxn(r.enMora)}</td>
              <td className={`${celda} tabular-nums`}>{pct(r.cobrado, r.facturado)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(previoTotal)}</td>
            </tr>,
          ]}
        </Tabla>
      </div>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr] xl:items-start">
        <div>
          <h3 className="mb-3 text-xl">Indicadores financieros del condominio</h3>
          <Tabla columnas={["Indicador", anio, "Acumulado"]}>
            {indicadores.map(([nombre, delA, acum]) => (
              <tr key={nombre}>
                <th scope="row" className={`${celda} text-left font-semibold`}>{nombre}</th>
                <td className={`${celda} tabular-nums`}>{delA}</td>
                <td className={`${celda} font-extrabold tabular-nums`}>{acum}</td>
              </tr>
            ))}
          </Tabla>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xl">Unidades bloqueadas ({bloqueadas.length})</h3>
            <Link href="/admin/cobranza/bloqueadas" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Ver todas</Link>
          </div>
          {bloqueadas.length ? (
            <ul className="divide-y divide-line border-2 border-navy bg-surface">
              {bloqueadas.slice(0, 10).map((b) => (
                <li key={b.unidad} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <Link href={`/admin/cobranza/unidad/${encodeURIComponent(b.unidad)}`} className="font-extrabold underline">Unidad {b.unidad}</Link>
                    <p className="truncate text-xs text-mute">{b.propietario ?? "Sin propietario"}</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    {b.por_morosidad && <Etiqueta tono="rojo">Morosidad {mxn(Number(b.saldo_morosidad))}</Etiqueta>}
                    {b.por_fondo && <Etiqueta tono="ambar">Fondo {mxn(Number(b.saldo_fondo))}</Etiqueta>}
                  </div>
                </li>
              ))}
              {bloqueadas.length > 10 && (
                <li className="p-3 text-sm">
                  <Link href="/admin/cobranza/bloqueadas" className="font-semibold underline">y {bloqueadas.length - 10} más…</Link>
                </li>
              )}
            </ul>
          ) : (
            <p className="border-2 border-navy bg-surface p-4 text-mute">Ninguna unidad está bloqueada.</p>
          )}
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl">Resumen por unidad</h3>
          <BuscadorTabla tabla="resumen-unidades" placeholder="Buscar unidad o propietario…" />
        </div>
        <div id="resumen-unidades">
          <Tabla columnas={["Unidad", "Propietario", `Facturado ${anio}`, `Cobrado ${anio}`, "Saldo total", "En mora", "Saldo a favor", "Estado", ""]} vacio="No hay unidades.">
            {porUnidad.map((u) => (
              <tr key={u.unidad}>
                <td className={`${celda} font-extrabold`}>{u.unidad}</td>
                <td className={celda}>{propietario.get(u.unidad) ?? "—"}</td>
                <td className={`${celda} tabular-nums`}>{u.facturado ? mxn(u.facturado) : "—"}</td>
                <td className={`${celda} tabular-nums`}>{u.cobrado ? mxn(u.cobrado) : "—"}</td>
                <td className={`${celda} font-extrabold tabular-nums`}>{mxn(u.saldo)}</td>
                <td className={`${celda} tabular-nums ${u.mora > 0.009 ? "font-extrabold text-red" : ""}`}>{u.mora ? mxn(u.mora) : "—"}</td>
                <td className={`${celda} tabular-nums`}>{u.favor > 0.009 ? mxn(u.favor) : "—"}</td>
                <td className={celda}>
                  {u.bloqueo ? <Etiqueta tono="rojo">Bloqueada</Etiqueta> : u.mora > 0.009 ? <Etiqueta tono="ambar">Con adeudo</Etiqueta> : <Etiqueta tono="verde">Al corriente</Etiqueta>}
                </td>
                <td className={celda}>
                  <Link href={`/admin/cobranza/unidad/${encodeURIComponent(u.unidad)}`} className="inline-flex min-h-11 items-center whitespace-nowrap border-2 border-navy px-3 text-sm font-extrabold">
                    Estado de cuenta<span className="sr-only"> de la unidad {u.unidad}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </Tabla>
        </div>
      </div>
    </section>
  );
}
