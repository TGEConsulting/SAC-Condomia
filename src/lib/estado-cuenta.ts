import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyISO } from "@/lib/fechas";

export type MovimientoCuenta = {
  fecha: string;
  tipo: "pago" | "ingreso" | "gasto" | "devolucion" | "traspaso";
  /** Tipo de ingreso o de egreso: Cuota ordinaria, Fondo de reserva, Gasto fijo… */
  clase: string;
  concepto: string;
  detalle: string | null;
  referencia: string | null;
  ingreso: number;
  egreso: number;
  saldo: number;
};

export type EstadoCuenta = {
  cuentas: { id: string; nombre: string; tipo: string }[];
  /** id de la cuenta elegida, o «sin» para los movimientos sin cuenta asignada. */
  cuenta: string;
  nombreCuenta: string;
  mes: string;
  meses: string[];
  hoy: string;
  enCurso: boolean;
  saldoInicial: number;
  movimientos: MovimientoCuenta[];
  ingresos: number;
  egresos: number;
  saldoFinal: number;
  /** Total por tipo, de mayor a menor. */
  porTipoIngreso: { clase: string; monto: number; movimientos: number }[];
  porTipoEgreso: { clase: string; monto: number; movimientos: number }[];
};

const SIN = "sin";
const mesValido = (m: string | null | undefined) => (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null);

/** Meses de `desde` a `hasta` (AAAA-MM), del más reciente al más antiguo. */
function mesesEntre(desde: string, hasta: string) {
  const lista: string[] = [];
  let [a, m] = hasta.split("-").map(Number);
  while (`${a}-${String(m).padStart(2, "0")}` >= desde && lista.length < 240) {
    lista.push(`${a}-${String(m).padStart(2, "0")}`);
    if (--m === 0) [a, m] = [a - 1, 12];
  }
  return lista;
}

/** Estado de cuenta de una cuenta en un mes: saldo inicial, cada movimiento en orden cronológico con su saldo, y saldo final. */
export async function cargarEstadoCuenta(supabase: SupabaseClient, condominioId: string, cuentaPedida?: string | null, mesPedido?: string | null): Promise<EstadoCuenta | null> {
  const hoy = hoyISO();
  const mesHoy = hoy.slice(0, 7);
  const { data: lista } = await supabase.from("cuentas").select("id, nombre, tipo, fecha_saldo, activa").eq("condominio_id", condominioId).order("creado_en");
  const cuentas = ((lista ?? []) as { id: string; nombre: string; tipo: string; fecha_saldo: string; activa: boolean }[]);
  const elegida = cuentas.find((c) => c.id === cuentaPedida) ?? (cuentaPedida === SIN ? null : (cuentas.find((c) => c.activa) ?? cuentas[0]));
  if (!elegida && cuentaPedida !== SIN) return null;
  const desde = elegida?.fecha_saldo?.slice(0, 7) ?? (cuentas.map((c) => c.fecha_saldo?.slice(0, 7)).filter(Boolean).sort()[0] as string | undefined) ?? mesHoy;
  const meses = mesesEntre(desde < mesHoy ? desde : mesHoy, mesHoy);
  const pedido = mesValido(mesPedido);
  const mes = pedido && meses.includes(pedido) ? pedido : meses[0];

  const { data, error } = await supabase.rpc("estado_cuenta_banco", { p_condominio: condominioId, p_cuenta: elegida?.id ?? null, p_mes: `${mes}-01` });
  if (error) throw new Error("No se pudo cargar el estado de cuenta.");
  const filas = (data ?? []) as { fecha: string; orden: string | null; tipo: string; clase: string | null; concepto: string; detalle: string | null; referencia: string | null; ingreso: number | string; egreso: number | string }[];
  const saldoInicial = Number(filas.find((f) => f.tipo === "saldo_inicial")?.ingreso ?? 0);
  // En orden cronológico: por fecha y, el mismo día, en el orden en que se registraron.
  const ordenadas = filas.filter((f) => f.tipo !== "saldo_inicial").sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.orden ?? "").localeCompare(b.orden ?? ""));
  let saldo = saldoInicial;
  const movimientos = ordenadas.map((f) => {
    const ingreso = Number(f.ingreso);
    const egreso = Number(f.egreso);
    saldo = Math.round((saldo + ingreso - egreso) * 100) / 100;
    return { fecha: f.fecha, tipo: f.tipo as MovimientoCuenta["tipo"], clase: f.clase ?? "Otro", concepto: f.concepto, detalle: f.detalle, referencia: f.referencia, ingreso, egreso, saldo };
  });
  const ingresos = movimientos.reduce((s, m) => s + m.ingreso, 0);
  const egresos = movimientos.reduce((s, m) => s + m.egreso, 0);
  const porTipo = (lado: "ingreso" | "egreso") => {
    const mapa = new Map<string, { clase: string; monto: number; movimientos: number }>();
    for (const m of movimientos) {
      if (!m[lado]) continue;
      const t = mapa.get(m.clase) ?? { clase: m.clase, monto: 0, movimientos: 0 };
      t.monto += m[lado];
      t.movimientos++;
      mapa.set(m.clase, t);
    }
    return [...mapa.values()].sort((a, b) => b.monto - a.monto);
  };
  return {
    cuentas: cuentas.map(({ id, nombre, tipo }) => ({ id, nombre, tipo })),
    cuenta: elegida?.id ?? SIN,
    nombreCuenta: elegida?.nombre ?? "Sin cuenta asignada",
    mes,
    meses,
    hoy,
    enCurso: mes === mesHoy,
    saldoInicial,
    movimientos,
    ingresos,
    egresos,
    saldoFinal: saldo,
    porTipoIngreso: porTipo("ingreso"),
    porTipoEgreso: porTipo("egreso"),
  };
}
