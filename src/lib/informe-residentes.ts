import type { SupabaseClient } from "@supabase/supabase-js";
import { cargarCobranzaMes, resumenCobranza } from "@/lib/cobranza-mes";
import { hoyISO } from "@/lib/fechas";
import { cargarEstadoFinanciero, cargarMoraUnidades, cargarPresupuesto, MESES, MESES_LARGO } from "@/lib/finanzas";
import { anclarAlBanco, cargarFondos, cargarProyectos, NOMBRE_FONDO } from "@/lib/fondos";

export type Par = { nombre: string; monto: number };
export type InformeResidentes = Awaited<ReturnType<typeof cargarInforme>>;

const porCasa = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });
const mesSiguiente = (mes: string, n = 1) => {
  const d = new Date(`${mes}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
export const mesValido = (m: string | undefined | null): m is string => !!m && /^20\d{2}-(0[1-9]|1[0-2])$/.test(m);
export const nombreMesLargo = (mes: string) => `${MESES_LARGO[Number(mes.slice(5, 7)) - 1].toLowerCase()} de ${mes.slice(0, 4)}`;

/** Meses que se pueden informar: los doce últimos terminados y el que está en curso. El primero de la lista es el último terminado. */
export function mesesInforme(): string[] {
  const actual = hoyISO().slice(0, 7);
  return [...Array.from({ length: 12 }, (_, i) => mesSiguiente(actual, -1 - i)), actual];
}

/**
 * Datos del informe mensual a residentes. No lee ni devuelve nombres de propietarios: la morosidad y los bloqueos van solo con
 * el número de casa. Las finanzas son del mes pedido; los adeudos y los bloqueos son los de hoy, para no exhibir a quien ya pagó.
 */
export async function cargarInforme(supabase: SupabaseClient, condominioId: string, mes: string) {
  const anio = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  const i = m - 1;
  const hoy = hoyISO();
  const inicio = `${mes}-01`;
  const siguiente = `${mesSiguiente(mes)}-01`;
  const enMes = (columna: "creado_en" | "resuelta_en") => [columna, `${inicio}T00:00:00-06:00`, `${siguiente}T00:00:00-06:00`] as const;
  const [cDesde, cIni, cFin] = enMes("creado_en");
  const [rDesde, rIni, rFin] = enMes("resuelta_en");

  const [ef, previo, fondosBase, proyectos, cobranza, mora, bloqueo, porPagar, levantadas, resueltas, abiertas, avisos, asambleas, servicios] = await Promise.all([
    cargarEstadoFinanciero(supabase, condominioId, anio),
    m < 6 ? cargarEstadoFinanciero(supabase, condominioId, anio - 1) : null,
    cargarFondos(supabase, condominioId, anio),
    cargarProyectos(supabase, condominioId),
    cargarCobranzaMes(supabase, condominioId, mes, hoy),
    cargarMoraUnidades(supabase, condominioId),
    supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId }),
    supabase.from("gastos").select("concepto, monto, fecha").eq("condominio_id", condominioId).eq("estado", "aprobado").is("pagado_en", null).order("fecha"),
    supabase.from("incidencias").select("categoria").eq("condominio_id", condominioId).gte(cDesde, cIni).lt(cDesde, cFin),
    supabase.from("incidencias").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).in("estado", ["resuelta", "cerrada"]).gte(rDesde, rIni).lt(rDesde, rFin),
    supabase.from("incidencias").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).not("estado", "in", "(resuelta,cerrada)"),
    supabase.from("comunicados").select("titulo, creado_en").eq("condominio_id", condominioId).is("programado_para", null).gte(cDesde, cIni).lt(cDesde, cFin).order("creado_en"),
    supabase.from("asambleas").select("titulo, tipo, fecha, lugar").eq("condominio_id", condominioId).neq("estado", "cancelada").gte("fecha", `${hoy}T00:00:00-06:00`).order("fecha").limit(3),
    supabase.from("servicios_programados").select("titulo, fecha, estado").eq("condominio_id", condominioId).gte("fecha", inicio).lt("fecha", `${mesSiguiente(mes, 3)}-01`).neq("estado", "cancelado").order("fecha"),
  ]);
  // Un dato que no se pudo leer no debe salir como «cero» en un informe para los vecinos.
  const falla = [bloqueo, porPagar, levantadas, resueltas, abiertas, avisos, asambleas, servicios].find((q) => q.error);
  if (falla?.error) throw new Error(`No se pudo leer el informe: ${falla.error.message}`);
  const presupuesto = await cargarPresupuesto(supabase, condominioId, anio, m, ef);

  const partidas = (filas: { concepto: string; meses: number[] }[]): Par[] => filas.map((f) => ({ nombre: f.concepto, monto: f.meses[i] })).filter((f) => Math.abs(f.monto) > 0.005).sort((a, b) => b.monto - a.monto);
  const ingresos = partidas(ef.ingresos);
  const gastos = [...partidas(ef.fijos).map((g) => ({ ...g, tipo: "Fijo" })), ...partidas(ef.variables).map((g) => ({ ...g, tipo: "Variable" })), ...partidas(ef.otros).map((g) => ({ ...g, tipo: "Otro" }))].sort((a, b) => b.monto - a.monto);

  // Seis meses que terminan en el del informe; los que caen en el año anterior se leen aparte.
  const tendencia = Array.from({ length: 6 }, (_, k) => {
    const j = i - 5 + k;
    const de = j >= 0 ? ef : previo;
    const n = (j + 12) % 12;
    return { mes: MESES[n], ingresos: de?.totalIngresos[n] ?? 0, gastos: de?.totalGastos[n] ?? 0 };
  });

  const fondos = anclarAlBanco(fondosBase.fondos, ef.saldoInicial[0] ?? 0, ef.saldoFinal).map((f): Par => ({ nombre: NOMBRE_FONDO[f.fondo], monto: f.saldo[i] ?? 0 }));

  type Bloqueo = { unidad: string; por_morosidad: boolean; por_fondo: boolean; convenio: boolean; convenio_fondo: boolean };
  const situacion = new Map(((bloqueo.data ?? []) as Bloqueo[]).map((b) => [b.unidad, b]));
  const bloqueadas = [...situacion.values()]
    .filter((b) => b.por_morosidad || b.por_fondo)
    .map((b) => ({ casa: b.unidad, motivo: b.por_morosidad && b.por_fondo ? "Cuotas y fondo de reserva" : b.por_morosidad ? "Cuotas" : "Fondo de reserva" }))
    .sort((a, b) => porCasa(a.casa, b.casa));
  const morosidad = mora.unidades
    .map((u) => ({ casa: u.unidad, meses: u.meses, desde: u.desde, monto: u.enMora, convenio: !!situacion.get(u.unidad)?.convenio || !!situacion.get(u.unidad)?.convenio_fondo }))
    .sort((a, b) => porCasa(a.casa, b.casa));

  const categorias = new Map<string, number>();
  for (const x of levantadas.data ?? []) categorias.set(x.categoria, (categorias.get(x.categoria) ?? 0) + 1);
  const listaServicios = (servicios.data ?? []) as { titulo: string; fecha: string; estado: string }[];
  const hechos = new Map<string, number>();
  for (const s of listaServicios) if (s.fecha < siguiente && s.estado === "realizado") hechos.set(s.titulo, (hechos.get(s.titulo) ?? 0) + 1);
  const r = resumenCobranza(cobranza);

  return {
    mes,
    corte: hoy,
    enCurso: mes === hoy.slice(0, 7),
    saldoInicial: ef.saldoInicial[i] ?? 0,
    saldoFinal: ef.saldoFinal[i] ?? 0,
    totalIngresos: ef.totalIngresos[i] ?? 0,
    totalGastos: ef.totalGastos[i] ?? 0,
    ingresos,
    gastos,
    tendencia,
    cuentas: ef.cuentas.map((c): Par => ({ nombre: c.concepto, monto: c.meses[i] ?? 0 })).filter((c) => Math.abs(c.monto) > 0.005),
    fondos: fondosBase.error ? [] : fondos,
    proyectos: proyectos.filter((p) => !p.cerrado && (p.recaudado + p.otrosIngresos > 0 || p.gastado > 0)).map((p) => ({ nombre: p.nombre, presupuesto: p.presupuesto, reunido: p.recaudado + p.otrosIngresos, gastado: p.gastado })),
    presupuesto: presupuesto.map((p) => ({ categoria: p.categoria, presupuesto: p.presupuestoAcumulado, real: p.real })).filter((p) => p.presupuesto > 0 || p.real > 0).sort((a, b) => b.presupuesto - a.presupuesto),
    porPagar: ((porPagar.data ?? []) as { concepto: string; monto: number }[]).map((g): Par => ({ nombre: g.concepto, monto: Number(g.monto) })),
    cobranza: { facturado: r.total, cobrado: r.pagado, falta: r.saldo, porcentaje: r.porcentaje, casas: r.unidades, pagadas: r.pagadas },
    morosidad,
    totalMora: morosidad.reduce((s, x) => s + x.monto, 0),
    bloqueadas,
    incidencias: { levantadas: (levantadas.data ?? []).length, resueltas: resueltas.count ?? 0, abiertas: abiertas.count ?? 0, categorias: [...categorias].sort((a, b) => b[1] - a[1]) },
    servicios: [...hechos].sort((a, b) => b[1] - a[1]),
    avisos: ((avisos.data ?? []) as { titulo: string; creado_en: string }[]).map((a) => ({ titulo: a.titulo, fecha: a.creado_en })),
    proximas: [
      ...((asambleas.data ?? []) as { titulo: string; fecha: string; lugar: string | null }[]).map((a) => ({ titulo: `${a.titulo}${a.lugar ? `, ${a.lugar}` : ""}`, fecha: a.fecha })),
      ...listaServicios.filter((s) => s.fecha >= hoy && s.estado !== "realizado").map((s) => ({ titulo: s.titulo, fecha: `${s.fecha}T12:00:00` })),
    ]
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .slice(0, 6),
  };
}
