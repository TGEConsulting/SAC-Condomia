import { MESES, mxn } from "@/lib/finanzas";

/** Tablero de ingresos contra egresos por mes y si los ingresos de cada mes alcanzan. Sirve para todo el condominio o para un solo fondo. */

const miles = (n: number) => {
  const a = Math.abs(n);
  return a >= 1000 ? `$${Math.round(a / 1000).toLocaleString("es-MX")} mil` : mxn(a);
};
const enMiles = (n: number) => (n === 0 ? "0" : Math.abs(n) >= 10000 ? Math.round(n / 1000).toLocaleString("es-MX") : (n / 1000).toFixed(1));

/** Tope «redondo» del eje: 1, 2, 2.5 o 5 por la potencia de diez que toque. */
function tope(max: number): number {
  if (max <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= max) ?? max;
}

/** Una parte de la barra. El color es del fondo, siempre el mismo. */
export type Serie = { nombre: string; color: string; meses: number[] };

/** Los tres tipos de ingreso y de egreso: uno por fondo. */
export const COLOR_FONDO = { ordinario: "var(--serie-azul)", reserva: "var(--serie-aqua)", extraordinario: "var(--serie-amarillo)" } as const;

/** Ingresos según el fondo al que entran: así la gráfica coincide con el saldo de cada fondo. */
export function seriesIngresos(porFondo: { fondo: "ordinario" | "reserva" | "extraordinario"; totalIngresos: number[] }[]): Serie[] {
  const nombre = { ordinario: "Cuota ordinaria", reserva: "Fondo de reserva (con recargos, tags y multas)", extraordinario: "Cuota extraordinaria" };
  return porFondo.map((f) => ({ nombre: nombre[f.fondo], color: COLOR_FONDO[f.fondo], meses: f.totalIngresos }));
}

/** Egresos según el fondo que los paga. */
export function seriesEgresos(porFondo: { fondo: "ordinario" | "reserva" | "extraordinario"; totalGastos: number[] }[]): Serie[] {
  const nombre = { ordinario: "Cuota ordinaria", reserva: "Fondo de reserva", extraordinario: "Cuota extraordinaria" };
  // Los egresos de la cuota ordinaria van en naranja: junto a la barra azul de ingresos se confundían
  const color = { ...COLOR_FONDO, ordinario: "var(--orange)" };
  return porFondo.map((f) => ({ nombre: nombre[f.fondo], color: color[f.fondo], meses: f.totalGastos }));
}

/** Los egresos llevan rayas diagonales: así se distinguen de los ingresos aunque compartan el color del fondo. */
const RAYAS = "repeating-linear-gradient(135deg, transparent 0 3px, var(--color-surface) 3px 5px)";
const relleno = (color: string, rayado: boolean) => (rayado ? { backgroundColor: color, backgroundImage: RAYAS } : { backgroundColor: color });

type Nivel = "cubre" | "justo" | "falta" | "curso" | "vacio";
const ESTILO: Record<Nivel, { barra: string; chip: string; icono: string }> = {
  cubre: { barra: "bg-success", chip: "bg-green-soft", icono: "✓" },
  justo: { barra: "bg-amber", chip: "bg-amber-soft text-amber", icono: "!" },
  falta: { barra: "bg-red", chip: "bg-red-soft text-red", icono: "✕" },
  curso: { barra: "bg-blue", chip: "bg-blue-soft text-blue", icono: "…" },
  vacio: { barra: "bg-track", chip: "bg-track text-mute", icono: "–" },
};

export function TableroMeses({
  titulo,
  anio,
  ingresos,
  egresos,
  mesActual,
  enCurso,
  nota,
  tiposIngreso,
  tiposEgreso,
  ingresosParaPagar,
}: {
  /** Nombre de lo que se compara, p. ej. «Cuota ordinaria · gastos fijos». Vacío = todo el condominio. */
  titulo?: string;
  anio: number;
  ingresos: number[];
  egresos: number[];
  mesActual: number;
  enCurso: boolean;
  /** Qué se cuenta como ingreso y como egreso en este tablero. */
  nota?: string;
  /** Desglose por tipo: cada barra se parte en colores. Sin desglose, la barra es de un solo color. */
  tiposIngreso?: Serie[];
  tiposEgreso?: Serie[];
  /** Ingresos que sí se usan para pagar gastos (para el semáforo), cuando no son todos los de la barra. */
  ingresosParaPagar?: number[];
}) {
  const meses = MESES.slice(0, mesActual).map((nombre, i) => ({ nombre, ingresos: ingresos[i] ?? 0, egresos: egresos[i] ?? 0, actual: enCurso && i === mesActual - 1 }));
  const max = tope(Math.max(...meses.flatMap((m) => [m.ingresos, m.egresos]), 0));
  const marcas = [1, 0.75, 0.5, 0.25, 0];
  // Solo se muestran los tipos que tienen movimientos en los meses a la vista
  const conDatos = (s?: Serie[]) => (s ?? []).filter((x) => x.meses.slice(0, mesActual).some((v) => v > 0.005));
  const grupos = [
    { titulo: "Ingresos", series: conDatos(tiposIngreso), unico: { nombre: "Ingresos", color: "var(--blue)" }, rayado: false, valor: (i: number) => meses[i].ingresos },
    { titulo: "Egresos", series: conDatos(tiposEgreso), unico: { nombre: "Egresos", color: "var(--orange)" }, rayado: true, valor: (i: number) => meses[i].egresos },
  ];
  const desglosado = grupos.some((g) => g.series.length > 0);
  const alto = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;

  const filas = meses.map((m, i) => {
    const disponibles = ingresosParaPagar ? (ingresosParaPagar[i] ?? 0) : m.ingresos;
    const dif = disponibles - m.egresos;
    const pct = m.egresos > 0 ? (disponibles / m.egresos) * 100 : null;
    const nivel: Nivel =
      disponibles === 0 && m.egresos === 0 ? "vacio" : m.actual ? "curso" : pct === null || pct >= 100 ? "cubre" : pct >= 90 ? "justo" : "falta";
    const texto =
      nivel === "vacio" ? "Sin movimientos" : nivel === "curso" ? `Mes en curso · ${dif >= 0 ? "+" : "−"}${miles(dif)}` : `${nivel === "cubre" ? "Cubre" : nivel === "justo" ? "Justo" : "No alcanza"} · ${dif >= 0 ? "+" : "−"}${miles(dif)}`;
    return { ...m, dif, pct, nivel, texto };
  });

  return (
    <div className="grid gap-4 @5xl:grid-cols-[3fr_2fr]">
      <section className="border-2 border-navy bg-surface p-4">
        <h2 className="text-xl">{titulo ? `${titulo}: ingresos y egresos por mes` : "Ingresos y egresos por mes"}</h2>
        <p className="text-sm text-mute">Miles de pesos · {anio}</p>
        {desglosado ? (
          <dl className="mt-2 space-y-1 text-sm">
            {grupos.map((g, n) => (
              <div key={g.titulo} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <dt className="font-extrabold">{g.titulo} <span className="font-normal text-mute">(barra {n === 0 ? "izquierda, lisa" : "derecha, con rayas"})</span></dt>
                {(g.series.length ? g.series : [g.unico]).map((s) => (
                  <dd key={s.nombre} className="inline-flex items-center gap-2 font-semibold">
                    <span aria-hidden className="size-3.5 rounded-sm" style={relleno(s.color, g.rayado)} />
                    {s.nombre}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
            <span className="inline-flex items-center gap-2"><span aria-hidden className="size-3 rounded-full bg-blue" />Ingresos</span>
            <span className="inline-flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-sm" style={relleno("var(--orange)", true)} />Egresos (con rayas)</span>
          </p>
        )}
        <div className="mt-3 overflow-x-auto">
          <div
            role="img"
            aria-label={`${titulo ? `${titulo}. ` : ""}Ingresos y egresos por mes de ${anio}. ${meses.map((m) => `${m.nombre}: ingresos ${mxn(m.ingresos)}, egresos ${mxn(m.egresos)}`).join(". ")}.`}
            className="flex gap-1 @2xl:min-w-(--ancho) @2xl:gap-2"
            style={{ "--ancho": `${meses.length * 3.6 + 3}rem` } as React.CSSProperties}
          >
            <div aria-hidden className="flex h-56 w-8 shrink-0 @2xl:w-10 flex-col justify-between pt-5 text-right text-xs tabular-nums text-mute">
              {marcas.map((k) => (
                <span key={k} className="-translate-y-1/2 leading-none last:translate-y-0">{enMiles(max * k)}</span>
              ))}
            </div>
            <div aria-hidden className="min-w-0 flex-1">
              <div className="relative h-56 pt-5">
                <div className="absolute inset-x-0 bottom-0 top-5 flex flex-col justify-between">
                  {marcas.map((k) => (
                    <span key={k} className={`block border-t ${k === 0 ? "border-navy" : "border-line"}`} />
                  ))}
                </div>
                <div className="relative flex h-full items-end">
                  {meses.map((m, i) => (
                    <div key={m.nombre} className={`flex h-full min-w-0 flex-1 items-end justify-center gap-px px-px @2xl:gap-1 @2xl:px-1 ${m.actual ? "opacity-60" : ""}`}>
                      {grupos.map((g) => {
                        const v = g.valor(i);
                        // Cada parte crece en proporción a su monto; entre partes queda una separación del color del fondo
                        const partes = g.series.map((s) => ({ ...s, v: Math.max(0, s.meses[i] ?? 0) })).filter((s) => s.v > 0.005);
                        return (
                          <div key={g.titulo} className="flex h-full w-full max-w-9 flex-col justify-end">
                            <span className={`hidden shrink-0 text-center text-xs leading-4 tabular-nums @2xl:block ${g.rayado ? "font-semibold text-mute" : "font-extrabold"}`}>{v > 0 ? enMiles(v) : ""}</span>
                            <span className="flex shrink-0 flex-col-reverse gap-0.5 overflow-hidden rounded-t-sm" style={{ height: alto(v) }}>
                              {(partes.length ? partes : [{ ...g.unico, v: 1 }]).map((s) => (
                                <span key={s.nombre} title={`${m.nombre} · ${g.titulo} · ${s.nombre}: ${mxn(partes.length ? s.v : v)}`} className="block min-h-0" style={{ flex: `${s.v} 1 0`, ...relleno(s.color, g.rayado) }} />
                              ))}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex pt-1">
                {meses.map((m) => (
                  <span key={m.nombre} className="min-w-0 flex-1 text-center text-xs text-mute"><span className="@2xl:hidden">{m.nombre.slice(0, 1)}</span><span className="hidden @2xl:inline">{m.nombre}</span>{m.actual ? "*" : ""}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
        <details className="mt-2 text-sm">
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">Cifras por mes</summary>
          <ul>
            {meses.map((m, i) => (
              <li key={m.nombre} className="border-t border-line py-2">
                <p className="font-extrabold">{m.nombre}{m.actual ? " (en curso)" : ""}</p>
                {grupos.map((g) => (
                  <p key={g.titulo} className="flex flex-wrap gap-x-3 tabular-nums">
                    <span className="font-semibold">{g.titulo}: {mxn(g.valor(i))}</span>
                    {g.series.filter((s) => (s.meses[i] ?? 0) > 0.005).map((s) => (
                      <span key={s.nombre} className="text-mute">{s.nombre} {mxn(s.meses[i])}</span>
                    ))}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </details>
        {enCurso && <p className="mt-2 text-xs text-mute">* Mes en curso: todavía se están registrando pagos y gastos.</p>}
      </section>

      <section className="border-2 border-navy bg-surface p-4">
        <h2 className="text-xl">{titulo ? `${titulo}: ¿alcanzan los ingresos del mes?` : "¿Alcanzan los ingresos del mes?"}</h2>
        <p className="text-sm text-mute">Ingresos ÷ egresos del mismo mes · la marca vertical es el 100 %</p>
        <ul className="mt-3 space-y-2">
          {filas.map((f) => {
            const e = ESTILO[f.nivel];
            return (
              <li key={f.nombre} className="grid grid-cols-[2.5rem_1fr_3rem] items-center gap-x-2 gap-y-1 text-sm @md:grid-cols-[2.5rem_1fr_3rem_auto]">
                <span className="font-extrabold">{f.nombre}</span>
                <span aria-hidden className="relative block h-3 rounded-full bg-track">
                  <span className={`absolute inset-y-0 left-0 rounded-full ${e.barra}`} style={{ width: `${Math.min(100, ((f.pct ?? (f.nivel === "vacio" ? 0 : 133)) / 133) * 100)}%` }} />
                  <span className="absolute -inset-y-1 left-[75.2%] w-0.5 bg-navy" />
                </span>
                <span className="text-right tabular-nums">{f.pct === null ? "—" : `${Math.round(f.pct)} %`}</span>
                <span className={`col-span-3 inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-0.5 text-xs font-extrabold @md:col-span-1 @md:justify-self-end ${e.chip}`}>
                  <span aria-hidden>{e.icono}</span>
                  {f.texto}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-mute">Cubre: 100 % o más · Justo: de 90 a 100 % · No alcanza: menos de 90 %. {nota ?? "Se cuentan todos los ingresos del mes (cuotas cobradas y otros ingresos) contra los gastos aprobados."}</p>
      </section>
    </div>
  );
}
