import type { SupabaseClient } from "@supabase/supabase-js";

export const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const MESES_LARGO = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const FORMATO = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const mxn = (n: number) => FORMATO.format(n);

/** Orden y nombres de los ingresos, igual que el control financiero de referencia. */
export const CONCEPTOS_INGRESO = [
  "Mantenimiento",
  "Fondo de reserva",
  "Extraordinarios",
  "Multas",
  "Tags",
  "Reservación de palapa",
  "Pago no identificado",
  "Cheque devuelto",
  "Préstamo",
  "Pago a proveedor devuelto",
  "Otros ingresos",
];

/** Cómo se muestran en pantalla: lo que la base llama «Mantenimiento» es la cuota ordinaria. */
const ETIQUETA_INGRESO: Record<string, string> = { Mantenimiento: "Cuota ordinaria", Extraordinarios: "Cuota extraordinaria" };

export type Fila = { concepto: string; meses: number[]; total: number };

export type EstadoFinanciero = {
  anio: number;
  ingresos: Fila[];
  totalIngresos: number[];
  fijos: Fila[];
  subtotalFijos: number[];
  variables: Fila[];
  subtotalVariables: number[];
  otros: Fila[];
  subtotalOtros: number[];
  totalGastos: number[];
  flujo: number[];
  saldoInicial: number[];
  saldoFinal: number[];
  cuentas: Fila[];
};

type Movimiento = { seccion: string; grupo: string; concepto: string; mes: number; monto: number | string };
type Saldo = { cuenta: string; mes: number; saldo: number | string };

const vacio = () => Array<number>(12).fill(0);
const suma = (filas: number[][]) => vacio().map((_, i) => filas.reduce((s, f) => s + f[i], 0));
const total = (m: number[]) => m.reduce((a, b) => a + b, 0);
const fila = (concepto: string, meses: number[]): Fila => ({ concepto, meses, total: total(meses) });

export async function cargarEstadoFinanciero(
  supabase: SupabaseClient,
  condominioId: string,
  anio: number,
): Promise<EstadoFinanciero> {
  const [mov, saldos, saldosPrevio, cats, listaCuentas] = await Promise.all([
    supabase.rpc("reporte_movimientos", { p_condominio: condominioId, p_anio: anio }),
    supabase.rpc("reporte_saldos", { p_condominio: condominioId, p_anio: anio }),
    supabase.rpc("reporte_saldos", { p_condominio: condominioId, p_anio: anio - 1 }),
    supabase.from("categorias_gasto").select("tipo, nombre, orden").eq("condominio_id", condominioId).order("orden"),
    supabase.from("cuentas").select("nombre").eq("condominio_id", condominioId).order("creado_en"),
  ]);

  const movimientos = (mov.data ?? []) as Movimiento[];
  const acumular = (filtro: (m: Movimiento) => boolean, concepto: string) => {
    const v = vacio();
    movimientos.filter((m) => filtro(m) && m.concepto === concepto).forEach((m) => (v[m.mes - 1] += Number(m.monto)));
    return v;
  };

  const ingresos = CONCEPTOS_INGRESO.map((c) => fila(ETIQUETA_INGRESO[c] ?? c, acumular((m) => m.seccion === "ingreso", c)));

  const categorias = (cats.data ?? []) as { tipo: string; nombre: string }[];
  const conceptosGasto = (tipo: string) => {
    const nombres = categorias.filter((c) => c.tipo === tipo).map((c) => c.nombre);
    // Incluye también categorías que aparezcan en los datos pero ya no existan (por ejemplo, «Sin categoría»)
    movimientos
      .filter((m) => m.seccion === "gasto" && m.grupo === tipo && !nombres.includes(m.concepto))
      .forEach((m) => nombres.push(m.concepto));
    return nombres;
  };
  const gastos = (tipo: string) =>
    conceptosGasto(tipo).map((c) => fila(c, acumular((m) => m.seccion === "gasto" && m.grupo === tipo, c)));

  const fijos = gastos("fijo");
  const variables = gastos("variable");
  const otros = gastos("otro");
  const totalIngresos = suma(ingresos.map((f) => f.meses));
  const subtotalFijos = suma(fijos.map((f) => f.meses));
  const subtotalVariables = suma(variables.map((f) => f.meses));
  const subtotalOtros = suma(otros.map((f) => f.meses));
  const totalGastos = suma([subtotalFijos, subtotalVariables, subtotalOtros]);
  const flujo = totalIngresos.map((v, i) => v - totalGastos[i]);

  const porCuenta = new Map<string, number[]>();
  ((saldos.data ?? []) as Saldo[]).forEach((s) => {
    const v = porCuenta.get(s.cuenta) ?? vacio();
    v[s.mes - 1] = Number(s.saldo);
    porCuenta.set(s.cuenta, v);
  });
  // Las cuentas salen en el orden en que se crearon; «Sin cuenta asignada» al final
  const orden = new Map(((listaCuentas.data ?? []) as { nombre: string }[]).map((c, i) => [c.nombre, i]));
  const cuentas = [...porCuenta.entries()]
    .sort((a, b) => (orden.get(a[0]) ?? 999) - (orden.get(b[0]) ?? 999))
    .filter(([nombre, v]) => nombre !== "Sin cuenta asignada" || v.some((x) => x !== 0))
    .map(([nombre, v]) => ({ concepto: nombre, meses: v, total: v[11] }));
  const saldoFinal = suma(cuentas.map((c) => c.meses));
  const dicPrevio = ((saldosPrevio.data ?? []) as Saldo[]).filter((s) => s.mes === 12).reduce((a, s) => a + Number(s.saldo), 0);
  const saldoInicial = saldoFinal.map((_, i) => (i === 0 ? dicPrevio : saldoFinal[i - 1]));

  return {
    anio, ingresos, totalIngresos, fijos, subtotalFijos, variables, subtotalVariables, otros, subtotalOtros,
    totalGastos, flujo, saldoInicial, saldoFinal, cuentas,
  };
}

export type FilaMorosidad = { periodo: string; etiqueta: string | null; facturado: number; cobrado: number; pendiente: number; porcentaje: number };

export async function cargarMorosidad(supabase: SupabaseClient, condominioId: string, desde: string): Promise<FilaMorosidad[]> {
  const { data } = await supabase.rpc("reporte_morosidad", { p_condominio: condominioId, p_desde: desde });
  return ((data ?? []) as Record<string, string | number | null>[]).map((r) => ({
    periodo: String(r.periodo),
    etiqueta: r.etiqueta ? String(r.etiqueta) : null,
    facturado: Number(r.facturado),
    cobrado: Number(r.cobrado),
    pendiente: Number(r.pendiente),
    porcentaje: Number(r.porcentaje ?? 0),
  }));
}

export type FilaPresupuesto = {
  categoria: string;
  tipo: string;
  mensual: number;
  presupuestoAcumulado: number;
  real: number;
  diferencia: number;
  porcentaje: number | null;
};

/** Presupuesto contra gasto real acumulado hasta el mes indicado. */
export async function cargarPresupuesto(
  supabase: SupabaseClient,
  condominioId: string,
  anio: number,
  hastaMes: number,
  estado?: EstadoFinanciero,
): Promise<FilaPresupuesto[]> {
  const ef = estado ?? (await cargarEstadoFinanciero(supabase, condominioId, anio));
  const { data: pres } = await supabase
    .from("presupuestos")
    .select("monto_mensual, categorias_gasto(nombre, tipo)")
    .eq("condominio_id", condominioId)
    .eq("anio", anio);
  const real = new Map<string, number>();
  [...ef.fijos, ...ef.variables, ...ef.otros].forEach((f) => real.set(f.concepto, f.meses.slice(0, hastaMes).reduce((a, b) => a + b, 0)));

  return ((pres ?? []) as unknown as { monto_mensual: number; categorias_gasto: { nombre: string; tipo: string } | null }[])
    .filter((p) => p.categorias_gasto)
    .map((p) => {
      const mensual = Number(p.monto_mensual);
      const presupuestoAcumulado = mensual * hastaMes;
      const r = real.get(p.categorias_gasto!.nombre) ?? 0;
      return {
        categoria: p.categorias_gasto!.nombre,
        tipo: p.categorias_gasto!.tipo,
        mensual,
        presupuestoAcumulado,
        real: r,
        diferencia: presupuestoAcumulado - r,
        porcentaje: presupuestoAcumulado > 0 ? Math.round((r / presupuestoAcumulado) * 1000) / 10 : null,
      };
    })
    .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.categoria.localeCompare(b.categoria));
}

/** Último mes terminado del año: el mes en curso todavía no entra en el presupuesto contra gasto real. */
export function ultimoMesCerrado(anio: number, hoy = new Date()): number {
  const actual = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric" }).format(hoy));
  const mes = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", month: "numeric" }).format(hoy));
  if (anio < actual) return 12;
  if (anio > actual) return 0;
  return mes - 1;
}

export type CargoEnMora = { unidad: string; propietario: string | null; fecha: string; concepto: string; categoria: string; cargo: number; recargo: number; total: number };
export type UnidadEnMora = {
  unidad: string;
  propietario: string | null;
  meses: number;
  desde: string;
  enMora: number;
  /** Cantidad en mora (con sus recargos) separada por tipo de cuota. */
  ordinaria: number;
  fondo: number;
  extraordinaria: number;
  recargos: number; saldoTotal: number; ultimoPago: string | null };

/**
 * Morosidad por unidad y detallada en cantidades en mora: lo que no se pagó al terminar su mes de pago
 * (el mes de la cuota ya pasó). Lo del mes en curso todavía no está en mora y solo cuenta en el saldo total.
 */
export async function cargarMoraUnidades(supabase: SupabaseClient, condominioId: string): Promise<{ cargos: CargoEnMora[]; unidades: UnidadEnMora[] }> {
  const mesHoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date()).slice(0, 7);
  type Q = { unidad: string; concepto: string; tipo: string; periodo: string | null; vence: string; vence_efectiva: string | null; monto: number; recargo: number; monto_pagado: number };
  // Supabase entrega como máximo 1,000 filas por consulta: se leen por páginas.
  const abiertas: Q[] = [];
  for (let desde = 0; desde < 100000; desde += 1000) {
    const { data, error } = await supabase
      .from("cuotas")
      .select("unidad, concepto, tipo, periodo, vence, vence_efectiva, monto, recargo, monto_pagado")
      .eq("condominio_id", condominioId)
      .not("estado", "in", "(pagada,cancelada)")
      .order("id")
      .range(desde, desde + 999);
    if (error) throw new Error(`No se pudo leer la morosidad: ${error.message}`);
    abiertas.push(...((data ?? []) as Q[]));
    if (!data || data.length < 1000) break;
  }
  const [{ data: unidadesData }, { data: porUnidad }] = await Promise.all([
    supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId),
    supabase.rpc("reporte_morosidad_unidades", { p_condominio: condominioId }),
  ]);
  const propietario = new Map(((unidadesData ?? []) as { numero: string; propietario: string | null }[]).map((u) => [u.numero, u.propietario]));
  const ultimo = new Map(((porUnidad ?? []) as { unidad: string; ultimo_pago: string | null }[]).map((u) => [u.unidad, u.ultimo_pago]));
  const categoria = (t: string) => (t === "fondo_reserva" ? "Fondo de reserva" : t === "extraordinaria" ? "Extraordinaria" : "Mantenimiento");
  const saldo = new Map<string, number>();
  const cargos: (CargoEnMora & { mes: string })[] = [];
  for (const q of abiertas) {
    const total = Math.round((Number(q.monto) + Number(q.recargo) - Number(q.monto_pagado)) * 100) / 100;
    if (total <= 0.009) continue;
    saldo.set(q.unidad, (saldo.get(q.unidad) ?? 0) + total);
    // En mora: su mes de pago (el del vencimiento efectivo) ya terminó.
    const mes = (q.vence_efectiva ?? q.vence).slice(0, 7);
    if (mes >= mesHoy) continue;
    cargos.push({
      unidad: q.unidad,
      propietario: propietario.get(q.unidad) ?? null,
      fecha: q.periodo ?? q.vence,
      concepto: q.concepto,
      categoria: categoria(q.tipo),
      cargo: Math.round((total - Number(q.recargo)) * 100) / 100,
      recargo: Number(q.recargo),
      total,
      mes,
    });
  }
  const porNumero = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });
  cargos.sort((a, b) => porNumero(a.unidad, b.unidad) || a.fecha.localeCompare(b.fecha) || a.categoria.localeCompare(b.categoria));
  const grupos = new Map<string, typeof cargos>();
  for (const d of cargos) grupos.set(d.unidad, [...(grupos.get(d.unidad) ?? []), d]);
  const sumaTipo = (filas: typeof cargos, cat: string) => Math.round(filas.filter((f) => f.categoria === cat).reduce((s, f) => s + f.total, 0) * 100) / 100;
  const unidades = [...grupos.entries()]
    .map(([unidad, filas]) => {
      const meses = [...new Set(filas.map((f) => f.mes))].sort();
      return {
        unidad,
        propietario: filas[0].propietario,
        meses: meses.length,
        desde: meses[0],
        enMora: Math.round(filas.reduce((s, f) => s + f.total, 0) * 100) / 100,
        ordinaria: sumaTipo(filas, "Mantenimiento"),
        fondo: sumaTipo(filas, "Fondo de reserva"),
        extraordinaria: sumaTipo(filas, "Extraordinaria"),
        recargos: filas.reduce((s, f) => s + f.recargo, 0),
        saldoTotal: Math.round((saldo.get(unidad) ?? 0) * 100) / 100,
        ultimoPago: ultimo.get(unidad) ?? null,
      };
    })
    .sort((a, b) => b.enMora - a.enMora || porNumero(a.unidad, b.unidad));
  return { cargos, unidades };
}
