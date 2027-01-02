import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { etiquetaDe, fechaPago } from "@/lib/convenios";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { nombreMesLargo } from "@/lib/informe-residentes";
import { cargarRecuperacion, type EstadoCasa } from "@/lib/recuperacion-cartera";
import { EncabezadoDocumento } from "@/app/encabezado-documento";
import { AZUL, Barras, BarrasPorMes, NARANJA, pesos, Seccion, Tarjeta } from "@/app/piezas-informe";
import { CarteraPorTipo } from "./cartera-por-tipo";
import { BotonImprimir } from "../admin/qr";
import { botonPrimario, botonSecundario, campo } from "../admin/ui";

const ROJO = "#a1260f";
const VERDE = "#8cc56f";
const MARINO = "#132c4b";
const TONO: Partial<Record<EstadoCasa, string>> = { Abonó: "text-blue", "Pagó lo anterior": "text-blue", Nueva: "text-amber", "Sin pago": "text-red" };
const casasDe = (n: number) => `${n} ${n === 1 ? "casa" : "casas"}`;

/** Reporte mensual de recuperación de cartera, para administración, Presidente y contador. Lleva adeudos por casa: no es para residentes. */
export async function RecuperacionVista({ supabase, condominioId, condominio, base, volver, mes: pedido, conConvenios }: { supabase: SupabaseClient; condominioId: string; condominio: { nombre: string; logo_url: string | null }; base: string; volver: { href: string; texto: string }; mes?: string; conConvenios: boolean }) {
  const r = await cargarRecuperacion(supabase, condominioId, pedido, conConvenios);
  const regreso = <Link href={volver.href} className="inline-flex min-h-11 items-center text-sm underline">← {volver.texto}</Link>;
  if (!r)
    return (
      <div className="mx-auto max-w-[860px]">
        {regreso}
        <h1 className="titulo-panel mt-2 text-2xl">Recuperación de cartera</h1>
        <p className="mt-3 rounded-xl border border-line bg-surface p-4 text-sm">Todavía no hay un mes completo de cobranza en Condomia para medir la recuperación.</p>
      </div>
    );

  const periodo = nombreMesLargo(r.mes);
  const corte = fechaCorta(`${r.corte}T12:00:00`);
  const cambio = r.cierre - r.inicio;
  const alCorriente = r.casas.filter((c) => c.situacion === "Al corriente");
  const conAdeudo = r.casas.filter((c) => c.cierre > 0).sort((a, b) => b.cierre - a.cierre || a.unidad.localeCompare(b.unidad, "es", { numeric: true }));
  const sumaCasas = (k: "inicio" | "nuevo" | "recuperado" | "cierre") => conAdeudo.reduce((s, c) => s + c[k], 0);
  const cierreTexto = r.enCurso ? "hoy" : "al terminar el mes";
  const movimiento: [string, number, "+" | "-" | "="][] = [
    [`Vencido al iniciar ${periodo.split(" ")[0]}`, r.inicio, "="],
    ["Vencido nuevo en el mes", r.nuevo, "+"],
    ["Recuperado en el mes", r.recuperado, "-"],
    ...(r.descuentos ? [["Descuentos por convenio", r.descuentos, "-"] as [string, number, "-"]] : []),
    ...(r.sinRecibo ? [["Marcado como pagado sin recibo", r.sinRecibo, "-"] as [string, number, "-"]] : []),
    ...(r.canceladas ? [["Cuotas canceladas", r.canceladas, "-"] as [string, number, "-"]] : []),
    ...(r.porPlazo ? [["Resto del fondo de reserva que aún no vence", r.porPlazo, "-"] as [string, number, "-"]] : []),
    [`Vencido ${cierreTexto}`, r.cierre, "="],
  ];

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-4 space-y-3 print:hidden">
        {regreso}
        <form method="get" action={base} className="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block text-sm font-semibold">
            <span className="block">Mes</span>
            <select key={r.mes} name="mes" defaultValue={r.mes} className={campo}>
              {r.meses.map((m) => (
                <option key={m} value={m}>{nombreMesLargo(m)}{m === r.hoy.slice(0, 7) ? " (en curso)" : ""}</option>
              ))}
            </select>
          </label>
          <button className={botonSecundario}>Ver</button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <BotonImprimir className={botonPrimario} />
          <a href={`/finanzas/cartera?mes=${r.mes}`} className={`${botonSecundario} inline-flex items-center`}>Descargar Excel</a>
          <Link href={`${base}/anual`} className={`${botonSecundario} inline-flex items-center`}>Reporte anual</Link>
          <span className="text-sm text-mute">Para uso de la administración. El Excel lleva nombres.</span>
        </div>
      </div>

      <article className="papel rounded-xl border border-line p-4 sm:p-8">
        <EncabezadoDocumento condominio={condominio} titulo={`Recuperación de cartera · ${periodo}`} nota={`Al ${corte}${r.enCurso ? " · mes en curso, cifras parciales" : ""}`} />

        <p className="text-base leading-relaxed">
          {r.inicio > 0 ? (
            <>
              Se recuperaron <strong>{pesos(r.recuperado)}</strong> de los <strong>{pesos(r.inicio)}</strong> que estaban vencidos al iniciar el mes{r.porcentaje !== null && <>, el <strong>{r.porcentaje.toFixed(1)} %</strong></>}.{" "}
            </>
          ) : (
            <>El mes empezó sin cartera vencida. </>
          )}
          {r.enCurso ? "Hoy la cartera es de " : "Al terminar, la cartera quedó en "}<strong>{pesos(r.cierre)}</strong>{Math.abs(cambio) >= 1 ? <>: {cambio > 0 ? "subió" : "bajó"} <strong>{pesos(Math.abs(cambio))}</strong>.</> : "."}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          <Tarjeta rotulo="Vencido al inicio" valor={pesos(r.inicio)} nota={casasDe(r.casasInicio)} color={MARINO} />
          <Tarjeta rotulo="Recuperado" valor={pesos(r.recuperado)} nota={r.porcentaje !== null ? `${r.porcentaje.toFixed(1)} % de lo vencido` : "nada que recuperar"} color={VERDE} />
          {r.enCurso ? (
            <Tarjeta rotulo="Falta cobrar del mes" valor={pesos(r.porVencer)} nota="vence al terminar el mes" color={NARANJA} />
          ) : (
            <Tarjeta rotulo="Vencido nuevo" valor={pesos(r.nuevo)} nota="no se pagó en su mes" color={NARANJA} />
          )}
          <Tarjeta rotulo={r.enCurso ? "Vencido hoy" : "Vencido al cierre"} valor={pesos(r.cierre)} nota={casasDe(r.casasCierre)} color={ROJO} />
        </div>

        <div className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
          <Seccion titulo="Cómo se movió la cartera">
            <dl className="text-sm">
              {movimiento.map(([nombre, monto, signo], k) => (
                <div key={nombre} className={`flex justify-between gap-3 py-1.5 ${signo === "=" ? `font-extrabold ${k ? "border-t-2 border-navy" : "border-b border-line"}` : "border-b border-line"}`}>
                  <dt>{nombre}</dt>
                  <dd className="shrink-0 tabular-nums">{signo === "=" || !monto ? "" : signo === "+" ? "+ " : "− "}{mxn(monto)}</dd>
                </div>
              ))}
            </dl>
          </Seccion>
          <Seccion titulo="Todo lo cobrado en el mes">
            <Barras
              filas={[
                { nombre: "Recuperado de meses anteriores", monto: r.cobrado.vencido },
                { nombre: `Cuotas de ${periodo.split(" ")[0]}, a tiempo`, monto: r.cobrado.delMes },
                ...(r.cobrado.antes ? [{ nombre: "Pagos adelantados", monto: r.cobrado.antes }] : []),
              ]}
              color={AZUL}
              total={["Total cobrado de cuotas", r.cobrado.total]}
            />
            {r.sinIngreso > 0 && <p className="mt-2 text-xs text-mute">De lo recuperado, {mxn(r.sinIngreso)} se aplicó sin ingreso nuevo: saldo a favor o depósitos ya registrados.</p>}
          </Seccion>
        </div>

        <div className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
          <Seccion titulo="Recuperado y vencido nuevo" nota={r.evolucion.length < 6 ? `Hay datos desde ${nombreMesLargo(r.primero)}` : undefined}>
            <BarrasPorMes datos={r.evolucion.map((m) => ({ mes: m.mes, valores: [m.recuperado, m.nuevo] }))} series={[["Recuperado", VERDE], ["Vencido nuevo", NARANJA]]} />
          </Seccion>
          <Seccion titulo="Cartera vencida al cierre de cada mes">
            <BarrasPorMes datos={r.evolucion.map((m) => ({ mes: m.mes, valores: [m.cierre] }))} series={[["Vencido", MARINO]]} />
          </Seccion>
        </div>

        <CarteraPorTipo antiguedad={r.antiguedadPorTipo} tipos={r.tipos} total={r.cierre} corte={cierreTexto} />

        <Seccion titulo="Casas que se pusieron al corriente" nota="Debían al iniciar el mes y pagaron todo lo vencido">
          {alCorriente.length === 0 ? (
            <p className="text-sm">Ninguna en el mes.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5 text-sm">
              {alCorriente.map((c) => (
                <li key={c.unidad} className="break-inside-avoid rounded-md bg-green-soft px-2.5 py-1"><strong>{c.unidad}</strong> · {pesos(c.recuperado)}</li>
              ))}
            </ul>
          )}
        </Seccion>

        <Seccion titulo={`Casas con adeudo ${cierreTexto}`} nota={`${casasDe(conAdeudo.length)}; ${r.casasDosOMas} ${r.casasDosOMas === 1 ? "debe" : "deben"} dos o más cuotas ordinarias, o una extraordinaria. El total suma solo las casas de esta lista.`}>
          {conAdeudo.length === 0 ? (
            <p className="text-sm">Ninguna casa tiene adeudos vencidos.</p>
          ) : (
            <table className="sin-cajas w-full text-sm max-sm:text-[13px]">
              <thead>
                <tr className="bg-[#132c4b] text-xs text-white">
                  <th className="px-2 py-1 text-left">Casa</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Al inicio</th>
                  <th className="px-2 py-1 text-right">Pagó</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Nuevo</th>
                  <th className="px-2 py-1 text-right">Debe</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Meses</th>
                  <th className="px-2 py-1 text-left">Situación</th>
                </tr>
              </thead>
              <tbody>
                {conAdeudo.map((c) => (
                  <tr key={c.unidad} className="break-inside-avoid border-b border-line">
                    <td className="px-2 py-1 print:py-px font-extrabold">{c.unidad}{c.convenio ? " *" : ""}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums max-sm:hidden!">{c.inicio ? mxn(c.inicio) : ""}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums">{c.recuperado ? mxn(c.recuperado) : ""}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums max-sm:hidden!">{c.nuevo ? mxn(c.nuevo) : ""}</td>
                    <td className="px-2 py-1 print:py-px !text-right font-semibold tabular-nums">{mxn(c.cierre)}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums max-sm:hidden!">{c.meses}</td>
                    <td className={`px-2 py-1 print:py-px font-semibold sm:whitespace-nowrap ${TONO[c.situacion] ?? ""}`}>{c.situacion}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="table-row-group">
                <tr className="border-t-2 border-navy font-extrabold">
                  <td className="px-2 py-1.5">Total</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(sumaCasas("inicio"))}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(sumaCasas("recuperado"))}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(sumaCasas("nuevo"))}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(sumaCasas("cierre"))}</td>
                  <td className="max-sm:hidden!" />
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
          {conAdeudo.some((c) => c.convenio) && <p className="mt-2 text-xs text-mute">* Hoy tiene convenio de pago.</p>}
        </Seccion>

        <Seccion titulo="Convenios de pago" nota="Situación de hoy, no la del cierre del mes">
          <p className="text-sm">
            {r.convenios.casas === 0
              ? "Ninguna casa con adeudo en el mes tiene convenio de pago."
              : `${casasDe(r.convenios.casas)} con convenio de pago: ${r.convenios.abonaron} ${r.convenios.abonaron === 1 ? "abonó" : "abonaron"} en el mes, por ${mxn(r.convenios.recuperado)}. Entre todas deben ${mxn(r.convenios.cierre)} ${cierreTexto}.`}{" "}
            {r.convenios.registrados === null && "El plan de pagos de cada convenio lo ve la administración."}
            {r.convenios.registrados !== null && r.convenios.sinPlan > 0 && `${casasDe(r.convenios.sinPlan)} ${r.convenios.sinPlan === 1 ? "tiene" : "tienen"} solo la marca anterior, sin plazos ni montos, así que no se sabe si ${r.convenios.sinPlan === 1 ? "cumple" : "cumplen"}.`}
          </p>
          {!!r.convenios.registrados?.length && (
            <table className="sin-cajas mt-3 w-full text-sm">
              <thead>
                <tr className="bg-[#132c4b] text-xs text-white">
                  <th className="px-2 py-1 text-left">Casa</th>
                  <th className="px-2 py-1 text-right">Pagos</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Acordado</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Pagado</th>
                  <th className="px-2 py-1 text-right">Atraso</th>
                  <th className="px-2 py-1 text-left max-sm:hidden">Siguiente pago</th>
                  <th className="px-2 py-1 text-left">Situación</th>
                </tr>
              </thead>
              <tbody>
                {r.convenios.registrados.map((c) => {
                  const siguiente = c.estado === "autorizado" ? c.pagos?.find((p) => !p.pagado) : undefined;
                  return (
                    <tr key={c.id} className="break-inside-avoid border-b border-line">
                      <td className="px-2 py-1 font-extrabold">{c.unidad}</td>
                      <td className="px-2 py-1 !text-right tabular-nums">{c.pagos_hechos} de {c.num_pagos}</td>
                      <td className="px-2 py-1 !text-right tabular-nums max-sm:hidden!">{mxn(c.adeudo)}</td>
                      <td className="px-2 py-1 !text-right tabular-nums max-sm:hidden!">{mxn(c.avance)}</td>
                      <td className="px-2 py-1 !text-right tabular-nums">{c.estado === "autorizado" && c.atraso > 0.009 ? mxn(c.atraso) : ""}</td>
                      <td className="px-2 py-1 max-sm:hidden!">{siguiente ? fechaPago(siguiente.vence) : ""}</td>
                      <td className="px-2 py-1 font-semibold">{etiquetaDe(c).texto}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Seccion>

        <section className="mt-6 break-inside-avoid border-t border-line pt-3 text-xs text-mute print:mt-3 print:pt-2">
          <h2 className="text-sm font-extrabold">Qué criterio usa</h2>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Está vencida toda cuota que no se pagó completa al terminar su mes de pago: cuenta desde el primer mes, aunque el reglamento llame moroso a quien debe más.</li>
            <li>Recuperado son los pagos del mes a cuotas que ya estaban vencidas al empezarlo. El pago de la cuota del propio mes va aparte.</li>
            {r.descuentos > 0 && <li>Los descuentos por convenio bajan la cartera sin que entre dinero: no cuentan como recuperado ni como cobrado. Tuvieron fecha límite y ya no se otorgan.</li>}
            <li>El recargo se cuenta junto con su cuota desde que venció, porque Condomia no guarda el día en que se aplicó.</li>
            <li>Si un pago o una cuota de un mes pasado se corrige después, este reporte se recalcula.</li>
          </ul>
          <p className="mt-2">Contiene adeudos por casa: es para la administración de {condominio.nombre}, no para compartir con residentes. Generado por Condomia.</p>
        </section>
      </article>
    </div>
  );
}
