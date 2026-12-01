import type { SupabaseClient } from "@supabase/supabase-js";
import type { FilaEstado } from "@/lib/estado-cuenta-correo";

const CORREO_OK = /^[^\s@]{3,}@[^\s@]+\.[^\s@]+$/;

export type EstadoUnidad = {
  unidad: string;
  total: number;
  filas: FilaEstado[];
  destinatarios: { correo: string; nombre: string }[];
};

/**
 * Unidades con saldo, con los correos del directorio que aún no han recibido el estado de cuenta de este periodo.
 * Devuelve también cuántas unidades con saldo no tienen ningún correo.
 */
export async function prepararEstados(supabase: SupabaseClient, condominioId: string, periodo: string, hoy: string) {
  const [{ data: cuotas }, { data: contactos }, { data: enviados }] = await Promise.all([
    supabase.from("cuotas").select("unidad, concepto, tipo, vence, monto, recargo, monto_pagado, vence_efectiva").eq("condominio_id", condominioId).not("estado", "in", "(pagada,cancelada)").order("vence"),
    supabase.from("contactos_unidad").select("unidad, nombre, correo").eq("condominio_id", condominioId).eq("tipo", "propietario").not("correo", "is", null),
    supabase.from("envios_estado_cuenta").select("unidad, correo").eq("condominio_id", condominioId).eq("periodo", periodo).eq("estado", "enviado"),
  ]);
  const yaEnviado = new Set((enviados ?? []).map((e) => `${e.unidad}|${String(e.correo).toLowerCase()}`));
  const porUnidad = new Map<string, EstadoUnidad>();
  for (const c of cuotas ?? []) {
    const saldo = Math.round((Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)) * 100) / 100;
    if (saldo <= 0.009) continue;
    const u = porUnidad.get(c.unidad) ?? { unidad: c.unidad, total: 0, filas: [] as FilaEstado[], destinatarios: [] as { correo: string; nombre: string }[] };
    const vence = (c.vence_efectiva as string | null) ?? c.vence;
    u.filas.push({ concepto: c.concepto, tipo: c.tipo as string | null, vence, saldo, vencida: vence < hoy });
    u.total += saldo;
    porUnidad.set(c.unidad, u);
  }
  let sinCorreo = 0;
  for (const u of porUnidad.values()) {
    const vistos = new Set<string>();
    for (const k of (contactos ?? []).filter((x) => x.unidad === u.unidad)) {
      const correo = String(k.correo).toLowerCase().trim();
      if (!CORREO_OK.test(correo) || vistos.has(correo)) continue;
      vistos.add(correo);
      if (!yaEnviado.has(`${u.unidad}|${correo}`)) u.destinatarios.push({ correo, nombre: k.nombre });
    }
    if (!vistos.size) sinCorreo++;
  }
  const lista = [...porUnidad.values()].sort((a, b) => a.unidad.localeCompare(b.unidad, "es", { numeric: true }));
  return { unidades: lista, pendientes: lista.filter((u) => u.destinatarios.length), sinCorreo };
}
