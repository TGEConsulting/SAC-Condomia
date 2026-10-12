import type { SupabaseClient } from "@supabase/supabase-js";
import { correoConfigurado, enviarCorreo, plantillaRecordatorio } from "@/lib/envio";

/** Envía por correo los recordatorios pendientes de un condominio. Sin RESEND_API_KEY no hace nada. */
export async function enviarPendientes(supabase: SupabaseClient, condominioId: string, nombreCondominio: string) {
  if (!correoConfigurado()) return;
  const { data: pendientes } = await supabase
    .from("cobranza_recordatorios")
    .select("id, tipo, cuotas(unidad, concepto, monto, recargo, monto_pagado, vence, estado)")
    .eq("condominio_id", condominioId)
    .eq("canal", "correo")
    .eq("estado", "pendiente_envio")
    .limit(100);

  for (const r of pendientes ?? []) {
    const c = r.cuotas as unknown as { unidad: string; concepto: string; monto: number; recargo: number; monto_pagado: number; vence: string; estado: string } | null;
    const marcar = (estado: string, detalle: string | null) =>
      supabase
        .from("cobranza_recordatorios")
        .update({ estado, detalle, enviado_en: estado === "enviado" ? new Date().toISOString() : null })
        .eq("id", r.id);

    if (!c || c.estado === "pagada" || c.estado === "cancelada") {
      await marcar("fallido", "La cuota ya está pagada o cancelada");
      continue;
    }
    const { data: ins } = await supabase
      .from("inscripciones")
      .select("user_id")
      .eq("condominio_id", condominioId)
      .eq("rol", "residente")
      .eq("estado", "activo")
      .eq("unidad", c.unidad);
    const { data: perfiles } = await supabase
      .from("perfiles")
      .select("correo")
      .in("id", ins?.map((i) => i.user_id) ?? []);
    const correos = [...new Set((perfiles ?? []).map((p) => p.correo).filter((x): x is string => !!x))];
    if (!correos.length) {
      await marcar("fallido", "No hay un residente con correo inscrito en la unidad");
      continue;
    }
    const { asunto, html } = plantillaRecordatorio({
      condominio: nombreCondominio,
      unidad: c.unidad,
      concepto: c.concepto,
      monto: Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)),
      vence: c.vence,
      tipo: r.tipo as "previo" | "vencida",
    });
    const res = await enviarCorreo(correos, asunto, html);
    await marcar(res.ok ? "enviado" : "fallido", res.ok ? null : (res.detalle ?? "Error al enviar"));
  }
}
