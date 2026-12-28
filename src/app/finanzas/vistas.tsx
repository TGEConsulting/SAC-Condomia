import { Fragment } from "react";
import { Enlace as Link } from "@/app/enlace";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cargarEstadoFinanciero,
  cargarMorosidad,
  cargarPresupuesto,
  ultimoMesCerrado,
  MESES,
  mxn,
  cargarMoraUnidades,
  type EstadoFinanciero,
  type Fila,
} from "@/lib/finanzas";
import { seriesEgresos, seriesIngresos, TableroMeses } from "./tablero";
import { VistaFondos } from "./fondos";
import { cargarFondos, NOMBRE_FONDO, USO_FONDO } from "@/lib/fondos";
import { FilaCorta, Renglon, Renglones } from "@/app/renglon";

const celda = "whitespace-nowrap border-b border-line px-2 py-1.5 text-right text-xs tabular-nums";
const etiqueta = "sticky left-0 z-10 whitespace-nowrap border-b border-line bg-surface px-2 py-1.5 text-left text-xs";

const num = (n: number) => (n === 0 ? "–" : n < 0 ? `-${mxn(-n)}` : mxn(n));
const clase = (n: number) => (n < 0 ? "text-red" : "");

function FilaTabla({ f, fuerte }: { f: Fila; fuerte?: boolean }) {
  return (
    <tr className={fuerte ? "bg-track font-extrabold" : ""}>
      <th scope="row" className={`${etiqueta} ${fuerte ? "bg-track font-extrabold" : "font-normal"}`}>
        {f.concepto}
      </th>
      {f.meses.map((v, i) => (
        <td key={i} className={`${celda} ${clase(v)}`}>
          {num(v)}
        </td>
      ))}
      <td className={`${celda} font-extrabold ${clase(f.total)}`}>{num(f.total)}</td>
    </tr>
  );
}

const suma = (m: number[]): Fila => ({ concepto: "", meses: m, total: m.reduce((a, b) => a + b, 0) });
const titulo = (t: string) => (
  <tr>
    <th colSpan={14} className="border-b border-line bg-blue-soft px-2 py-1.5 text-left text-xs font-extrabold text-blue">
      {t}
    </th>
  </tr>
);

function FilaMovil({ f, fuerte }: { f: Fila; fuerte?: boolean }) {
  const detalle = f.meses.some((v) => v !== 0);
  const cabecera = (
    <>
      <span className={fuerte ? "font-extrabold" : ""}>{f.concepto}</span>
      <span className={`tabular-nums ${fuerte ? "font-extrabold" : "font-semibold"} ${clase(f.total)}`}>{num(f.total)}</span>
    </>
  );
  if (!detalle) return <div className={`flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-sm ${fuerte ? "bg-track" : ""}`}>{cabecera}</div>;
  return (
    <details className={`border-b border-line text-sm ${fuerte ? "bg-track" : ""}`}>
      <summary className="con-flecha flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">{cabecera}</summary>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 px-3 pb-3 text-sm">
        {f.meses.map((v, i) => (
          <Fragment key={i}>
            <dt className="text-mute">{MESES[i]}</dt>
            <dd className={`text-right tabular-nums ${clase(v)}`}>{num(v)}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}

function EstadoMovil({ ef }: { ef: EstadoFinanciero }) {
  const sec = (t: string) => <p className="border-b border-line bg-blue-soft px-3 py-1.5 text-xs font-extrabold text-blue">{t}</p>;
  return (
    <div className="border-2 border-navy bg-surface @3xl:hidden">
      <p className="border-b border-line bg-primary px-3 py-2 text-xs font-extrabold text-primary-foreground">Toca un concepto para ver el detalle por mes · {ef.anio}</p>
      {sec("INGRESOS")}
      {ef.ingresos.map((f) => (
        <FilaMovil key={f.concepto} f={f} />
      ))}
      <FilaMovil f={{ ...suma(ef.totalIngresos), concepto: "TOTAL INGRESOS" }} fuerte />
      {sec("GASTOS FIJOS")}
      {ef.fijos.map((f) => (
        <FilaMovil key={f.concepto} f={f} />
      ))}
      <FilaMovil f={{ ...suma(ef.subtotalFijos), concepto: "GASTOS FIJOS" }} fuerte />
      {sec("GASTOS VARIABLES")}
      {ef.variables.map((f) => (
        <FilaMovil key={f.concepto} f={f} />
      ))}
      <FilaMovil f={{ ...suma(ef.subtotalVariables), concepto: "GASTOS VARIABLES" }} fuerte />
      {ef.otros.some((f) => f.total !== 0) && (
        <>
          {sec("OTROS EGRESOS")}
          {ef.otros.map((f) => (
            <FilaMovil key={f.concepto} f={f} />
          ))}
          <FilaMovil f={{ ...suma(ef.subtotalOtros), concepto: "OTROS EGRESOS" }} fuerte />
        </>
      )}
      <FilaMovil f={{ ...suma(ef.totalGastos), concepto: "TOTAL GASTOS" }} fuerte />
      <FilaMovil f={{ ...suma(ef.flujo), concepto: "FLUJO" }} fuerte />
      {sec("RESUMEN BANCARIO (saldo al cierre de cada mes)")}
      {ef.cuentas.map((f) => (
        <FilaMovil key={f.concepto} f={f} />
      ))}
      <FilaMovil f={{ concepto: "SALDO", meses: ef.saldoFinal, total: ef.saldoFinal[11] }} fuerte />
    </div>
  );
}

export function TablaEstado({ ef }: { ef: EstadoFinanciero }) {
  return (
    <>
      <EstadoMovil ef={ef} />
      <TablaEstadoAncha ef={ef} />
    </>
  );
}

function TablaEstadoAncha({ ef }: { ef: EstadoFinanciero }) {
  return (
    <div className="hidden overflow-x-auto border-2 border-navy bg-surface @3xl:block">
      <table className="w-full min-w-[1100px] border-collapse">
        <thead className="bg-primary text-primary-foreground">
          <tr>
            <th className="sticky left-0 z-10 bg-primary px-2 py-2 text-left text-xs">CONCEPTO</th>
            {MESES.map((m) => (
              <th key={m} className="px-2 py-2 text-right text-xs">
                {m.toUpperCase()}
              </th>
            ))}
            <th className="px-2 py-2 text-right text-xs">TOTAL {ef.anio}</th>
          </tr>
        </thead>
        <tbody>
          {titulo("INGRESOS")}
          {ef.ingresos.map((f) => (
            <FilaTabla key={f.concepto} f={f} />
          ))}
          <FilaTabla f={{ ...suma(ef.totalIngresos), concepto: "TOTAL INGRESOS" }} fuerte />
          {titulo("GASTOS FIJOS")}
          {ef.fijos.map((f) => (
            <FilaTabla key={f.concepto} f={f} />
          ))}
          <FilaTabla f={{ ...suma(ef.subtotalFijos), concepto: "GASTOS FIJOS" }} fuerte />
          {titulo("GASTOS VARIABLES")}
          {ef.variables.map((f) => (
            <FilaTabla key={f.concepto} f={f} />
          ))}
          <FilaTabla f={{ ...suma(ef.subtotalVariables), concepto: "GASTOS VARIABLES" }} fuerte />
          {ef.otros.some((f) => f.total !== 0) && (
            <>
              {titulo("OTROS EGRESOS")}
              {ef.otros.map((f) => (
                <FilaTabla key={f.concepto} f={f} />
              ))}
              <FilaTabla f={{ ...suma(ef.subtotalOtros), concepto: "OTROS EGRESOS" }} fuerte />
            </>
          )}
          <FilaTabla f={{ ...suma(ef.totalGastos), concepto: "TOTAL GASTOS" }} fuerte />
          <FilaTabla f={{ ...suma(ef.flujo), concepto: "FLUJO" }} fuerte />
          {titulo("RESUMEN")}
          <FilaTabla f={{ concepto: "SALDO INICIAL", meses: ef.saldoInicial, total: ef.saldoInicial[0] }} />
          <FilaTabla f={{ ...suma(ef.totalIngresos), concepto: "TOTAL INGRESOS" }} />
          <FilaTabla f={{ ...suma(ef.totalGastos), concepto: "TOTAL EGRESOS" }} />
          <FilaTabla f={{ ...suma(ef.flujo), concepto: "FLUJO" }} />
          <FilaTabla f={{ concepto: "SALDO", meses: ef.saldoFinal, total: ef.saldoFinal[11] }} fuerte />
          {titulo("RESUMEN BANCARIO (saldo al cierre de cada mes)")}
          {ef.cuentas.map((f) => (
            <FilaTabla key={f.concepto} f={f} />
          ))}
          <FilaTabla f={{ concepto: "Total", meses: ef.saldoFinal, total: ef.saldoFinal[11] }} fuerte />
        </tbody>
      </table>
    </div>
  );
}

const MES_CORTO = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return `${MESES[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`;
};

type FilaMor = { periodo: string; etiqueta: string | null; facturado: number; cobrado: number };

const pct = (facturado: number, cobrado: number) => (facturado ? Math.round(((facturado - cobrado) / facturado) * 1000) / 10 : 0);
const resumen = (filas: FilaMor[]) => {
  const facturado = filas.reduce((a, m) => a + m.facturado, 0);
  const cobrado = filas.reduce((a, m) => a + m.cobrado, 0);
  return { facturado, cobrado, pendiente: facturado - cobrado };
};
/** Cambio en puntos porcentuales de cada mes contra otra serie (null = el mes no estaba antes). */
const cambios = (actual: FilaMor[], antes: FilaMor[]) => {
  const previo = new Map(antes.map((m) => [m.periodo, pct(m.facturado, m.cobrado)]));
  return new Map(actual.map((m) => [m.periodo, previo.has(m.periodo) ? Math.round((pct(m.facturado, m.cobrado) - (previo.get(m.periodo) as number)) * 10) / 10 : null]));
};
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Cambio: bajar la morosidad (o lo pendiente) es bueno y sube en verde; subir es malo y va en rojo. */
function Delta({ valor, tipo }: { valor: number | null; tipo: "puntos" | "dinero" }) {
  if (valor === null) return <span className="text-xs text-mute">mes nuevo</span>;
  if (Math.abs(valor) < 0.05) return <span className="text-xs text-mute">sin cambio</span>;
  const baja = valor < 0;
  const texto = tipo === "puntos" ? `${Math.abs(valor)} pts` : mxn(Math.abs(valor));
  return (
    <span className={`text-xs font-extrabold ${baja ? "text-verde-texto" : "text-red"}`}>
      {baja ? "▼" : "▲"} {texto}
    </span>
  );
}

/** Barras de morosidad por mes; las de meses por venir van en gris y no deforman la escala. */
function GraficaMorosidad({ filas, inicioMes, escala }: { filas: FilaMor[]; inicioMes: string; escala?: number }) {
  const serie = filas.filter((m) => !m.etiqueta).map((m) => ({ ...m, porcentaje: pct(m.facturado, m.cobrado) }));
  if (serie.length === 0) return null;
  const tope = escala ?? Math.max(10, Math.ceil(Math.max(0, ...serie.filter((m) => m.periodo <= inicioMes).map((m) => m.porcentaje)) / 5) * 5);
  const color = (p: number) => (p >= 15 ? "var(--red)" : p >= 10 ? "var(--orange)" : "var(--tge-color-success)");
  return (
    // Cabe en el ancho de la pantalla (sin desplazarse de lado): las barras se angostan en celular.
    <div>
      <div role="img" aria-label={`Morosidad por mes: ${serie.map((m) => `${MES_CORTO(m.periodo)} ${m.porcentaje} por ciento`).join(", ")}`} className="relative ml-7 h-52 sm:ml-10 sm:h-60">
        {Array.from({ length: tope / 5 + 1 }, (_, i) => i * 5).map((g) => (
          <div key={g} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(g / tope) * 100}%` }}>
            <span className="absolute -left-7 w-6 -translate-y-1/2 text-right text-[10px] text-mute sm:-left-10 sm:w-8 sm:text-xs">{g}%</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-0.5 px-0.5 sm:gap-1.5 sm:px-1">
          {serie.map((m) => (
            <div key={m.periodo} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${MES_CORTO(m.periodo)}: ${m.porcentaje} %`}>
              <span className="mb-0.5 text-center text-[9px] font-extrabold leading-none tracking-tighter tabular-nums sm:text-xs sm:tracking-normal">{m.porcentaje}</span>
              <div className="w-full rounded-t-md" style={{ height: `${Math.min(100, (m.porcentaje / tope) * 100)}%`, minHeight: 2, background: m.periodo > inicioMes ? "var(--mute)" : color(m.porcentaje), opacity: m.periodo > inicioMes ? 0.45 : 1 }} />
            </div>
          ))}
        </div>
      </div>
      <div className="ml-7 mt-1 flex gap-0.5 px-0.5 sm:ml-10 sm:gap-1.5 sm:px-1">
        {serie.map((m) => (
          <span key={m.periodo} className="min-w-0 flex-1 text-center text-[10px] capitalize leading-tight text-mute sm:text-xs">
            {MES_CORTO(m.periodo).split("-").map((t) => (<span key={t} className="block">{t}</span>))}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Una gráfica por año, todas con la misma escala. El 'Adm. anterior' no entra en las barras. */
function GraficasPorAnio({ filas, inicioMes, nivel: Encabezado = "h4" }: { filas: FilaMor[]; inicioMes: string; nivel?: "h3" | "h4" }) {
  const serie = filas.filter((m) => !m.etiqueta);
  const escala = Math.max(10, Math.ceil(Math.max(0, ...serie.filter((m) => m.periodo <= inicioMes).map((m) => pct(m.facturado, m.cobrado))) / 5) * 5);
  const anios = [...new Set(serie.map((m) => m.periodo.slice(0, 4)))];
  return (
    <div className="space-y-4">
      {anios.map((a) => {
        const delAnio = serie.filter((m) => m.periodo.startsWith(a));
        const hechos = delAnio.filter((m) => m.periodo <= inicioMes);
        const promedio = hechos.length ? Math.round((hechos.reduce((t, m) => t + pct(m.facturado, m.cobrado), 0) / hechos.length) * 10) / 10 : null;
        return (
          <div key={a}>
            <Encabezado className="mb-1 text-base font-extrabold">
              {a}
              {promedio !== null && <span className="ml-2 text-sm font-semibold text-mute">promedio {promedio}%</span>}
            </Encabezado>
            <GraficaMorosidad filas={delAnio} inicioMes={inicioMes} escala={escala} />
          </div>
        );
      })}
    </div>
  );
}

/** Promedio de morosidad con los meses ya empezados (sin los meses por venir), total y por año. */
function PromedioMorosidad({ filas, inicioMes }: { filas: FilaMor[]; inicioMes: string }) {
  const hechos = filas.filter((m) => !m.etiqueta && m.periodo <= inicioMes);
  if (hechos.length === 0) return null;
  const resumirAnio = (lista: FilaMor[]) => ({
    meses: lista.length,
    simple: Math.round((lista.reduce((t, m) => t + pct(m.facturado, m.cobrado), 0) / lista.length) * 10) / 10,
    ponderado: pct(lista.reduce((t, m) => t + m.facturado, 0), lista.reduce((t, m) => t + m.cobrado, 0)),
  });
  const total = resumirAnio(hechos);
  const anios = [...new Set(hechos.map((m) => m.periodo.slice(0, 4)))].map((a) => ({ anio: a, ...resumirAnio(hechos.filter((m) => m.periodo.startsWith(a))) }));
  return (
    <div className="grid gap-3 @2xl:grid-cols-4">
      <div className="border-2 border-navy bg-bg p-3">
        <p className="text-xs font-semibold text-mute">Promedio total ({total.meses} meses)</p>
        <p className="text-3xl font-extrabold">{total.simple}%</p>
        <p className="text-xs text-mute">ponderado por monto: {total.ponderado}%</p>
      </div>
      {anios.map((a) => (
        <div key={a.anio} className="border-2 border-line bg-bg p-3">
          <p className="text-xs font-semibold text-mute">
            {a.anio} ({a.meses} {a.meses === 1 ? "mes" : "meses"})
          </p>
          <p className="text-2xl font-extrabold">{a.simple}%</p>
          <p className="text-xs text-mute">ponderado: {a.ponderado}%</p>
        </div>
      ))}
    </div>
  );
}

type Vista = "estado" | "fondos" | "morosidad" | "unidades" | "detalle" | "presupuesto";

/** Presupuesto contra gasto real, agrupado como el estado financiero, y contra la cobranza supuesta. */
export async function VistaPresupuesto({ supabase, condominioId, anio }: { supabase: SupabaseClient; condominioId: string; anio: number }) {
    const mesCerrado = ultimoMesCerrado(anio);
    const [pres, morAnio, { data: cuotasAnio }, fo, { data: recuperados }] = await Promise.all([
      cargarPresupuesto(supabase, condominioId, anio, mesCerrado),
      cargarMorosidad(supabase, condominioId, `${anio}-01-01`),
      supabase.from("cuotas").select("periodo, monto").eq("condominio_id", condominioId).eq("tipo", "ordinaria").neq("estado", "cancelada").gte("periodo", `${anio}-01-01`).lte("periodo", `${anio}-12-31`).limit(5000),
      cargarFondos(supabase, condominioId, anio),
      // Adeudos de años anteriores que los morosos pagan durante el año: dinero real que la cobranza supuesta no considera.
      supabase.from("abonos").select("monto, fecha, cuotas!inner(tipo, periodo)").eq("condominio_id", condominioId).eq("sin_ingreso", false).gte("fecha", `${anio}-01-01`).lte("fecha", `${anio}-12-31`).lt("cuotas.periodo", `${anio}-01-01`).in("cuotas.tipo", ["ordinaria", "fondo_reserva"]).limit(10000),
    ]);
    // Recuperado por fondo: las cuotas ordinarias van al fondo ordinario y las de fondo de reserva a la reserva.
    const recuperado = { ordinario: 0, reserva: 0, ordinarioAcum: 0, reservaAcum: 0 };
    for (const r of (recuperados ?? []) as unknown as { monto: number; fecha: string; cuotas: { tipo: string } | { tipo: string }[] }[]) {
      const tipo = Array.isArray(r.cuotas) ? r.cuotas[0]?.tipo : r.cuotas?.tipo;
      const fondo = tipo === "fondo_reserva" ? "reserva" : "ordinario";
      const monto = Number(r.monto);
      recuperado[fondo] += monto;
      if (Number(r.fecha.slice(5, 7)) <= mesCerrado) recuperado[`${fondo}Acum`] += monto;
    }
    const recuperadoAnual = recuperado.ordinario + recuperado.reserva;
    const recuperadoAcum = recuperado.ordinarioAcum + recuperado.reservaAcum;
    // Fondo de reserva acumulado al iniciar el año: además de la cuota ordinaria, cubre gastos variables.
    const reservaInicial = Math.max(0, fo.fondos.find((f) => f.fondo === "reserva")?.saldoAnterior ?? 0);
    // Cobranza supuesta: la cuota ordinaria facturada de cada mes menos 15 % de morosidad.
    const MOROSIDAD_SUPUESTA = 0.15;
    const facturadoMes = Array.from({ length: 12 }, () => 0);
    const cobradoMes = Array.from({ length: 12 }, () => 0);
    const conSerie = new Set<number>();
    for (const m of morAnio) {
      if (!m.periodo.startsWith(`${anio}-`)) continue;
      const i = Number(m.periodo.slice(5, 7)) - 1;
      facturadoMes[i] = m.facturado;
      cobradoMes[i] = m.cobrado;
      conSerie.add(i);
    }
    // Meses que la serie no trae (por ejemplo, el año siguiente): lo facturado en las cuotas.
    for (const q of (cuotasAnio ?? []) as { periodo: string; monto: number }[]) {
      const i = Number(q.periodo.slice(5, 7)) - 1;
      if (!conSerie.has(i)) facturadoMes[i] += Number(q.monto);
    }
    // Meses que aún no tienen cuotas generadas: se estiman con la última cuota ordinaria facturada del año.
    const ultimoFacturado = [...facturadoMes].reverse().find((v) => v > 0) ?? 0;
    const estimados = facturadoMes.filter((v) => v <= 0).length;
    for (let i = 0; i < 12; i++) if (facturadoMes[i] <= 0) facturadoMes[i] = ultimoFacturado;
    const supuestaAnual = facturadoMes.reduce((a, b) => a + b, 0) * (1 - MOROSIDAD_SUPUESTA);
    const supuestaAcum = facturadoMes.slice(0, mesCerrado).reduce((a, b) => a + b, 0) * (1 - MOROSIDAD_SUPUESTA);
    const cobradoAcum = cobradoMes.slice(0, mesCerrado).reduce((a, b) => a + b, 0);
    // Agrupado como en el estado financiero: gastos fijos, gastos variables y otros egresos, cada uno con su subtotal.
    const sumar = (filas: typeof pres) => {
      const mensual = filas.reduce((s, p) => s + p.mensual, 0);
      const presupuestoAcumulado = filas.reduce((s, p) => s + p.presupuestoAcumulado, 0);
      const real = filas.reduce((s, p) => s + p.real, 0);
      return { mensual, presupuestoAcumulado, real, diferencia: presupuestoAcumulado - real, porcentaje: presupuestoAcumulado > 0 ? Math.round((real / presupuestoAcumulado) * 1000) / 10 : null };
    };
    const gruposPres = [
      { tipo: "fijo", titulo: "Gastos fijos" },
      { tipo: "variable", titulo: "Gastos variables" },
      { tipo: "otro", titulo: "Otros egresos" },
    ]
      .map((g) => ({ ...g, filas: pres.filter((p) => p.tipo === g.tipo) }))
      .filter((g) => g.filas.length > 0);
    const totalPres = sumar(pres);
    const variables = sumar(pres.filter((p) => p.tipo === "variable"));
    const disponible = {
      mensual: supuestaAnual / 12 + reservaInicial / 12,
      anual: supuestaAnual + reservaInicial + recuperadoAnual,
      acumulado: supuestaAcum + (reservaInicial * mesCerrado) / 12 + recuperadoAcum,
    };
    const filaCobranza = (etiqueta: string, mensual: number, anual: number, acumulado: number, clase = "border-b border-line") => (
      <tr className={clase}>
        <FilaCorta titulo={etiqueta} valor={mxn(anual)} />
        <td className="px-3 py-2 font-semibold">{etiqueta}</td>
        <td className="px-3 py-2">{mxn(mensual)}</td>
        <td className="px-3 py-2">{mxn(anual)}</td>
        <td className="px-3 py-2">{mxn(acumulado)}</td>
      </tr>
    );
    const pct = (v: number | null) => (v === null ? "–" : `${v}%`);
    const fila = (key: string, etiqueta: string, p: ReturnType<typeof sumar>, clase: string, celda = "font-semibold") => (
      <tr key={key} className={clase}>
        <td className={`px-3 py-2 ${celda}`}>{etiqueta}</td>
        <td className="px-3 py-2">{mxn(p.mensual)}</td>
        <td className="px-3 py-2">{mxn(p.mensual * 12)}</td>
        <td className="px-3 py-2">{mxn(p.presupuestoAcumulado)}</td>
        <td className="px-3 py-2">{mxn(p.real)}</td>
        <td className={`px-3 py-2 font-extrabold ${p.diferencia < 0 ? "text-red" : ""}`}>{mxn(p.diferencia)}</td>
        <td className={`px-3 py-2 ${p.porcentaje !== null && p.porcentaje > 100 ? "font-extrabold text-red" : ""}`}>{pct(p.porcentaje)}</td>
      </tr>
    );
    const tarjeta = (key: string, titulo: string, p: ReturnType<typeof sumar>, clase = "") => (
      <Renglon
        key={key}
        className={clase}
        titulo={titulo}
        detalle={`Gastado ${mxn(p.real)} de ${mxn(p.presupuestoAcumulado)}`}
        valor={<span className={p.porcentaje !== null && p.porcentaje > 100 ? "text-red" : ""}>{pct(p.porcentaje)}</span>}
      >
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
          <dt className="text-mute">Presupuesto mensual</dt>
          <dd className="text-right font-semibold">{mxn(p.mensual)}</dd>
          <dt className="text-mute">Presupuesto anual</dt>
          <dd className="text-right font-semibold">{mxn(p.mensual * 12)}</dd>
          <dt className="text-mute">Presupuesto acumulado</dt>
          <dd className="text-right font-semibold">{mxn(p.presupuestoAcumulado)}</dd>
          <dt className="text-mute">Gasto real</dt>
          <dd className="text-right font-semibold">{mxn(p.real)}</dd>
          <dt className="text-mute">Diferencia</dt>
          <dd className={`text-right font-extrabold ${p.diferencia < 0 ? "text-red" : ""}`}>{mxn(p.diferencia)}</dd>
        </dl>
      </Renglon>
    );
    // Sin cuotas del año no hay cobranza que suponer: mostrar ceros haría parecer que falta todo el dinero.
    const sinCuotas = ultimoFacturado <= 0;
    return (
      <div className="space-y-3">
        {sinCuotas ? (
          <section className="space-y-2 rounded-xl border border-line bg-surface p-4">
            <h3 className="text-lg">Aún no generas las cuotas de {anio}</h3>
            <p className="text-sm text-mute">Cuando las generes, aquí verás si lo que se espera cobrar alcanza para el presupuesto.</p>
          </section>
        ) : (
        <section className="space-y-2 border-2 border-navy bg-surface p-4">
          <h3 className="text-lg">¿Alcanza lo que se espera cobrar?</h3>
          <p className="text-sm text-mute">
            Se espera cobrar la cuota ordinaria de {anio} menos {Math.round(MOROSIDAD_SUPUESTA * 100)} % de morosidad.
            {estimados > 0 ? ` ${estimados === 1 ? "Un mes aún no tiene" : `${estimados} meses aún no tienen`} cuotas y se ${estimados === 1 ? "estima" : "estiman"} con ${mxn(ultimoFacturado)} al mes.` : ""}
          </p>
          <details>
            <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">
              <span>Cómo se calcula</span>
            </summary>
            <ul className="list-disc space-y-1 pb-2 pl-5 text-sm text-mute">
              <li>El fondo de reserva que había al 1 de enero ({mxn(reservaInicial)}) puede pagar gastos variables; se reparte entre los 12 meses.</li>
              <li>Lo que pagan los morosos de años anteriores se suma conforme entra: en «Anual», lo cobrado hasta hoy; en «Acumulado», lo de los meses terminados.</li>
              <li>La cobranza real es lo ya cobrado de la cuota ordinaria de los meses terminados.</li>
            </ul>
          </details>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
              <thead className="bg-primary text-primary-foreground">
                <tr>
                  {["Concepto", "Mensual", "Anual", "Acumulado"].map((h) => (
                    <th key={h} className="px-3 py-2 text-xs">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filaCobranza("Cobranza supuesta de la cuota ordinaria", supuestaAnual / 12, supuestaAnual, supuestaAcum)}
                {filaCobranza("Fondo de reserva acumulado (para gastos variables)", reservaInicial / 12, reservaInicial, (reservaInicial * mesCerrado) / 12)}
                <tr className="border-b border-line">
                  <FilaCorta titulo="Recuperado de adeudos de años anteriores (real)" valor={mxn(recuperadoAnual)} />
                  <td className="px-3 py-2 font-semibold">
                    Recuperado de adeudos de años anteriores (real)
                    <span className="block text-xs font-normal text-mute">
                      Fondo ordinario {mxn(recuperado.ordinario)} · Fondo de reserva {mxn(recuperado.reserva)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-mute">–</td>
                  <td className="px-3 py-2">{mxn(recuperadoAnual)}</td>
                  <td className="px-3 py-2">{mxn(recuperadoAcum)}</td>
                </tr>
                {filaCobranza("Total disponible", disponible.mensual, disponible.anual, disponible.acumulado, "border-b-2 border-navy bg-track font-extrabold")}
                {gruposPres.map((g) => {
                  const t = sumar(g.filas);
                  return <Fragment key={g.tipo}>{filaCobranza(g.titulo, t.mensual, t.mensual * 12, t.presupuestoAcumulado)}</Fragment>;
                })}
                {filaCobranza("Total de egresos presupuestados", totalPres.mensual, totalPres.mensual * 12, totalPres.presupuestoAcumulado, "border-b-2 border-navy bg-track font-extrabold")}
                <tr className="border-b-2 border-navy bg-primary/10 font-extrabold">
                  <td className="px-3 py-2">Diferencia (disponible − egresos)</td>
                  {[disponible.mensual - totalPres.mensual, disponible.anual - totalPres.mensual * 12, disponible.acumulado - totalPres.presupuestoAcumulado].map((v, k) => (
                    <td key={k} className={`px-3 py-2 ${v < 0 ? "text-red" : ""}`}>
                      {mxn(v)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold">Cobranza real de la cuota ordinaria</td>
                  <td className="px-3 py-2 text-mute">–</td>
                  <td className="px-3 py-2 text-mute">–</td>
                  <td className="px-3 py-2">{mxn(cobradoAcum)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {variables.mensual > 0 && (
            <p className="text-sm">
              El fondo de reserva cubre {Math.round(Math.min(1, reservaInicial / (variables.mensual * 12)) * 100)} % de los gastos variables del año ({mxn(variables.mensual * 12)}).
            </p>
          )}
        </section>
        )}
        <p className="text-sm text-mute">
          {mesCerrado > 0 ? `Acumulado de enero a ${MESES[mesCerrado - 1].toLowerCase()} de ${anio}; el mes en curso se incluye cuando termina.` : `Aún no termina ningún mes de ${anio}: el acumulado y el gasto real empiezan en cero.`} El presupuesto se captura en Presupuesto → Capturar.
        </p>
        <div className="space-y-4 @3xl:hidden">
          {pres.length === 0 && <p className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay presupuesto para {anio}.</p>}
          {gruposPres.map((g) => (
            <section key={g.tipo} className="space-y-2">
              <h3 className="text-lg">{g.titulo}</h3>
              <Renglones>
                {g.filas.map((p) => tarjeta(p.categoria, p.categoria, sumar([p])))}
                {tarjeta(`sub-${g.tipo}`, `Total ${g.titulo.toLowerCase()}`, sumar(g.filas), "bg-track")}
              </Renglones>
            </section>
          ))}
          {pres.length > 0 && <Renglones>{tarjeta("total", "Total de egresos", totalPres, "bg-track")}</Renglones>}
        </div>
        <div className="hidden overflow-x-auto border-2 border-navy bg-surface @3xl:block">
          <table className="w-full min-w-[860px] text-left text-sm tabular-nums">
            <thead className="bg-primary text-primary-foreground">
              <tr>
                {["Categoría", "Presupuesto mensual", "Presupuesto anual", "Presupuesto acumulado", "Gasto real", "Diferencia", "% ejercido"].map((h) => (
                  <th key={h} className="px-3 py-2 text-xs">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pres.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-4 text-mute">
                    Aún no hay presupuesto para {anio}.
                  </td>
                </tr>
              )}
              {gruposPres.map((g) => (
                <Fragment key={g.tipo}>
                  <tr className="bg-blue-soft">
                    <td colSpan={7} className="px-3 py-2 font-extrabold">
                      {g.titulo}
                    </td>
                  </tr>
                  {g.filas.map((p) => fila(p.categoria, p.categoria, sumar([p]), "border-b border-line", "pl-6"))}
                  {fila(`sub-${g.tipo}`, `Total ${g.titulo.toLowerCase()}`, sumar(g.filas), "border-b-2 border-navy bg-track font-extrabold", "font-extrabold")}
                </Fragment>
              ))}
              {pres.length > 0 && fila("total", "Total de egresos", totalPres, "bg-primary/10 font-extrabold", "font-extrabold")}
            </tbody>
          </table>
        </div>
      </div>
    );
}

export async function PanelFinanzas({
  supabase,
  condominioId,
  base,
  anio,
  vista: vistaPedida,
  comite = false,
}: {
  supabase: SupabaseClient;
  condominioId: string;
  base: string;
  anio: number;
  vista: Vista;
  /** Comité: solo Estado financiero, Fondos, promedios de morosidad y morosidad por unidad sin nombres; sin Excel. */
  comite?: boolean;
}) {
  // Al comité, una vista que no le corresponde lo lleva al Estado financiero.
  // El presupuesto de administración vive en su propio módulo (Presupuesto, debajo de Finanzas).
  const sinPresupuesto = comite || base === "/admin/finanzas";
  const vista: Vista = (comite && vistaPedida === "detalle") || (sinPresupuesto && vistaPedida === "presupuesto") ? "estado" : vistaPedida;
  const [anioMx, mesMx] = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).split("-").map(Number);
  const mesActual = anio === anioMx ? mesMx : 12;
  const enlace = (v: Vista, a = anio) => `${base}?vista=${v}&anio=${a}`;
  const pestana = (v: Vista, texto: string) => (
    <Link
      href={enlace(v)}
      aria-current={vista === v ? "page" : undefined}
      className={`flex min-h-11 shrink-0 touch-manipulation items-center border-b-4 px-3 font-extrabold active:bg-track ${vista === v ? "border-primary text-foreground" : "border-transparent text-mute hover:text-foreground"}`}
    >
      {texto}
    </Link>
  );

  let cuerpo: React.ReactNode;
  if (vista === "fondos") {
    cuerpo = <VistaFondos supabase={supabase} condominioId={condominioId} anio={anio} mesActual={mesActual} administrar={base === "/admin/finanzas" ? "/admin/finanzas/fondos" : undefined} />;
  } else if (vista === "morosidad") {
    const inicioMes = `${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date()).slice(0, 7)}-01`;
    const desde = `${anio - 1}-01-01`;
    // Tiempo real: incluye el mes en curso y se actualiza conforme se registran pagos
    const [morTodo, { cargos: enMora }] = await Promise.all([cargarMorosidad(supabase, condominioId, desde), cargarMoraUnidades(supabase, condominioId)]);
    // Solo meses ya terminados: lo del mes en curso (y lo por venir) todavía no está en mora.
    const mor = morTodo.filter((m) => m.periodo < inicioMes);
    // Lo que está en mora hoy (no pagado al terminar su mes), sin recargos, por año de la cuota y por tipo.
    const TIPOS_MORA = ["Mantenimiento", "Fondo de reserva", "Extraordinaria"] as const;
    const moraPorAnio = new Map<string, number[]>();
    for (const c of enMora) {
      const fila = moraPorAnio.get(c.fecha.slice(0, 4)) ?? [0, 0, 0];
      const i = TIPOS_MORA.indexOf(c.categoria as (typeof TIPOS_MORA)[number]);
      fila[i < 0 ? 0 : i] += c.cargo;
      moraPorAnio.set(c.fecha.slice(0, 4), fila);
    }
    const aniosMora = [...moraPorAnio.entries()].sort(([a], [b]) => a.localeCompare(b));
    const totMora = [0, 1, 2].map((i) => aniosMora.reduce((s, [, f]) => s + f[i], 0));
    const recargosMora = enMora.reduce((s, c) => s + c.recargo, 0);
    const { data: fotosData } = await supabase
      .from("morosidad_fotos")
      .select("fecha, periodo, etiqueta, facturado, cobrado, con_recargos")
      .eq("condominio_id", condominioId)
      .gte("periodo", desde)
      .order("fecha", { ascending: true })
      .order("periodo", { ascending: true });
    const grupos = new Map<string, { filas: FilaMor[]; conRecargos: boolean }>();
    for (const f of (fotosData ?? []) as { fecha: string; periodo: string; etiqueta: string | null; facturado: number | string; cobrado: number | string; con_recargos: boolean }[]) {
      const fila = { periodo: f.periodo, etiqueta: f.etiqueta, facturado: Number(f.facturado), cobrado: Number(f.cobrado) };
      const previo = grupos.get(f.fecha);
      grupos.set(f.fecha, { filas: [...(previo?.filas ?? []), fila], conRecargos: !!f.con_recargos });
    }
    const fotos = [...grupos.entries()].map(([fecha, g]) => ({ fecha, filas: g.filas, conRecargos: g.conRecargos }));
    const vivo: FilaMor[] = mor.map((m) => ({ periodo: m.periodo, etiqueta: m.etiqueta, facturado: m.facturado, cobrado: m.cobrado }));
    const ultimaFoto = fotos[fotos.length - 1];
    const tf = vivo.filter((m) => m.periodo <= inicioMes).reduce((a, m) => a + m.facturado, 0);
    const tc = vivo.filter((m) => m.periodo <= inicioMes).reduce((a, m) => a + m.cobrado, 0);
    const resumenFoto = ultimaFoto ? resumen(ultimaFoto.filas) : null;
    // El cambio contra la foto se mide solo con los meses que la foto ya traía (compara lo mismo con lo mismo)
    const comunes = new Set((ultimaFoto?.filas ?? []).map((m) => m.periodo));
    const resumenVivo = resumen(ultimaFoto ? vivo.filter((m) => comunes.has(m.periodo)) : vivo);
    const cambioVivo = ultimaFoto ? cambios(vivo, ultimaFoto.filas) : null;
    const fotosDesc = [...fotos].reverse();
    cuerpo = comite ? (
      <section className="space-y-3 border-2 border-navy bg-surface p-4">
        <h2 className="text-xl">Promedios de morosidad</h2>
        <p className="text-sm text-mute">Porcentaje de la cuota ordinaria que sigue sin cobrarse, con los meses ya empezados: promedio simple y ponderado por monto.</p>
        <PromedioMorosidad filas={vivo} inicioMes={inicioMes} />
        <h2 className="pt-2 text-xl">Morosidad de la cuota ordinaria por mes</h2>
        <p className="text-sm text-mute">En verde menos de 10 %, en naranja de 10 a 15 % y en rojo 15 % o más. El mes en curso no se incluye porque todavía no está en mora.</p>
        {/* El comité ve solo la gráfica del año elegido (sin la del año anterior). */}
        <GraficasPorAnio filas={vivo.filter((m) => m.periodo.startsWith(String(anio)))} inicioMes={inicioMes} nivel="h3" />
      </section>
    ) : (
      <div className="space-y-5">
        <section className="space-y-3 border-2 border-navy bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl">En tiempo real</h2>
            <span className="rounded-full bg-blue-soft px-3 py-0.5 text-xs font-semibold text-blue">se actualiza con cada pago</span>
          </div>
          <p className="text-sm text-mute">
            Porcentaje de la cuota ordinaria de cada mes ya terminado que sigue sin cobrarse (sin recargos). En verde menos de 10 %, en naranja de 10 a 15 % y en rojo 15 % o más. El mes en curso no se incluye porque todavía no está en mora.
          </p>
          <PromedioMorosidad filas={vivo} inicioMes={inicioMes} />
          <GraficasPorAnio filas={vivo} inicioMes={inicioMes} nivel="h3" />
          <div className="space-y-2">
            <h3 className="text-lg">En mora por año y tipo</h3>
            <p className="text-sm text-mute">
              Lo que hoy sigue sin pagarse de cuotas cuyo mes ya terminó, por año de la cuota (sin recargos). Recargos en mora aparte: {mxn(recargosMora)}.
            </p>
            {aniosMora.length === 0 ? (
              <p className="text-mute">No hay cantidades en mora.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
                  <thead className="bg-primary text-primary-foreground">
                    <tr>
                      {["Año", "Cuota ordinaria", "Fondo de reserva", "Cuota extraordinaria", "Total"].map((h) => (
                        <th key={h} className="px-3 py-2 text-xs">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {aniosMora.map(([a, f]) => (
                      <tr key={a} className="border-b border-line">
                        <FilaCorta titulo={a} valor={<span className="text-red">{mxn(f[0] + f[1] + f[2])}</span>} />
                        <td className="px-3 py-2 font-extrabold">{a}</td>
                        {f.map((v, i) => (
                          <td key={i} className="px-3 py-2">
                            {mxn(v)}
                          </td>
                        ))}
                        <td className="px-3 py-2 font-extrabold text-red">{mxn(f[0] + f[1] + f[2])}</td>
                      </tr>
                    ))}
                    <tr className="bg-track font-extrabold">
                      <FilaCorta titulo="Total" valor={<span className="text-red">{mxn(totMora[0] + totMora[1] + totMora[2])}</span>} />
                      <td className="px-3 py-2">Total</td>
                      {totMora.map((v, i) => (
                        <td key={i} className="px-3 py-2">
                          {mxn(v)}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-red">{mxn(totMora[0] + totMora[1] + totMora[2])}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {ultimaFoto && resumenFoto && (
            <p className="text-sm">
              Pendiente total de esos meses ahora: <strong>{mxn(resumenVivo.pendiente)}</strong> · en la foto del {fechaLarga(ultimaFoto.fecha)}: {mxn(resumenFoto.pendiente)} ·{" "}
              <Delta valor={resumenVivo.pendiente - resumenFoto.pendiente} tipo="dinero" />
            </p>
          )}
        </section>

        <div className="space-y-2 @3xl:hidden">
          {mor.length === 0 && <p className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay cuotas para mostrar.</p>}
          {mor.length > 0 && (
            <Renglones>
              {mor.map((m) => (
                <Renglon
                  key={m.periodo}
                  titulo={<span className="capitalize">{m.etiqueta ?? MES_CORTO(m.periodo)}</span>}
                  detalle={`Falta cobrar ${mxn(m.pendiente)}`}
                  valor={<span className={m.porcentaje >= 15 ? "text-red" : m.porcentaje >= 10 ? "text-orange-dark" : ""}>{m.porcentaje}%</span>}
                >
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums">
                    <dt className="text-mute">Cuotas</dt>
                    <dd className="text-right font-semibold">{mxn(m.facturado)}</dd>
                    <dt className="text-mute">Cobradas</dt>
                    <dd className="text-right font-semibold">{mxn(m.cobrado)}</dd>
                    <dt className="text-mute">Pendientes</dt>
                    <dd className="text-right font-semibold">{mxn(m.pendiente)}</dd>
                    {cambioVivo && (
                      <>
                        <dt className="text-mute">Cambio contra la foto</dt>
                        <dd className="text-right">
                          <Delta valor={cambioVivo.get(m.periodo) ?? null} tipo="puntos" />
                        </dd>
                      </>
                    )}
                  </dl>
                </Renglon>
              ))}
            </Renglones>
          )}
          {mor.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 border-2 border-navy bg-track p-3 font-extrabold">
              <span>Total</span>
              <span>
                {mxn(tf - tc)} · {tf ? Math.round(((tf - tc) / tf) * 1000) / 10 : 0}%
              </span>
            </div>
          )}
        </div>

        <div className="hidden overflow-x-auto border-2 border-navy bg-surface @3xl:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-primary text-primary-foreground">
              <tr>
                {["Mes", "Cuotas (sin recargos)", "Cuotas cobradas", "Pendientes de cobrar", "% de morosidad", ultimaFoto ? `Cambio vs foto del ${fechaLarga(ultimaFoto.fecha)}` : ""].filter(Boolean).map((h) => (
                  <th key={h} className="px-3 py-2 text-xs">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mor.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4 text-mute">
                    Aún no hay cuotas para mostrar.
                  </td>
                </tr>
              )}
              {[...new Set(mor.map((m) => m.periodo.slice(0, 4)))].map((anio) => {
                const delAnio = mor.filter((m) => m.periodo.startsWith(anio));
                const hechos = delAnio.filter((m) => !m.etiqueta && m.periodo <= inicioMes);
                const fa = hechos.reduce((t, m) => t + m.facturado, 0);
                const ca = hechos.reduce((t, m) => t + m.cobrado, 0);
                return (
                  <Fragment key={anio}>
                    <tr className="bg-track">
                      <td colSpan={6} className="px-3 py-1 text-xs font-extrabold">
                        {anio}
                      </td>
                    </tr>
                    {delAnio.map((m) => (
                      <tr key={m.periodo} className="border-b border-line">
                        <td className="px-3 py-2 font-semibold">
                          {m.etiqueta ?? MES_CORTO(m.periodo)}
                          {m.periodo === inicioMes && <span className="ml-2 rounded-full bg-blue-soft px-2 py-0.5 text-xs font-semibold text-blue">en curso</span>}
                          {m.periodo > inicioMes && <span className="ml-2 rounded-full bg-track px-2 py-0.5 text-xs font-semibold text-mute">por venir</span>}
                        </td>
                        <td className="px-3 py-2">{mxn(m.facturado)}</td>
                        <td className="px-3 py-2">{mxn(m.cobrado)}</td>
                        <td className="px-3 py-2">{mxn(m.pendiente)}</td>
                        <td className={`px-3 py-2 font-extrabold ${m.porcentaje >= 15 ? "text-red" : m.porcentaje >= 10 ? "text-orange-dark" : ""}`}>{m.porcentaje}%</td>
                        {cambioVivo && (
                          <td className="px-3 py-2">
                            <Delta valor={cambioVivo.get(m.periodo) ?? null} tipo="puntos" />
                          </td>
                        )}
                      </tr>
                    ))}
                    {hechos.length > 0 && (
                      <tr className="border-b-2 border-navy bg-bg text-xs font-extrabold">
                        <td className="px-3 py-1.5">Total {anio} (sin meses por venir)</td>
                        <td className="px-3 py-1.5">{mxn(fa)}</td>
                        <td className="px-3 py-1.5">{mxn(ca)}</td>
                        <td className="px-3 py-1.5">{mxn(fa - ca)}</td>
                        <td className="px-3 py-1.5">{pct(fa, ca)}%</td>
                        {cambioVivo && <td />}
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {mor.length > 0 && (
                <tr className="bg-track font-extrabold">
                  <td className="px-3 py-2">Total</td>
                  <td className="px-3 py-2">{mxn(tf)}</td>
                  <td className="px-3 py-2">{mxn(tc)}</td>
                  <td className="px-3 py-2">{mxn(tf - tc)}</td>
                  <td className="px-3 py-2">{tf ? Math.round(((tf - tc) / tf) * 1000) / 10 : 0}%</td>
                  {cambioVivo && resumenFoto && (
                    <td className="px-3 py-2">
                      <Delta valor={pct(resumenVivo.facturado, resumenVivo.cobrado) - pct(resumenFoto.facturado, resumenFoto.cobrado)} tipo="puntos" />
                    </td>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <h2 className="pt-2 text-xl">Fotos de cada 1.º de mes</h2>
        <p className="-mt-3 text-sm text-mute">
          Así quedó la morosidad el día 1 de cada mes (con los meses ya terminados). Se toma sola cada mes y se compara con la foto anterior.
        </p>
        {fotosDesc.length === 0 && <p className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay fotos.</p>}
        {fotosDesc.map((foto, i) => {
          const anterior = fotosDesc[i + 1];
          const r = resumen(foto.filas);
          const ra = anterior ? resumen(anterior.filas) : null;
          const comparable = !!anterior && anterior.conRecargos === foto.conRecargos;
          const dif = anterior && comparable ? cambios(foto.filas, anterior.filas) : null;
          const titulo = (
            <>
              Así quedó el {fechaLarga(foto.fecha)}
              {foto.conRecargos && <span className="ml-2 rounded-full bg-track px-2 py-0.5 text-xs font-semibold text-mute">incluye recargos</span>}
            </>
          );
          const contenido = (
            <>
              <GraficasPorAnio filas={foto.filas} inicioMes={foto.fecha} />
              <p className="text-sm">
                Pendiente total: <strong>{mxn(r.pendiente)}</strong> · morosidad {pct(r.facturado, r.cobrado)}%
                {anterior && !comparable && (
                  <span className="block text-xs text-mute">
                    No se compara con la foto del {fechaLarga(anterior.fecha)} porque una incluye recargos y la otra no.
                  </span>
                )}
                {anterior && ra && comparable && (
                  <>
                    {" "}
                    · vs la foto del {fechaLarga(anterior.fecha)}: <Delta valor={r.pendiente - ra.pendiente} tipo="dinero" />{" "}
                    (<Delta valor={pct(r.facturado, r.cobrado) - pct(ra.facturado, ra.cobrado)} tipo="puntos" />)
                  </>
                )}
              </p>
              {dif && (
                <details className="text-sm">
                  <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">Diferencia por mes contra la foto del {anterior ? fechaLarga(anterior.fecha) : ""}</summary>
                  <div className="mt-2 overflow-x-auto">
                    <table className="sin-cajas w-full text-left">
                      <thead className="bg-track text-xs">
                        <tr>
                          <th scope="col" className="px-2 py-1">Mes</th>
                          <th scope="col" className="px-2 py-1">% antes</th>
                          <th scope="col" className="px-2 py-1">% ahora</th>
                          <th scope="col" className="px-2 py-1">Cambio</th>
                        </tr>
                      </thead>
                      <tbody>
                        {foto.filas.filter((f) => !f.etiqueta).map((f) => {
                          const antes = anterior?.filas.find((x) => x.periodo === f.periodo);
                          return (
                            <tr key={f.periodo} className="border-b border-line">
                              <td className="px-2 py-1 font-semibold">{MES_CORTO(f.periodo)}</td>
                              <td className="px-2 py-1">{antes ? `${pct(antes.facturado, antes.cobrado)}%` : "—"}</td>
                              <td className="px-2 py-1">{pct(f.facturado, f.cobrado)}%</td>
                              <td className="px-2 py-1">
                                <Delta valor={dif.get(f.periodo) ?? null} tipo="puntos" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </>
          );
          // La foto más reciente va abierta; las anteriores se despliegan al tocarlas para no alargar la página.
          return i === 0 ? (
            <section key={foto.fecha} className="space-y-3 border-2 border-navy bg-surface p-4">
              <h3 className="text-lg">{titulo}</h3>
              {contenido}
            </section>
          ) : (
            <details key={foto.fecha} className="group border-2 border-navy bg-surface">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 p-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                <span>
                  <span className="block font-extrabold">{titulo}</span>
                  <span className="block text-sm text-mute">Pendiente {mxn(r.pendiente)} · morosidad {pct(r.facturado, r.cobrado)}%</span>
                </span>
                <span aria-hidden className="shrink-0 text-xl font-extrabold transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>
              </summary>
              <div className="space-y-3 px-4 pb-4">{contenido}</div>
            </details>
          );
        })}
      </div>
    );
  } else if (vista === "unidades") {
    const { unidades: filas } = await cargarMoraUnidades(supabase, condominioId);
    const tm = filas.reduce((s, x) => s + x.enMora, 0);
    const fecha = (f: string | null) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
    // El comité ve la morosidad por unidad sin nombres.
    const columnas = ["Unidad", ...(comite ? [] : ["Propietario"]), "Meses en mora", "En mora desde", "Cuota ordinaria", "Fondo de reserva", "Cuota extraordinaria", "Cantidad en mora", "Recargos (incluidos)", "Último pago"];
    const totalTipo = (k: "ordinaria" | "fondo" | "extraordinaria") => filas.reduce((s, x) => s + x[k], 0);
    cuerpo = (
      <div className="space-y-3">
        <p className="text-sm text-mute">
          Cantidades en mora a hoy: lo que no se pagó al terminar su mes de pago. {filas.length} unidades en mora por {mxn(tm)}. Lo del mes en curso todavía no está en mora y no se incluye.
        </p>
        <div className="space-y-2 @3xl:hidden">
          {filas.length === 0 && <p className="border-2 border-navy bg-surface p-4 text-mute">Ninguna unidad está en mora.</p>}
          {filas.length > 0 && (
            <Renglones>
              {filas.map((x) => (
                <Renglon
                  key={x.unidad}
                  titulo={`Unidad ${x.unidad}`}
                  detalle={[comite ? null : x.propietario, `${x.meses} ${x.meses === 1 ? "mes" : "meses"} en mora`].filter(Boolean).join(" · ")}
                  valor={<span className="text-red">{mxn(x.enMora)}</span>}
                >
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                    <dt className="text-mute">Meses en mora</dt>
                    <dd className="text-right font-semibold">{x.meses}</dd>
                    <dt className="text-mute">En mora desde</dt>
                    <dd className="text-right font-semibold capitalize">{MES_CORTO(`${x.desde}-01`)}</dd>
                    <dt className="text-mute">Cuota ordinaria</dt>
                    <dd className="text-right font-semibold">{mxn(x.ordinaria)}</dd>
                    <dt className="text-mute">Fondo de reserva</dt>
                    <dd className="text-right font-semibold">{mxn(x.fondo)}</dd>
                    <dt className="text-mute">Cuota extraordinaria</dt>
                    <dd className="text-right font-semibold">{mxn(x.extraordinaria)}</dd>
                    <dt className="text-mute">Recargos (incluidos)</dt>
                    <dd className="text-right font-semibold">{mxn(x.recargos)}</dd>
                    <dt className="text-mute">Último pago</dt>
                    <dd className="text-right font-semibold">{fecha(x.ultimoPago)}</dd>
                  </dl>
                </Renglon>
              ))}
            </Renglones>
          )}
        </div>
        <div className="hidden overflow-x-auto border-2 border-navy bg-surface @3xl:block">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="bg-primary text-primary-foreground">
              <tr>
                {columnas.map((h) => (
                  <th key={h} className="px-3 py-2 text-xs">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 && (
                <tr>
                  <td colSpan={columnas.length} className="p-4 text-mute">
                    Ninguna unidad está en mora.
                  </td>
                </tr>
              )}
              {filas.map((x) => (
                <tr key={x.unidad} className="border-b border-line">
                  <td className="px-3 py-2 font-extrabold">{x.unidad}</td>
                  {!comite && <td className="px-3 py-2">{x.propietario ?? "–"}</td>}
                  <td className="px-3 py-2">{x.meses}</td>
                  <td className="px-3 py-2 capitalize">{MES_CORTO(`${x.desde}-01`)}</td>
                  <td className="px-3 py-2">{mxn(x.ordinaria)}</td>
                  <td className="px-3 py-2">{mxn(x.fondo)}</td>
                  <td className="px-3 py-2">{mxn(x.extraordinaria)}</td>
                  <td className="px-3 py-2 font-extrabold text-red">{mxn(x.enMora)}</td>
                  <td className="px-3 py-2">{mxn(x.recargos)}</td>
                  <td className="px-3 py-2">{fecha(x.ultimoPago)}</td>
                </tr>
              ))}
              {filas.length > 0 && (
                <tr className="bg-track font-extrabold">
                  <td className="px-3 py-2" colSpan={comite ? 3 : 4}>
                    Total
                  </td>
                  <td className="px-3 py-2">{mxn(totalTipo("ordinaria"))}</td>
                  <td className="px-3 py-2">{mxn(totalTipo("fondo"))}</td>
                  <td className="px-3 py-2">{mxn(totalTipo("extraordinaria"))}</td>
                  <td className="px-3 py-2">{mxn(tm)}</td>
                  <td className="px-3 py-2">{mxn(filas.reduce((s, x) => s + x.recargos, 0))}</td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  } else if (vista === "detalle") {
    const { cargos: det } = await cargarMoraUnidades(supabase, condominioId);
    const grupos = new Map<string, typeof det>();
    det.forEach((d) => grupos.set(d.unidad, [...(grupos.get(d.unidad) ?? []), d]));
    const gt = det.reduce((s, d) => s + d.total, 0);
    cuerpo = (
      <div className="space-y-3">
        <p className="text-sm text-mute">
          Cantidades en mora: {grupos.size} unidades · {det.length} cargos no pagados al terminar su mes · total {mxn(gt)}. Lo del mes en curso todavía no está en mora. Es el mismo detalle que el Excel «Morosidad detallada».
        </p>
        {[...grupos.entries()].map(([unidad, filas]) => {
          const tc = filas.reduce((s, d) => s + d.cargo, 0);
          const tr = filas.reduce((s, d) => s + d.recargo, 0);
          return (
            <details key={unidad} className="border-2 border-navy bg-surface">
              <summary className="con-flecha flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2 font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                <span>
                  {unidad} · {filas[0].propietario ?? "Sin propietario"}
                </span>
                <span>{mxn(tc + tr)}</span>
              </summary>
              <ul className="divide-y divide-line border-t border-line text-sm @3xl:hidden">
                {filas.map((d, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 px-3 py-2">
                    <div>
                      <p className="font-semibold">{d.concepto}</p>
                      <p className="text-xs text-mute">
                        {new Date(`${d.fecha}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" })} · {d.categoria}
                        {d.recargo > 0 ? ` · recargo ${mxn(d.recargo)}` : ""}
                      </p>
                    </div>
                    <span className="font-extrabold">{mxn(d.total)}</span>
                  </li>
                ))}
                <li className="flex justify-between bg-track px-3 py-2 font-extrabold">
                  <span>TOTAL</span>
                  <span>{mxn(tc + tr)}</span>
                </li>
              </ul>
              <div className="hidden overflow-x-auto @3xl:block">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-track">
                    <tr>
                      {["Fecha", "Concepto", "Categoría", "Cargo en mora", "Recargo", "Total"].map((h) => (
                        <th key={h} className="px-3 py-2 text-xs">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((d, i) => (
                      <tr key={i} className="border-b border-line">
                        <td className="px-3 py-2">{new Date(`${d.fecha}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" })}</td>
                        <td className="px-3 py-2">{d.concepto}</td>
                        <td className="px-3 py-2">{d.categoria}</td>
                        <td className="px-3 py-2">{mxn(d.cargo)}</td>
                        <td className="px-3 py-2">{mxn(d.recargo)}</td>
                        <td className="px-3 py-2 font-extrabold">{mxn(d.total)}</td>
                      </tr>
                    ))}
                    <tr className="bg-track font-extrabold">
                      <td className="px-3 py-2" colSpan={3}>
                        TOTAL
                      </td>
                      <td className="px-3 py-2">{mxn(tc)}</td>
                      <td className="px-3 py-2">{mxn(tr)}</td>
                      <td className="px-3 py-2">{mxn(tc + tr)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
        {grupos.size === 0 && <p className="border-2 border-navy bg-surface p-4 text-mute">Ninguna unidad está en mora.</p>}
      </div>
    );
  } else if (vista === "presupuesto") {
    cuerpo = <VistaPresupuesto supabase={supabase} condominioId={condominioId} anio={anio} />;
  } else {
    const [ef, fo] = await Promise.all([cargarEstadoFinanciero(supabase, condominioId, anio), cargarFondos(supabase, condominioId, anio)]);
    // Hasta el inicio de la separación la cuota ordinaria pagó todo (lo cobrado para reserva se guarda aparte): un solo tablero.
    // Desde ese año cada fondo paga lo suyo: un tablero por fondo.
    const separado = `${anio}-12-31` >= fo.inicio;
    const sumaFondos = (campo: "totalIngresos" | "totalGastos") => Array.from({ length: 12 }, (_, i) => fo.fondos.reduce((s, f) => s + (f[campo][i] ?? 0), 0));
    const ordinario = fo.fondos.find((f) => f.fondo === "ordinario");
    const reservaAnio = (fo.fondos.find((f) => f.fondo === "reserva")?.totalIngresos ?? []).reduce((a, b) => a + b, 0);
    const ti = ef.totalIngresos.reduce((a, b) => a + b, 0);
    const tg = ef.totalGastos.reduce((a, b) => a + b, 0);
    cuerpo = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 @xl:gap-4 @5xl:grid-cols-4">
          {[
            ["Ingresos del año", mxn(ti)],
            ["Gastos del año", mxn(tg)],
            ["Flujo", mxn(ti - tg)],
            ["Saldo al cierre", mxn(ef.saldoFinal[mesActual - 1] ?? 0)],
          ].map(([e, v]) => (
            <div key={e} className="min-w-0 border-2 border-navy bg-surface p-3 shadow-[6px_6px_0_var(--navy)] @xl:p-4">
              <p className="text-sm font-semibold text-mute">{e}</p>
              <p className="text-base font-extrabold tabular-nums [overflow-wrap:anywhere] @xl:text-2xl">{v}</p>
            </div>
          ))}
        </div>
        {fo.error || !ordinario ? (
          <TableroMeses anio={anio} ingresos={ef.totalIngresos} egresos={ef.totalGastos} mesActual={mesActual} enCurso={anio === anioMx} />
        ) : separado ? (
          fo.fondos.map((f) => (
            <TableroMeses
              key={f.fondo}
              titulo={`${NOMBRE_FONDO[f.fondo]} · ${USO_FONDO[f.fondo].toLowerCase()}`}
              anio={anio}
              ingresos={f.totalIngresos}
              egresos={f.totalGastos}
              tiposIngreso={seriesIngresos([f])}
              tiposEgreso={seriesEgresos([f])}
              mesActual={mesActual}
              enCurso={anio === anioMx}
              nota={`Se cuenta lo cobrado para «${NOMBRE_FONDO[f.fondo]}» contra los gastos aprobados de ese fondo.`}
            />
          ))
        ) : (
          <TableroMeses
            anio={anio}
            ingresos={sumaFondos("totalIngresos")}
            egresos={sumaFondos("totalGastos")}
            tiposIngreso={seriesIngresos(fo.fondos)}
            tiposEgreso={seriesEgresos(fo.fondos)}
            ingresosParaPagar={ordinario.totalIngresos}
            mesActual={mesActual}
            enCurso={anio === anioMx}
            nota={`Hasta ${new Date(`${fo.inicio}T12:00:00`).toLocaleDateString("es-MX", { month: "long", year: "numeric" })} el total de ingresos paga todos los gastos. Para saber si alcanzan no se cuenta lo que entra al fondo de reserva (cuotas de reserva, recargos, tags y multas)${reservaAnio > 0.005 ? ` (${mxn(reservaAnio)} en ${anio})` : ""}, que se guarda aparte.`}
          />
        )}
        <TablaEstado ef={ef} />
        <p className="text-xs text-mute">
          Los ingresos son los pagos recibidos (abonos) y los otros ingresos registrados; los gastos son los aprobados por el
          Presidente. El saldo parte de los saldos iniciales de Finanzas → Cuentas.
        </p>
      </div>
    );
  }

  return (
    <div className="@container space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Reportes" className="-mx-4 flex w-[calc(100%+2rem)] overflow-x-auto border-b border-line px-4 md:mx-0 md:w-full md:flex-wrap md:px-0">
          {pestana("estado", "Estado financiero")}
          {pestana("fondos", "Fondos")}
          {pestana("morosidad", "Morosidad")}
          {pestana("unidades", "Morosidad por unidad")}
          {!comite && pestana("detalle", "Morosidad detallada")}
          {!sinPresupuesto && pestana("presupuesto", "Presupuesto")}
        </nav>
        <div className="ml-auto flex items-center gap-2 max-md:w-full md:flex-wrap">
          <Link href={enlace(vista, anio - 1)} className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold active:brightness-95" aria-label="Año anterior">
            ‹
          </Link>
          <span className="min-w-14 text-center text-lg font-extrabold">{anio}</span>
          <Link href={enlace(vista, anio + 1)} className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold active:brightness-95" aria-label="Año siguiente">
            ›
          </Link>
          {!comite && (
          <a
            href={`/finanzas/exportar?anio=${anio}`}
            className="flex min-h-11 touch-manipulation items-center justify-center border-2 border-navy bg-orange px-3 text-sm font-extrabold text-tinta-fija shadow-[4px_4px_0_var(--navy)] active:brightness-95 max-md:flex-1 md:px-4 md:text-base"
          >
            Descargar Excel
          </a>
          )}
        </div>
      </div>
      {cuerpo}
    </div>
  );
}
