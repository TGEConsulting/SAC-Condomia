import type { SupabaseClient } from "@supabase/supabase-js";

export type FilaCobranzaMes = {
  unidad: string;
  propietario: string | null;
  cuota: number;
  fondo: number;
  recargo: number;
  total: number;
  pagado: number;
  saldo: number;
  estado: "pagada" | "parcial" | "pendiente" | "vencida";
};

const orden = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

/** Cobranza de un mes (AAAA-MM) por unidad, con las cuotas que existen en el sistema para ese periodo. */
export async function cargarCobranzaMes(supabase: SupabaseClient, condominioId: string, mes: string, hoy: string): Promise<FilaCobranzaMes[]> {
  const [{ data: cuotas }, { data: unidades }] = await Promise.all([
    supabase
      .from("cuotas")
      .select("unidad, tipo, monto, recargo, monto_pagado, estado, vence, vence_efectiva")
      .eq("condominio_id", condominioId)
      .eq("periodo", `${mes}-01`)
      .neq("estado", "cancelada"),
    supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId),
  ]);
  const dueños = new Map((unidades ?? []).map((u) => [String(u.numero), (u.propietario as string | null) ?? null]));
  const por = new Map<string, FilaCobranzaMes & { venceMin: string }>();
  for (const c of cuotas ?? []) {
    const u = String(c.unidad);
    const f = por.get(u) ?? { unidad: u, propietario: dueños.get(u) ?? null, cuota: 0, fondo: 0, recargo: 0, total: 0, pagado: 0, saldo: 0, estado: "pendiente" as const, venceMin: "9999-12-31" };
    if (c.tipo === "fondo_reserva") f.fondo += Number(c.monto);
    else f.cuota += Number(c.monto);
    f.recargo += Number(c.recargo);
    f.pagado += Number(c.monto_pagado);
    const vence = String(c.vence_efectiva ?? c.vence);
    if (vence < f.venceMin) f.venceMin = vence;
    por.set(u, f);
  }
  const filas = [...por.values()].map(({ venceMin, ...f }) => {
    const total = f.cuota + f.fondo + f.recargo;
    const saldo = Math.max(0, Math.round((total - f.pagado) * 100) / 100);
    const estado: FilaCobranzaMes["estado"] = saldo <= 0.009 ? "pagada" : f.pagado > 0 ? "parcial" : venceMin < hoy ? "vencida" : "pendiente";
    return { ...f, total, saldo, estado };
  });
  return filas.sort((a, b) => orden(a.unidad, b.unidad));
}

export function resumenCobranza(filas: FilaCobranzaMes[]) {
  const t = filas.reduce((s, f) => ({ total: s.total + f.total, pagado: s.pagado + f.pagado, saldo: s.saldo + f.saldo }), { total: 0, pagado: 0, saldo: 0 });
  return { ...t, unidades: filas.length, pagadas: filas.filter((f) => f.estado === "pagada").length, porcentaje: t.total > 0 ? (t.pagado / t.total) * 100 : 0 };
}
