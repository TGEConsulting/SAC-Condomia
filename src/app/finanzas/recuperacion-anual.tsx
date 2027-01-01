import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { nombreMesLargo } from "@/lib/informe-residentes";
import { cargarRecuperacionAnual, type CasaAnual } from "@/lib/recuperacion-cartera";
import { EncabezadoDocumento } from "@/app/encabezado-documento";
import { AZUL, Barras, BarrasPorMes, NARANJA, pesos, Seccion, Tarjeta } from "@/app/piezas-informe";
import { CarteraPorTipo } from "./cartera-por-tipo";
import { BotonImprimir } from "../admin/qr";
import { botonPrimario, botonSecundario, campo } from "../admin/ui";

const ROJO = "#a1260f";
const VERDE = "#8cc56f";
const MARINO = "#132c4b";
const TONO: Partial<Record<CasaAnual["situacion"], string>> = { Abonó: "text-blue", "Sin pago": "text-red" };
const casasDe = (n: number) => `${n} ${n === 1 ? "casa" : "casas"}`;

/** Reporte anual de recuperación de cartera, para administración, Presidente y contador. Lleva adeudos por casa: no es para residentes. */
export async function RecuperacionAnualVista({ supabase, condominioId, condominio, base, anio: pedido, conConvenios }: { supabase: SupabaseClient; condominioId: string; condominio: { nombre: string; logo_url: string | null }; base: string; anio?: string; conConvenios: boolean }) {
  const r = await cargarRecuperacionAnual(supabase, condominioId, pedido, conConvenios);
  const regreso = <Link href={base} className="inline-flex min-h-11 items-center text-sm underline">← Reporte mensual</Link>;
  if (!r)
    return (
      <div className="mx-auto max-w-[860px]">
        {regreso}
        <h1 className="titulo-panel mt-2 text-2xl">Recuperación de cartera anual</h1>
        <p className="mt-3 rounded-xl border border-line bg-surface p-4 text-sm">Todavía no hay un mes completo de cobranza en Condomia para medir la recuperación.</p>
      </div>
    );

  const corte = fechaCorta(`${r.corte}T12:00:00`);
  const cambio = r.cierre - r.inicio;
  const conAdeudo = r.casas.filter((c) => c.cierre > 0).sort((a, b) => b.cierre - a.cierre || a.unidad.localeCompare(b.unidad, "es", { numeric: true }));
  const alCorriente = r.casas.filter((c) => c.situacion === "Al corriente");
  const sumaCasas = (k: "inicio" | "nuevo" | "recuperado" | "cierre") => conAdeudo.reduce((s, c) => s + c[k], 0);
  const cierreTexto = r.enCurso ? "hoy" : "al cierre del año";
  const soloMes = (m: string) => nombreMesLargo(m).split(" ")[0];
  const alcance = r.historico
    ? `Empieza en ${nombreMesLargo(r.desde)}. De ${soloMes(r.historico.desde)} a ${soloMes(r.historico.hasta)} las cifras salen de los cortes de morosidad de esos meses; después, de los recibos de Condomia.`
    : r.desde.endsWith("-01") ? null : `Empieza en ${nombreMesLargo(r.desde)}, el primer mes completo de cobranza en Condomia.`;
  const medido = r.historico?.medidoDesde ? ` desde ${soloMes(r.historico.medidoDesde)}` : " en el periodo";
  const casasDesde = r.casasDesde === r.desde ? "" : ` El inicio por casa es el de ${soloMes(r.casasDesde)}, el primer mes con ese detalle.`;
  const movimiento: [string, number, "+" | "-" | "="][] = [
    [`Vencido al iniciar ${nombreMesLargo(r.desde)}`, r.inicio, "="],
    ["Vencido nuevo en el periodo", r.nuevo, "+"],
    ["Recuperado en el periodo", r.recuperado, "-"],
    ...(r.sinRecibo ? [["Marcado como pagado sin recibo", r.sinRecibo, "-"] as [string, number, "-"]] : []),
    ...(r.canceladas ? [["Cuotas canceladas", r.canceladas, "-"] as [string, number, "-"]] : []),
    ...(r.porPlazo ? [["Resto del fondo de reserva que aún no vencía", r.porPlazo, "-"] as [string, number, "-"]] : []),
    ...([["Recargos quitados en los libros", r.recargosQuitados], ["Diferencias sin recibo", r.sinExplicar], ["Ajustes por centavos", r.centavos]] as [string, number][])
      .filter(([, n]) => n)
      .map(([t, n]): [string, number, "+" | "-"] => [t, Math.abs(n), n > 0 ? "-" : "+"]),
    [`Vencido ${cierreTexto}`, r.cierre, "="],
  ];

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-4 space-y-3 print:hidden">
        {regreso}
        <form method="get" action={`${base}/anual`} className="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block text-sm font-semibold">
            <span className="block">Año</span>
            <select key={r.anio} name="anio" defaultValue={r.anio} className={campo}>
              {r.anios.map((a) => (
                <option key={a} value={a}>{a}{a === r.hoy.slice(0, 4) ? " (en curso)" : ""}</option>
              ))}
            </select>
          </label>
          <button className={botonSecundario}>Ver</button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <BotonImprimir className={botonPrimario} />
          <a href={`/finanzas/cartera?anio=${r.anio}`} className={`${botonSecundario} inline-flex items-center`}>Descargar Excel</a>
          <span className="text-sm text-mute">Para uso de la administración. El Excel lleva nombres.</span>
        </div>
      </div>

      <article className="papel rounded-xl border border-line p-4 sm:p-8">
        <EncabezadoDocumento condominio={condominio} titulo={`Recuperación de cartera · Anual ${r.anio}`} nota={`Al ${corte}${r.enCurso ? " · año en curso, cifras parciales" : ""}`} />

        {alcance && <p className="mb-3 rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">{alcance}</p>}
        <p className="text-base leading-relaxed">
          Entre lo que ya se debía y lo que venció en el periodo hubo <strong>{pesos(r.exigible)}</strong> por recuperar; se recuperaron <strong>{pesos(r.recuperado)}</strong>{r.porcentaje !== null && <>, el <strong>{r.porcentaje.toFixed(1)} %</strong></>}.{" "}
          {r.enCurso ? "Hoy la cartera es de " : "La cartera cerró en "}<strong>{pesos(r.cierre)}</strong>{Math.abs(cambio) >= 1 ? <>: {cambio > 0 ? "subió" : "bajó"} <strong>{pesos(Math.abs(cambio))}</strong>.</> : "."}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          <Tarjeta rotulo="Vencido al inicio" valor={pesos(r.inicio)} nota={r.casasInicio === null ? `al iniciar ${nombreMesLargo(r.desde)}` : casasDe(r.casasInicio)} color={MARINO} />
          <Tarjeta rotulo="Vencido nuevo" valor={pesos(r.nuevo)} nota="no se pagó en su mes" color={NARANJA} />
          <Tarjeta rotulo="Recuperado" valor={pesos(r.recuperado)} nota={r.porcentaje !== null ? `${r.porcentaje.toFixed(1)} % de lo vencido` : "nada que recuperar"} color={VERDE} />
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
          <Seccion titulo={`Todo lo cobrado${medido}`}>
            <Barras
              filas={[
                { nombre: "Recuperado de meses anteriores", monto: r.cobrado.vencido },
                { nombre: "Cuotas pagadas en su mes", monto: r.cobrado.delMes },
                ...(r.cobrado.antes ? [{ nombre: "Pagos adelantados", monto: r.cobrado.antes }] : []),
              ]}
              color={AZUL}
              total={["Total cobrado de cuotas", r.cobrado.total]}
            />
            {r.sinIngreso > 0 && <p className="mt-2 text-xs text-mute">De lo recuperado, {mxn(r.sinIngreso)} se aplicó sin ingreso nuevo: saldo a favor o depósitos ya registrados.</p>}
          </Seccion>
        </div>

        <Seccion titulo="Mes por mes">
            <table className="sin-cajas w-full text-sm max-sm:text-xs">
              <thead>
                <tr className="bg-[#132c4b] text-xs text-white">
                  {["Mes", "Al inicio", "Vencido nuevo", "Recuperado", "% recuperado", "Otros", "Al cierre", "Casas"].map((t, k) => (
                    <th key={t} scope="col" className={`px-2 py-1 ${k ? "text-right" : "text-left"} ${[1, 4, 5, 7].includes(k) ? "max-sm:hidden" : ""}`}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.porMes.map((m) => (
                  <tr key={m.clave} className="break-inside-avoid border-b border-line">
                    <td className="px-2 py-1 font-semibold">{m.mes}</td>
                    <td className="px-2 py-1 !text-right tabular-nums max-sm:hidden!">{mxn(m.inicio)}</td>
                    <td className="px-2 py-1 !text-right tabular-nums">{mxn(m.nuevo)}</td>
                    <td className="px-2 py-1 !text-right tabular-nums">{mxn(m.recuperado)}</td>
                    <td className="px-2 py-1 !text-right tabular-nums max-sm:hidden!">{m.porcentaje === null ? "" : `${m.porcentaje.toFixed(1)} %`}</td>
                    <td className="px-2 py-1 !text-right tabular-nums max-sm:hidden!">{m.otros ? `${m.otros > 0 ? "−" : "+"} ${mxn(Math.abs(m.otros))}` : ""}</td>
                    <td className="px-2 py-1 !text-right font-semibold tabular-nums">{mxn(m.cierre)}</td>
                    <td className="px-2 py-1 !text-right tabular-nums max-sm:hidden!">{m.casas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          <p className="mt-2 text-xs text-mute max-sm:hidden">El % de cada mes es sobre lo vencido al empezarlo. «Otros» son cuotas canceladas, ajustadas, marcadas como pagadas sin recibo o con plazo pendiente.</p>
        </Seccion>

        <div className={`grid gap-x-8 ${r.porMes.length > 6 ? "" : "sm:grid-cols-2 print:grid-cols-2"}`}>
          <Seccion titulo="Recuperado y vencido nuevo">
            <BarrasPorMes datos={r.porMes.map((m) => ({ mes: m.mes, valores: [m.recuperado, m.nuevo] }))} series={[["Recuperado", VERDE], ["Vencido nuevo", NARANJA]]} />
          </Seccion>
          <Seccion titulo="Cartera vencida al cierre de cada mes">
            <BarrasPorMes datos={r.porMes.map((m) => ({ mes: m.mes, valores: [m.cierre] }))} series={[["Vencido", MARINO]]} />
          </Seccion>
        </div>

        <CarteraPorTipo antiguedad={r.antiguedadPorTipo} tipos={r.tipos} total={r.cierre} corte={cierreTexto} />

        <Seccion titulo="Casas que pagaron todo lo vencido" nota={`Tuvieron adeudo en el periodo y no deben nada vencido ${cierreTexto}`}>
          {alCorriente.length === 0 ? (
            <p className="text-sm">Ninguna en el periodo.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5 text-sm">
              {alCorriente.map((c) => (
                <li key={c.unidad} className="break-inside-avoid rounded-md bg-green-soft px-2.5 py-1"><strong>{c.unidad}</strong> · {pesos(c.recuperado)}</li>
              ))}
            </ul>
          )}
        </Seccion>

        <Seccion titulo={`Casas con adeudo ${cierreTexto}`} nota={`${casasDe(conAdeudo.length)}; ${r.casasDosOMas} ${r.casasDosOMas === 1 ? "debe" : "deben"} dos o más cuotas ordinarias, o una extraordinaria. El total suma solo las casas de esta lista.${casasDesde}`}>
          {conAdeudo.length === 0 ? (
            <p className="text-sm">Ninguna casa tiene adeudos vencidos.</p>
          ) : (
            <table className="sin-cajas w-full text-sm max-sm:text-[13px]">
              <thead>
                <tr className="bg-[#132c4b] text-xs text-white">
                  <th className="px-2 py-1 text-left">Casa</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Al inicio</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Nuevo</th>
                  <th className="px-2 py-1 text-right">Pagó</th>
                  <th className="px-2 py-1 text-right">Debe</th>
                  <th className="px-2 py-1 text-right max-sm:hidden">Meses</th>
                  <th className="px-2 py-1 text-left">Situación</th>
                </tr>
              </thead>
              <tbody>
                {conAdeudo.map((c) => (
                  <tr key={c.unidad} className="break-inside-avoid border-b border-line">
                    <td className="px-2 py-1 print:py-px font-extrabold">{c.unidad}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums max-sm:hidden!">{c.inicio ? mxn(c.inicio) : ""}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums max-sm:hidden!">{c.nuevo ? mxn(c.nuevo) : ""}</td>
                    <td className="px-2 py-1 print:py-px !text-right tabular-nums">{c.recuperado ? mxn(c.recuperado) : ""}</td>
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
                  <td className="px-2 py-1.5 !text-right tabular-nums max-sm:hidden!">{mxn(sumaCasas("nuevo"))}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(sumaCasas("recuperado"))}</td>
                  <td className="px-2 py-1.5 !text-right tabular-nums">{mxn(sumaCasas("cierre"))}</td>
                  <td className="max-sm:hidden!" />
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </Seccion>

        <section className="mt-6 break-inside-avoid border-t border-line pt-3 text-xs text-mute print:mt-2 print:pt-1.5 print:text-[10.5px] print:leading-snug">
          <h2 className="text-sm font-extrabold">Qué criterio usa</h2>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Suma los meses del año, de lo vencido al iniciar el primero a lo vencido al cerrar el último.</li>
            <li>Está vencida toda cuota que no se pagó completa al terminar su mes de pago. Recuperado son los pagos a cuotas que ya estaban vencidas al empezar el mes en que se pagaron.</li>
            {r.historico && <li>De {soloMes(r.historico.desde)} a {soloMes(r.historico.hasta)}, lo recuperado es lo que bajó lo vencido entre un corte y el siguiente, o los recibos si ya los había.</li>}
            <li>El % del año es lo recuperado entre lo vencido al inicio más lo que venció después; no es el promedio de los meses.</li>
            <li>Si un pago o una cuota se corrige después, este reporte se recalcula.</li>
          </ul>
          <p className="mt-2">Contiene adeudos por casa: es para la administración de {condominio.nombre}, no para compartir con residentes. Generado por Condomia.</p>
        </section>
      </article>
    </div>
  );
}
