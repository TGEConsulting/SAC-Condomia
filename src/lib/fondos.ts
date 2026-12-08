import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fila } from "@/lib/finanzas";

/** Los tres fondos del condominio y para qué sirve cada uno. */
export const FONDOS = ["ordinario", "reserva", "extraordinario"] as const;
export type Fondo = (typeof FONDOS)[number];

export const NOMBRE_FONDO: Record<Fondo, string> = {
  ordinario: "Cuota ordinaria",
  reserva: "Fondo de reserva",
  extraordinario: "Cuota extraordinaria",
};
export const USO_FONDO: Record<Fondo, string> = {
  ordinario: "Para gastos fijos",
  reserva: "Para gastos variables",
  extraordinario: "Para proyectos",
};

/** Hasta esta fecha todo se pagó con la cuota ordinaria (lo cobrado como fondo de reserva sí va a la reserva); los tres fondos se separan desde aquí (se cambia en Fondos y proyectos). */
export const INICIO_SEPARACION = "2027-01-01";

export const esFondo = (v: string): v is Fondo => (FONDOS as readonly string[]).includes(v);

/**
 * Lee el selector «Fondo» de los formularios: vacío = automático (según la categoría o el tipo),
 * el nombre de un fondo, o «p:<id>» para un proyecto del fondo extraordinario.
 */
export function leerFondo(valor: string): { fondo: Fondo | null; proyecto_id: string | null } {
  if (valor.startsWith("p:") && /^[0-9a-f-]{36}$/i.test(valor.slice(2))) return { fondo: "extraordinario", proyecto_id: valor.slice(2) };
  return { fondo: esFondo(valor) ? valor : null, proyecto_id: null };
}

export type Proyecto = { id: string; nombre: string; presupuesto: number | null; cerrado: boolean };
export type ResumenProyecto = Proyecto & { facturado: number; recaudado: number; otrosIngresos: number; gastado: number; saldo: number };

export type EstadoFondo = {
  fondo: Fondo;
  saldoAnterior: number;
  ingresos: Fila[];
  totalIngresos: number[];
  gastos: Fila[];
  totalGastos: number[];
  traspasos: number[];
  /** Solo en la cuota ordinaria: movimientos del banco que no son ingresos ni gastos de ningún fondo (p. ej. gastos aprobados aún sin pagar). */
  ajuste?: number[];
  saldo: number[];
};

type Mov = { fondo: string; proyecto_id: string | null; seccion: string; concepto: string; mes: number; monto: number | string };

const vacio = () => Array<number>(12).fill(0);
const total = (m: number[]) => m.reduce((a, b) => a + b, 0);

export async function cargarFondos(
  supabase: SupabaseClient,
  condominioId: string,
  anio: number,
): Promise<{ fondos: EstadoFondo[]; fondoRecargos: Fondo; fechaSaldo: string | null; inicio: string; error: boolean }> {
  const [mov, cfg] = await Promise.all([
    supabase.rpc("estado_fondos", { p_condominio: condominioId, p_anio: anio }),
    supabase.from("fondos_config").select("fondo_recargos, saldo_ordinario, saldo_reserva, saldo_extraordinario, fecha_saldo, inicio_separacion").eq("condominio_id", condominioId).maybeSingle(),
  ]);
  const movs = (mov.data ?? []) as Mov[];
  const c = cfg.data as { fondo_recargos: string; saldo_ordinario: number; saldo_reserva: number; saldo_extraordinario: number; fecha_saldo: string | null; inicio_separacion: string | null } | null;
  // El saldo inicial solo cuenta desde su fecha: en años anteriores a esa fecha no se suma.
  const aplicaInicial = !c?.fecha_saldo || c.fecha_saldo <= `${anio}-12-31`;
  const inicial: Record<Fondo, number> = {
    ordinario: aplicaInicial ? Number(c?.saldo_ordinario ?? 0) : 0,
    reserva: aplicaInicial ? Number(c?.saldo_reserva ?? 0) : 0,
    extraordinario: aplicaInicial ? Number(c?.saldo_extraordinario ?? 0) : 0,
  };

  const fondos = FONDOS.map((fondo): EstadoFondo => {
    const mios = movs.filter((m) => m.fondo === fondo);
    const filas = (seccion: string): Fila[] => {
      const mapa = new Map<string, number[]>();
      for (const m of mios.filter((x) => x.seccion === seccion)) {
        const v = mapa.get(m.concepto) ?? vacio();
        v[m.mes - 1] += Number(m.monto);
        mapa.set(m.concepto, v);
      }
      return [...mapa.entries()].map(([concepto, meses]) => ({ concepto, meses, total: total(meses) })).sort((a, b) => b.total - a.total);
    };
    const sumar = (fs: Fila[]) => vacio().map((_, i) => fs.reduce((s, f) => s + f.meses[i], 0));
    const ingresos = filas("ingreso");
    const gastos = filas("gasto");
    const totalIngresos = sumar(ingresos);
    const totalGastos = sumar(gastos);
    const traspasos = sumar(filas("traspaso"));
    const saldoAnterior = inicial[fondo] + mios.filter((m) => m.seccion === "previo").reduce((s, m) => s + Number(m.monto), 0);
    const saldo = vacio();
    let acumulado = saldoAnterior;
    for (let i = 0; i < 12; i++) {
      acumulado += totalIngresos[i] - totalGastos[i] + traspasos[i];
      saldo[i] = acumulado;
    }
    return { fondo, saldoAnterior, ingresos, totalIngresos, gastos, totalGastos, traspasos, saldo };
  });

  return { fondos, fondoRecargos: c && esFondo(c.fondo_recargos) ? c.fondo_recargos : "ordinario", fechaSaldo: c?.fecha_saldo ?? null, inicio: c?.inicio_separacion ?? INICIO_SEPARACION, error: !!mov.error };
}

/**
 * El saldo total de los fondos es el saldo en bancos, desglosado: la reserva y la extraordinaria conservan su saldo calculado
 * y la cuota ordinaria es lo que queda en bancos después de apartarlas.
 */
export function anclarAlBanco(fondos: EstadoFondo[], bancoPrevio: number, bancoCierre: number[]): EstadoFondo[] {
  const otros = fondos.filter((f) => f.fondo !== "ordinario");
  return fondos.map((f) => {
    if (f.fondo !== "ordinario") return f;
    const saldoAnterior = bancoPrevio - otros.reduce((s, o) => s + o.saldoAnterior, 0);
    const saldo = vacio().map((_, i) => (bancoCierre[i] ?? 0) - otros.reduce((s, o) => s + o.saldo[i], 0));
    const ajuste = saldo.map((v, i) => v - (i === 0 ? saldoAnterior : saldo[i - 1]) - f.totalIngresos[i] + f.totalGastos[i] - f.traspasos[i]);
    return { ...f, saldoAnterior, saldo, ajuste };
  });
}

export async function cargarProyectos(supabase: SupabaseClient, condominioId: string): Promise<ResumenProyecto[]> {
  const [{ data: proyectos }, { data: resumen }] = await Promise.all([
    supabase.from("proyectos").select("id, nombre, presupuesto, cerrado").eq("condominio_id", condominioId).order("cerrado").order("creado_en", { ascending: false }),
    supabase.rpc("proyectos_resumen", { p_condominio: condominioId }),
  ]);
  const porId = new Map(((resumen ?? []) as { proyecto_id: string; facturado: number; recaudado: number; otros_ingresos: number; gastado: number }[]).map((r) => [r.proyecto_id, r]));
  return ((proyectos ?? []) as Proyecto[]).map((p) => {
    const r = porId.get(p.id);
    const recaudado = Number(r?.recaudado ?? 0);
    const otrosIngresos = Number(r?.otros_ingresos ?? 0);
    const gastado = Number(r?.gastado ?? 0);
    return { ...p, presupuesto: p.presupuesto === null ? null : Number(p.presupuesto), facturado: Number(r?.facturado ?? 0), recaudado, otrosIngresos, gastado, saldo: recaudado + otrosIngresos - gastado };
  });
}
