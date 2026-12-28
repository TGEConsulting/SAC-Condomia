import { Fragment } from "react";
import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cargarEstadoFinanciero, MESES, mxn, type Fila } from "@/lib/finanzas";
import { anclarAlBanco, cargarFondos, cargarProyectos, NOMBRE_FONDO, USO_FONDO, type EstadoFondo } from "@/lib/fondos";
import { seriesEgresos, seriesIngresos, TableroMeses } from "./tablero";
import { FilaCorta } from "@/app/renglon";

const num = (n: number) => (Math.abs(n) < 0.005 ? "–" : n < 0 ? `-${mxn(-n)}` : mxn(n));
const rojo = (n: number) => (n < -0.005 ? "text-red" : "");
const celda = "whitespace-nowrap border-b border-line px-2 py-1.5 text-right text-xs tabular-nums";
const etiqueta = "sticky left-0 z-10 whitespace-nowrap border-b border-line px-2 py-1.5 text-left text-xs";

type Renglon = { tipo: "titulo"; texto: string } | { tipo: "fila"; f: Fila; fuerte?: boolean; cierre?: boolean };

/** Renglones del estado de cuenta de un fondo. En «cierre» el total es el saldo del último mes mostrado, no una suma. */
function renglones(e: EstadoFondo, hasta: number): Renglon[] {
  const tot = (m: number[]) => m.reduce((a, b) => a + b, 0);
  const lista: Renglon[] = [{ tipo: "titulo", texto: "INGRESOS" }, ...e.ingresos.map((f): Renglon => ({ tipo: "fila", f }))];
  lista.push({ tipo: "fila", f: { concepto: "TOTAL INGRESOS", meses: e.totalIngresos, total: tot(e.totalIngresos) }, fuerte: true });
  lista.push({ tipo: "titulo", texto: "GASTOS" }, ...e.gastos.map((f): Renglon => ({ tipo: "fila", f })));
  lista.push({ tipo: "fila", f: { concepto: "TOTAL GASTOS", meses: e.totalGastos, total: tot(e.totalGastos) }, fuerte: true });
  if (e.traspasos.some((v) => Math.abs(v) > 0.005)) lista.push({ tipo: "fila", f: { concepto: "Traspasos entre fondos", meses: e.traspasos, total: tot(e.traspasos) } });
  if (e.ajuste?.slice(0, hasta).some((v) => Math.abs(v) > 0.005)) {
    const aj = e.ajuste.map((v, i) => (i < hasta ? v : 0));
    lista.push({ tipo: "fila", f: { concepto: "Otros movimientos del banco", meses: aj, total: tot(aj) } });
  }
  lista.push({ tipo: "fila", f: { concepto: "SALDO AL CIERRE DEL MES", meses: e.saldo, total: e.saldo[hasta - 1] ?? 0 }, fuerte: true, cierre: true });
  return lista;
}

/** Saldo al cierre de cada fondo y la suma de los tres, mes por mes. */
function renglonesTotal(fondos: EstadoFondo[], hasta: number): Renglon[] {
  const total = Array.from({ length: 12 }, (_, i) => fondos.reduce((s, f) => s + (f.saldo[i] ?? 0), 0));
  return [
    ...fondos.map((f): Renglon => ({ tipo: "fila", f: { concepto: NOMBRE_FONDO[f.fondo], meses: f.saldo, total: f.saldo[hasta - 1] ?? 0 }, cierre: true })),
    { tipo: "fila", f: { concepto: "SALDO TOTAL AL CIERRE DEL MES", meses: total, total: total[hasta - 1] ?? 0 }, fuerte: true, cierre: true },
  ];
}

function TablaFondo({ lista, hasta, anio }: { lista: Renglon[]; hasta: number; anio: number }) {
  return (
    <>
      {/* Teléfono: cada concepto se abre para ver sus meses */}
      <div className="border-2 border-navy bg-surface @3xl:hidden">
        {lista.map((r, i) =>
          r.tipo === "titulo" ? (
            <p key={i} className="border-b border-line bg-blue-soft px-3 py-1.5 text-xs font-extrabold text-blue">{r.texto}</p>
          ) : (
            <details key={i} className={`border-b border-line text-sm ${r.fuerte ? "bg-track" : ""}`}>
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                <span className={r.fuerte ? "font-extrabold" : ""}>{r.f.concepto}</span>
                <span className={`tabular-nums ${r.fuerte ? "font-extrabold" : "font-semibold"} ${rojo(r.f.total)}`}>{num(r.f.total)}</span>
              </summary>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 px-3 pb-3 text-sm">
                {r.f.meses.slice(0, hasta).map((v, m) => (
                  <Fragment key={m}>
                    <dt className="text-mute">{MESES[m]}</dt>
                    <dd className={`text-right tabular-nums ${rojo(v)}`}>{num(v)}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
          ),
        )}
      </div>
      {/* Pantalla ancha: tabla por mes */}
      <div className="hidden overflow-x-auto border-2 border-navy bg-surface @3xl:block">
        <table className="w-full min-w-[1100px] border-collapse">
          <thead className="bg-primary text-primary-foreground">
            <tr>
              <th className="sticky left-0 z-10 bg-primary px-2 py-2 text-left text-xs">CONCEPTO</th>
              {MESES.map((m) => (
                <th key={m} className="px-2 py-2 text-right text-xs">{m.toUpperCase()}</th>
              ))}
              <th className="px-2 py-2 text-right text-xs">{anio}</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((r, i) =>
              r.tipo === "titulo" ? (
                <tr key={i}>
                  <th colSpan={14} className="border-b border-line bg-blue-soft px-2 py-1.5 text-left text-xs font-extrabold text-blue">{r.texto}</th>
                </tr>
              ) : (
                <tr key={i} className={r.fuerte ? "bg-track font-extrabold" : ""}>
                  <th scope="row" className={`${etiqueta} ${r.fuerte ? "bg-track font-extrabold" : "bg-surface font-normal"}`}>{r.f.concepto}</th>
                  {r.f.meses.map((v, m) => (
                    <td key={m} className={`${celda} ${rojo(v)}`}>{r.cierre && m >= hasta ? "" : num(v)}</td>
                  ))}
                  <td className={`${celda} font-extrabold ${rojo(r.f.total)}`}>{num(r.f.total)}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Estados de cuenta de los tres fondos. `administrar` es la ruta donde el administrador los configura (si puede). */
export async function VistaFondos({
  supabase,
  condominioId,
  anio,
  mesActual,
  administrar,
}: {
  supabase: SupabaseClient;
  condominioId: string;
  anio: number;
  mesActual: number;
  administrar?: string;
}) {
  const [{ fondos: calculados, fondoRecargos, fechaSaldo, inicio, error }, proyectos, ef] = await Promise.all([cargarFondos(supabase, condominioId, anio), cargarProyectos(supabase, condominioId), cargarEstadoFinanciero(supabase, condominioId, anio)]);
  // El total es el saldo en bancos; la cuota ordinaria es lo que queda después de apartar la reserva y la extraordinaria
  const fondos = anclarAlBanco(calculados, ef.saldoInicial[0] ?? 0, ef.saldoFinal);
  if (error) return <p role="alert" className="border-2 border-navy bg-red-soft p-4 text-sm font-semibold text-red">No se pudieron cargar los fondos. Intenta de nuevo.</p>;
  const suma = (m: number[]) => m.slice(0, 12).reduce((a, b) => a + b, 0);
  const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  const enCurso = anio === Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4));
  const saldoTotal = fondos.reduce((s, f) => s + (f.saldo[mesActual - 1] ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-sm text-mute">
          Cada fondo junta sus cuotas y paga sus gastos: la cuota ordinaria cubre los gastos fijos, el fondo de reserva los variables y la cuota extraordinaria los proyectos.
          Los recargos se suman a «{NOMBRE_FONDO[fondoRecargos]}». El saldo total es el saldo en bancos, desglosado por fondo: el fondo de reserva y la cuota extraordinaria tienen lo que han juntado menos lo que han gastado
          {fechaSaldo ? ` (a partir del saldo inicial del ${fechaLarga(fechaSaldo)})` : ""}, y la cuota ordinaria es el resto de lo que hay en bancos.
        </p>
        {administrar && (
          <Link href={administrar} className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Configurar fondos y proyectos
          </Link>
        )}
      </div>

      {`${anio}-01-01` < inicio && (
        <p className="border-2 border-navy bg-amber-soft p-3 text-sm font-semibold">
          Los tres fondos se separan a partir del {fechaLarga(inicio)}. Antes de esa fecha todos los gastos se pagaron con la cuota ordinaria, por eso aparecen en ese fondo; lo cobrado para el fondo de reserva, los recargos, los tags y las multas sí están en la reserva, sin gastos.
        </p>
      )}

      <div className="grid gap-4 @2xl:grid-cols-3">
        {fondos.map((f) => {
          const saldo = f.saldo[mesActual - 1] ?? 0;
          return (
            <a key={f.fondo} href={`#fondo-${f.fondo}`} className="block border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
              <p className="font-extrabold">{NOMBRE_FONDO[f.fondo]}</p>
              <p className="text-xs text-mute">{USO_FONDO[f.fondo]}</p>
              <p className={`mt-2 text-2xl font-extrabold tabular-nums ${rojo(saldo)}`}>{num(saldo)}</p>
              <p className="text-xs text-mute">Saldo a {MESES[mesActual - 1].toLowerCase()} {anio}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <dt className="text-mute">Saldo anterior</dt>
                <dd className={`text-right tabular-nums ${rojo(f.saldoAnterior)}`}>{num(f.saldoAnterior)}</dd>
                <dt className="text-mute">Ingresos {anio}</dt>
                <dd className="text-right tabular-nums">{num(suma(f.totalIngresos))}</dd>
                <dt className="text-mute">Gastos {anio}</dt>
                <dd className="text-right tabular-nums">{num(suma(f.totalGastos))}</dd>
                {f.traspasos.some((v) => Math.abs(v) > 0.005) && (
                  <>
                    <dt className="text-mute">Traspasos</dt>
                    <dd className={`text-right tabular-nums ${rojo(suma(f.traspasos))}`}>{num(suma(f.traspasos))}</dd>
                  </>
                )}
              </dl>
              {saldo < -0.005 && (
                <p className="mt-2 rounded-lg bg-red-soft p-2 text-xs font-semibold text-red">
                  {f.fondo === "ordinario" ? "En bancos hay menos de lo apartado para los otros fondos: la cuota ordinaria está usando ese dinero." : "Este fondo ha gastado más de lo que ha juntado: otro fondo lo está cubriendo."}
                </p>
              )}
            </a>
          );
        })}
      </div>
      <section id="saldo-total" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-2 border-primary bg-primary p-4 text-primary-foreground">
          <h2 className="text-xl">Saldo total al cierre de {MESES[mesActual - 1].toLowerCase()} {anio}</h2>
          <p className="text-2xl font-extrabold tabular-nums">{num(saldoTotal)}</p>
        </div>
        <TablaFondo lista={renglonesTotal(fondos, mesActual)} hasta={mesActual} anio={anio} />
        <p className="text-sm text-mute">
          Es el saldo en bancos al cierre de cada mes (el mismo del estado financiero), desglosado en los tres fondos.
        </p>
      </section>

      {fondos.map((f) => (
        <section key={f.fondo} id={`fondo-${f.fondo}`} className="scroll-mt-24 space-y-3">
          <h2 className="text-xl">
            {NOMBRE_FONDO[f.fondo]} <span className="text-sm font-semibold text-mute">· {USO_FONDO[f.fondo].toLowerCase()} · {anio}</span>
          </h2>
          <p className="text-sm">
            Saldo anterior: <strong className={`tabular-nums ${rojo(f.saldoAnterior)}`}>{num(f.saldoAnterior)}</strong>
          </p>
          {(suma(f.totalIngresos) > 0.005 || suma(f.totalGastos) > 0.005) && (
            <TableroMeses
              titulo={NOMBRE_FONDO[f.fondo]}
              anio={anio}
              ingresos={f.totalIngresos}
              egresos={f.totalGastos}
              tiposIngreso={seriesIngresos([f])}
              tiposEgreso={seriesEgresos([f])}
              mesActual={mesActual}
              enCurso={enCurso}
              nota={`Se cuenta lo cobrado para «${NOMBRE_FONDO[f.fondo]}» contra los gastos aprobados de ese fondo.`}
            />
          )}
          <TablaFondo lista={renglones(f, mesActual)} hasta={mesActual} anio={anio} />
          {f.fondo === "extraordinario" && (
            <div className="space-y-2">
              <h3 className="text-lg">Proyectos</h3>
              {proyectos.length === 0 ? (
                <p className="text-sm text-mute">Aún no hay proyectos. {administrar ? "Créalos en «Configurar fondos y proyectos» y asígnales sus cuotas extraordinarias y sus gastos." : ""}</p>
              ) : (
                <div className="overflow-x-auto border-2 border-navy bg-surface">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-b-2 border-navy bg-track">
                      <tr>
                        {["Proyecto", "Presupuesto", "Facturado", "Recaudado", "Gastado", "Saldo"].map((c, i) => (
                          <th key={c} className={`p-3 font-extrabold ${i ? "text-right" : ""}`}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {proyectos.map((p) => (
                        <tr key={p.id}>
                          <FilaCorta titulo={p.nombre} detalle={p.cerrado ? "Cerrado" : `Recaudado ${mxn(p.recaudado + p.otrosIngresos)}`} valor={mxn(p.saldo)} />
                          <td className="border-b border-line p-3 font-semibold">
                            {p.nombre}
                            {p.cerrado && <span className="ml-2 rounded-md bg-track px-2 py-0.5 text-xs">Cerrado</span>}
                          </td>
                          <td className="border-b border-line p-3 text-right tabular-nums">{p.presupuesto === null ? "—" : mxn(p.presupuesto)}</td>
                          <td className="border-b border-line p-3 text-right tabular-nums">{num(p.facturado)}</td>
                          <td className="border-b border-line p-3 text-right tabular-nums">{num(p.recaudado + p.otrosIngresos)}</td>
                          <td className="border-b border-line p-3 text-right tabular-nums">{num(p.gastado)}</td>
                          <td className={`border-b border-line p-3 text-right font-extrabold tabular-nums ${rojo(p.saldo)}`}>{num(p.saldo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-xs text-mute">Los proyectos muestran todo su historial, no solo {anio}. Lo extraordinario que no está asignado a un proyecto aparece en la tabla del fondo, pero no aquí.</p>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
