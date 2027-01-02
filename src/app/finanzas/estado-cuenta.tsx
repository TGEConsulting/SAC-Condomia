import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { nombreMesLargo } from "@/lib/informe-residentes";
import { cargarEstadoCuenta } from "@/lib/estado-cuenta";
import { EncabezadoDocumento } from "@/app/encabezado-documento";
import { BotonImprimir } from "../admin/qr";
import { botonPrimario, botonSecundario, campo } from "../admin/ui";

const dia = (iso: string) => fechaCorta(`${iso}T12:00:00`);

/** Estado de cuenta bancario de un mes: cada ingreso y egreso en orden cronológico con su saldo. Para administración, Presidente y contador. */
export async function EstadoCuentaVista({ supabase, condominioId, condominio, base, volver, cuenta, mes }: { supabase: SupabaseClient; condominioId: string; condominio: { nombre: string; logo_url: string | null }; base: string; volver: { href: string; texto: string }; cuenta?: string; mes?: string }) {
  const e = await cargarEstadoCuenta(supabase, condominioId, cuenta, mes);
  const regreso = <Link href={volver.href} className="inline-flex min-h-11 items-center text-sm underline">← {volver.texto}</Link>;
  if (!e)
    return (
      <div className="mx-auto max-w-[960px]">
        {regreso}
        <h1 className="titulo-panel mt-2 text-2xl">Estado de cuenta bancario</h1>
        <p className="mt-3 rounded-xl border border-line bg-surface p-4 text-sm">Todavía no hay cuentas registradas. Se dan de alta en Finanzas → Cuentas.</p>
      </div>
    );

  const periodo = nombreMesLargo(e.mes);
  const corte = e.enCurso ? dia(e.hoy) : dia(`${e.mes}-${new Date(Date.UTC(Number(e.mes.slice(0, 4)), Number(e.mes.slice(5, 7)), 0)).getUTCDate()}`);
  const resumen: [string, number, string][] = [
    ["Saldo inicial", e.saldoInicial, `al 1 de ${periodo}`],
    ["Ingresos", e.ingresos, `${e.movimientos.filter((m) => m.ingreso > 0).length} movimientos`],
    ["Egresos", e.egresos, `${e.movimientos.filter((m) => m.egreso > 0).length} movimientos`],
    [e.enCurso ? "Saldo hoy" : "Saldo final", e.saldoFinal, `al ${corte}`],
  ];

  return (
    <div className="mx-auto max-w-[960px]">
      <div className="mb-4 space-y-3 print:hidden">
        {regreso}
        <form method="get" action={base} className="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <label className="block text-sm font-semibold">
            <span className="block">Cuenta</span>
            <select key={e.cuenta} name="cuenta" defaultValue={e.cuenta} className={campo}>
              {e.cuentas.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
              <option value="sin">Sin cuenta asignada</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            <span className="block">Mes</span>
            <select key={e.mes} name="mes" defaultValue={e.mes} className={campo}>
              {e.meses.map((m) => (
                <option key={m} value={m}>{nombreMesLargo(m)}{m === e.hoy.slice(0, 7) ? " (en curso)" : ""}</option>
              ))}
            </select>
          </label>
          <button className={botonSecundario}>Ver</button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <BotonImprimir className={botonPrimario} />
          <a href={`/finanzas/estado-cuenta?cuenta=${e.cuenta}&mes=${e.mes}`} className={`${botonSecundario} inline-flex items-center`}>Descargar Excel</a>
          <span className="text-sm text-mute">Para uso de la administración y el contador.</span>
        </div>
      </div>

      <article className="papel rounded-xl border border-line p-4 sm:p-8">
        <EncabezadoDocumento condominio={condominio} titulo={`Estado de cuenta · ${periodo}`} nota={`${e.nombreCuenta}${e.enCurso ? " · mes en curso, cifras al día de hoy" : ""}`} />

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          {resumen.map(([rotulo, monto, nota], k) => (
            <div key={rotulo} className={`break-inside-avoid rounded-lg border-2 px-3 py-2 ${k === 3 ? "border-navy bg-track" : "border-line bg-surface"}`}>
              <dt className="text-xs font-semibold text-mute">{rotulo}</dt>
              <dd className={`text-xl font-extrabold tabular-nums ${rotulo === "Egresos" && monto > 0 ? "text-red" : ""}`}>{mxn(monto)}</dd>
              <dd className="text-xs text-mute">{nota}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-6 mb-2 text-lg">Movimientos en orden cronológico</h2>
        {e.movimientos.length === 0 ? (
          <p className="rounded-lg border border-line p-4 text-sm">No hubo movimientos en {periodo}.</p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Movimientos del mes; se desplaza hacia los lados">
            <table className="sin-cajas w-full min-w-[860px] text-sm">
              <thead>
                <tr className="bg-[#132c4b] text-xs text-white">
                  <th scope="col" className="px-2 py-1.5 text-left">Fecha</th>
                  <th scope="col" className="px-2 py-1.5 text-left">Concepto</th>
                  <th scope="col" className="px-2 py-1.5 text-left">Tipo</th>
                  <th scope="col" className="px-2 py-1.5 text-left">Referencia</th>
                  <th scope="col" className="px-2 py-1.5 text-right">Ingreso</th>
                  <th scope="col" className="px-2 py-1.5 text-right">Egreso</th>
                  <th scope="col" className="px-2 py-1.5 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line bg-track font-semibold">
                  <td className="px-2 py-1.5 whitespace-nowrap">{dia(`${e.mes}-01`)}</td>
                  <td className="px-2 py-1.5" colSpan={5}>Saldo inicial</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(e.saldoInicial)}</td>
                </tr>
                {e.movimientos.map((m, k) => (
                  <tr key={k} className="break-inside-avoid border-b border-line align-top">
                    <td className="px-2 py-1.5 whitespace-nowrap">{dia(m.fecha)}</td>
                    <td className="px-2 py-1.5">
                      <span className="font-semibold">{m.concepto}</span>
                      {m.detalle && <span className="block text-xs text-mute">{m.detalle}</span>}
                    </td>
                    <td className="px-2 py-1.5 text-xs font-semibold">{m.clase}</td>
                    <td className="px-2 py-1.5 text-xs">{m.referencia ?? ""}</td>
                    <td className="px-2 py-1.5 !text-right tabular-nums">{m.ingreso ? mxn(m.ingreso) : ""}</td>
                    <td className="px-2 py-1.5 !text-right tabular-nums text-red">{m.egreso ? mxn(m.egreso) : ""}</td>
                    <td className={`px-2 py-1.5 !text-right font-semibold tabular-nums ${m.saldo < 0 ? "text-red" : ""}`}>{mxn(m.saldo)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-navy font-extrabold">
                  <td className="px-2 py-1.5" colSpan={4}>Totales del mes</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(e.ingresos)}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums text-red">{mxn(e.egresos)}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(e.saldoFinal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {e.movimientos.length > 0 && (
          <div className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2 print:grid-cols-2">
            {([["Ingresos por tipo", e.porTipoIngreso, e.ingresos, ""], ["Egresos por tipo", e.porTipoEgreso, e.egresos, "text-red"]] as const).map(([titulo, filas, total, tono]) => (
              <section key={titulo} className="break-inside-avoid">
                <h2 className="mb-2 text-lg">{titulo}</h2>
                {filas.length === 0 ? (
                  <p className="text-sm">Ninguno en el mes.</p>
                ) : (
                  <table className="sin-cajas w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-navy text-xs text-mute">
                        <th scope="col" className="px-2 py-1 text-left">Tipo</th>
                        <th scope="col" className="px-2 py-1 text-right">Movimientos</th>
                        <th scope="col" className="px-2 py-1 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((f) => (
                        <tr key={f.clase} className="border-b border-line">
                          <td className="px-2 py-1.5">{f.clase}</td>
                          <td className="px-2 py-1.5 !text-right tabular-nums">{f.movimientos}</td>
                          <td className={`px-2 py-1.5 !text-right tabular-nums ${tono}`}>{mxn(f.monto)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-navy font-extrabold">
                        <td className="px-2 py-1.5" colSpan={2}>Total</td>
                        <td className={`px-2 py-1.5 !text-right tabular-nums ${tono}`}>{mxn(total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                )}
              </section>
            ))}
          </div>
        )}

        <section className="mt-6 break-inside-avoid border-t border-line pt-3 text-xs text-mute">
          <h2 className="text-sm font-extrabold">Qué incluye</h2>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Ingresos: pagos de cuotas con recibo, otros ingresos y traspasos que llegan de otra cuenta.</li>
            <li>Egresos: gastos aprobados (en su fecha de pago), devoluciones y traspasos hacia otra cuenta.</li>
            <li>Sale de lo registrado en Condomia con esta cuenta; compáralo con el estado del banco en Conciliación.</li>
          </ul>
          <p className="mt-2">Para la administración y el contador de {condominio.nombre}. Generado por Condomia.</p>
        </section>
      </article>
    </div>
  );
}
