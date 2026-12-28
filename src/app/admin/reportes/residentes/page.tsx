import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { MESES, mxn } from "@/lib/finanzas";
import { cargarInforme, mesesInforme, mesValido, nombreMesLargo } from "@/lib/informe-residentes";
import { EncabezadoDocumento } from "@/app/encabezado-documento";
import { AZUL, Barras, BarrasPorMes, NARANJA, NEUTRO, pesos, Seccion, Tarjeta } from "@/app/piezas-informe";
import { BotonImprimir } from "../../qr";
import { botonPrimario, botonSecundario, campo } from "../../ui";

export const metadata = { title: "Informe mensual a residentes · Administración" };

const corto = (n: number) => `$${Math.round(n / 1000).toLocaleString("es-MX")} mil`;

/** Informe mensual para residentes: finanzas del mes, morosidad por casa sin nombres, casas bloqueadas, mantenimiento y avisos. Se imprime o se guarda en PDF; no se envía solo. */
export default async function InformeMensual({ searchParams }: { searchParams: Promise<{ mes?: string; casas?: string }> }) {
  const { mes: pedido, casas } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const meses = mesesInforme();
  const mes = mesValido(pedido) && meses.includes(pedido) ? pedido : meses[0];
  const conLista = casas !== "no";
  const r = await cargarInforme(supabase, condominioId, mes);
  const periodo = nombreMesLargo(mes);
  const sobra = r.totalIngresos - r.totalGastos;
  const presTotal = r.presupuesto.reduce((s, p) => s + p.presupuesto, 0);
  const realTotal = r.presupuesto.reduce((s, p) => s + p.real, 0);
  const corte = fechaCorta(`${r.corte}T12:00:00`);
  const maxPres = Math.max(1, ...r.presupuesto.flatMap((p) => [p.presupuesto, p.real]));

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-4 space-y-3 print:hidden">
        <Link href="/admin/reportes" className="inline-flex min-h-11 items-center text-sm underline">← Reportes</Link>
        <form method="get" className="grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="text-sm font-semibold">
            Mes
            <select key={mes} name="mes" defaultValue={mes} className={campo}>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {nombreMesLargo(m)}{m === meses[meses.length - 1] ? " (en curso)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Morosidad y bloqueos
            <select key={conLista ? "si" : "no"} name="casas" defaultValue={conLista ? "si" : "no"} className={campo}>
              <option value="si">Con la lista por casa, sin nombres</option>
              <option value="no">Solo totales</option>
            </select>
          </label>
          <button className={botonSecundario}>Ver</button>
        </form>
        {conLista && (
          <p className="rounded-xl bg-amber-soft p-3 text-sm text-amber">
            <strong>Antes de compartirlo:</strong> el número de casa permite saber de quién es el adeudo. Revisa tu reglamento y tu aviso de privacidad, o elige «Solo totales».
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <BotonImprimir className={botonPrimario} />
          <a href={`/admin/reportes/residentes/excel?mes=${mes}${conLista ? "" : "&casas=no"}`} className={`${botonSecundario} inline-flex items-center`}>Descargar Excel</a>
          <span className="text-sm text-mute">Nada se envía solo: tú decides cuándo y a quién.</span>
        </div>
      </div>

      <article className="papel rounded-xl border border-line p-4 sm:p-8">
        <EncabezadoDocumento condominio={condominio} titulo={`Informe mensual a residentes · ${periodo}`} nota={`Generado el ${corte}${r.enCurso ? " · mes en curso, cifras parciales" : ""}`} />

        <p className="text-base leading-relaxed">
          En {periodo} entraron <strong>{pesos(r.totalIngresos)}</strong> y se gastaron <strong>{pesos(r.totalGastos)}</strong>: {sobra >= 0 ? "sobraron" : "faltaron"} <strong>{pesos(Math.abs(sobra))}</strong>. {r.enCurso ? "Hoy" : "Al terminar el mes"} el condominio {r.enCurso ? "tiene" : "tenía"} <strong>{pesos(r.saldoFinal)}</strong> en bancos y caja.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          <Tarjeta rotulo="Ingresos" valor={pesos(r.totalIngresos)} nota="cuotas y otros" color={AZUL} />
          <Tarjeta rotulo="Gastos" valor={pesos(r.totalGastos)} nota={`${r.gastos.length} categorías`} color={NARANJA} />
          <Tarjeta rotulo="Saldo en bancos" valor={pesos(r.saldoFinal)} nota={`empezó en ${pesos(r.saldoInicial)}`} color="#132c4b" />
          <Tarjeta rotulo="Cuotas cobradas" valor={r.cobranza.facturado > 0 ? `${r.cobranza.porcentaje.toFixed(0)} %` : "Sin cuotas"} nota={`${r.cobranza.pagadas} de ${r.cobranza.casas} casas`} color="#8cc56f" />
        </div>

        <div className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
          <div>
            <Seccion titulo="De dónde entró el dinero">
              {r.ingresos.length ? <Barras filas={r.ingresos} color={AZUL} total={["Total de ingresos", r.totalIngresos]} /> : <p className="text-sm text-mute">Sin ingresos registrados.</p>}
            </Seccion>
            <Seccion titulo="Últimos seis meses">
              <BarrasPorMes datos={r.tendencia.map((t) => ({ mes: t.mes, valores: [t.ingresos, t.gastos] }))} series={[["Ingresos", AZUL], ["Gastos", NARANJA]]} />
            </Seccion>
          </div>
          <Seccion titulo="En qué se gastó">
            {r.gastos.length ? <Barras filas={r.gastos} color={NARANJA} total={["Total de gastos", r.totalGastos]} /> : <p className="text-sm text-mute">Sin gastos registrados.</p>}
          </Seccion>
        </div>

        <div className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
          <Seccion titulo="Dinero disponible" nota={r.enCurso ? "Saldos de hoy" : "Saldos al cierre del mes"}>
            <Barras filas={r.cuentas} color="#132c4b" total={["Total en bancos y caja", r.saldoFinal]} />
            {r.fondos.length > 0 && (
              <div className="break-inside-avoid pt-4">
                <h3 className="text-sm font-extrabold">Ese dinero corresponde a</h3>
                <dl className="mt-1 text-sm">
                  {r.fondos.map((f) => (
                    <div key={f.nombre} className="flex justify-between gap-3 border-b border-line py-1">
                      <dt>{f.nombre}</dt>
                      <dd className="font-semibold tabular-nums">{mxn(f.monto)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </Seccion>
          <Seccion titulo="Por pagar a proveedores" nota={`Gastos aprobados sin pagar al ${corte}`}>
            {r.porPagar.length ? <Barras filas={r.porPagar} color={NEUTRO} total={["Total por pagar", r.porPagar.reduce((s, p) => s + p.monto, 0)]} /> : <p className="text-sm">No hay pagos pendientes a proveedores.</p>}
          </Seccion>
        </div>

        {r.presupuesto.length > 0 && (
          <Seccion titulo="Presupuesto del año contra lo gastado" nota={`Acumulado de enero a ${periodo.split(" ")[0]}: se ha usado ${presTotal > 0 ? Math.round((realTotal / presTotal) * 100) : 0} % de lo presupuestado para esos meses.`}>
            <p className="mb-1 flex flex-wrap gap-x-4 text-sm font-semibold">
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ background: NEUTRO }} />Presupuesto</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ background: NARANJA }} />Gastado</span>
            </p>
            <ul className="grid gap-x-8 text-sm sm:grid-cols-2 print:grid-cols-2">
              {r.presupuesto.map((p) => (
                <li key={p.categoria} className="break-inside-avoid py-1.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{p.categoria}</span>
                    <span className="shrink-0 text-xs tabular-nums"><strong className={p.real > p.presupuesto * 1.05 ? "text-red" : ""}>{corto(p.real)}</strong> de {corto(p.presupuesto)}</span>
                  </span>
                  {([[p.presupuesto, NEUTRO], [p.real, NARANJA]] as const).map(([v, c]) => (
                    <span key={c} aria-hidden className="mt-0.5 block h-1.5 rounded-r" style={{ width: `${Math.max(0.5, (v / maxPres) * 100)}%`, background: c }} />
                  ))}
                </li>
              ))}
            </ul>
          </Seccion>
        )}

        {r.proyectos.length > 0 && (
          <Seccion titulo="Proyectos con cuota extraordinaria">
            <ul className="text-sm">
              {r.proyectos.map((p) => (
                <li key={p.nombre} className="flex flex-wrap justify-between gap-x-4 border-b border-line py-1.5">
                  <strong>{p.nombre}</strong>
                  <span className="tabular-nums">Reunido {mxn(p.reunido)} · gastado {mxn(p.gastado)}{p.presupuesto !== null ? ` · presupuesto ${mxn(p.presupuesto)}` : ""}</span>
                </li>
              ))}
            </ul>
          </Seccion>
        )}

        <Seccion titulo="Cuotas y morosidad" nota={`Cuotas de ${periodo}: se han cobrado ${mxn(r.cobranza.cobrado)} de ${mxn(r.cobranza.facturado)}. Los adeudos son los que siguen abiertos al ${corte}, de meses ya terminados y con recargos.`}>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
            <Tarjeta rotulo="Casas con adeudo" valor={String(r.morosidad.length)} nota={`de ${r.cobranza.casas || "—"} casas`} color="#a1260f" />
            <Tarjeta rotulo="Adeudo total" valor={pesos(r.totalMora)} nota="con recargos" color="#a1260f" />
          </div>
          {r.morosidad.length === 0 ? (
            <p className="text-sm">Ninguna casa tiene adeudos de meses anteriores.</p>
          ) : conLista ? (
            <>
              <ul className="grid gap-x-6 text-sm sm:grid-cols-2 print:grid-cols-2">
                {[0, 1].map((col) => (
                  <li key={col} aria-hidden className={`${col ? "hidden sm:flex print:flex" : "flex"} justify-between gap-2 bg-[#132c4b] px-2 py-1 text-xs font-extrabold text-white`}>
                    <span className="w-20">Casa</span>
                    <span className="flex-1 text-center">Meses</span>
                    <span className="w-24 text-right">Adeudo</span>
                  </li>
                ))}
                {r.morosidad.map((x) => (
                  <li key={x.casa} className="flex break-inside-avoid justify-between gap-2 border-b border-line px-2 py-1">
                    <strong className="w-20 whitespace-nowrap">Casa {x.casa}{x.convenio ? " *" : ""}</strong>
                    <span className="flex-1 text-center sm:whitespace-nowrap">
                      {x.meses} {x.meses === 1 ? "mes" : "meses"}
                      <span className="block text-xs text-mute sm:ml-1 sm:inline print:ml-1 print:inline">desde {MESES[Number(x.desde.slice(5, 7)) - 1].toLowerCase()} {x.desde.slice(0, 4)}</span>
                    </span>
                    <span className="w-24 shrink-0 text-right font-semibold tabular-nums">{mxn(x.monto)}</span>
                  </li>
                ))}
              </ul>
              {r.morosidad.some((x) => x.convenio) && <p className="mt-2 text-xs text-mute">* Tiene convenio de pago.</p>}
            </>
          ) : (
            <p className="text-sm">Si tienes dudas sobre tu cuenta, revisa tu estado de cuenta en Condomia.</p>
          )}
        </Seccion>

        <Seccion titulo="Casas bloqueadas" nota="No pueden reservar áreas comunes ni generar pases de visita hasta ponerse al corriente o registrar el primer pago de un convenio autorizado.">
          {r.bloqueadas.length === 0 ? (
            <p className="text-sm">Ninguna casa está bloqueada.</p>
          ) : (
            <dl className="space-y-3 text-sm">
              {["Cuotas", "Fondo de reserva", "Cuotas y fondo de reserva"].map((motivo) => {
                const lista = r.bloqueadas.filter((b) => b.motivo === motivo);
                if (!lista.length) return null;
                return (
                  <div key={motivo} className="break-inside-avoid">
                    <dt className="font-extrabold">Por {motivo.toLowerCase()}: {lista.length} {lista.length === 1 ? "casa" : "casas"}</dt>
                    {conLista && (
                      <dd className="mt-1 flex flex-wrap gap-1.5">
                        {lista.map((b) => (
                          <span key={b.casa} className="rounded-md bg-red-soft px-2.5 py-1 font-extrabold text-red">{b.casa}</span>
                        ))}
                      </dd>
                    )}
                  </div>
                );
              })}
            </dl>
          )}
        </Seccion>

        {(r.incidencias.levantadas > 0 || r.incidencias.resueltas > 0 || r.servicios.length > 0) && (
          <Seccion titulo="Mantenimiento e incidencias">
            <div className="grid grid-cols-3 gap-2">
              <Tarjeta rotulo="Reportadas" valor={String(r.incidencias.levantadas)} nota="en el mes" color={AZUL} />
              <Tarjeta rotulo="Resueltas" valor={String(r.incidencias.resueltas)} nota="en el mes" color="#8cc56f" />
              <Tarjeta rotulo="Abiertas" valor={String(r.incidencias.abiertas)} nota="a hoy" color={NARANJA} />
            </div>
            {r.incidencias.categorias.length > 0 && <p className="mt-3 text-sm"><strong>De qué fueron:</strong> {r.incidencias.categorias.map(([k, n]) => `${k} (${n})`).join(", ")}.</p>}
            {r.servicios.length > 0 && <p className="mt-2 text-sm"><strong>Servicios realizados:</strong> {r.servicios.map(([k, n]) => (n > 1 ? `${k} (${n} veces)` : k)).join(", ")}.</p>}
          </Seccion>
        )}

        {(r.avisos.length > 0 || r.proximas.length > 0) && (
          <div className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
            {([["Avisos del mes", r.avisos], ["Próximas fechas", r.proximas]] as const).map(([titulo, lista]) => lista.length > 0 && (
              <Seccion key={titulo} titulo={titulo}>
                <ul className="text-sm">
                  {lista.map((a, k) => (
                    <li key={k} className="flex break-inside-avoid gap-3 border-b border-line py-1">
                      <span className="w-20 shrink-0 tabular-nums text-mute">{fechaCorta(a.fecha)}</span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">{a.titulo}</span>
                    </li>
                  ))}
                </ul>
              </Seccion>
            ))}
          </div>
        )}

        <p className="mt-6 border-t border-line pt-3 text-xs text-mute">Información para los condóminos de {condominio.nombre}. No la compartas fuera del condominio. Generado por Condomia.</p>
      </article>
    </div>
  );
}
