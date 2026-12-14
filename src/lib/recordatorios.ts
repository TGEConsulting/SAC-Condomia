import type { SupabaseClient } from "@supabase/supabase-js";
import { correoConfigurado, enviarCorreo, plantillaRecordatorio } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";
import { enviarWhatsApp, normalizarCelular, whatsappConfigurado } from "@/lib/whatsapp";

/** Envía por WhatsApp (plantilla aprobada) los recordatorios pendientes, a los celulares del directorio de la unidad. */
async function enviarWhatsAppPendientes(supabase: SupabaseClient, condominioId: string) {
  const cuenta = { enviados: 0, fallidos: 0 };
  if (!whatsappConfigurado()) return cuenta;
  const { data: pendientes } = await supabase
    .from("cobranza_recordatorios")
    .select("id, cuotas(unidad, concepto, monto, recargo, monto_pagado, vence, estado)")
    .eq("condominio_id", condominioId)
    .eq("canal", "whatsapp")
    .eq("estado", "pendiente_envio")
    .limit(100);
  for (const r of pendientes ?? []) {
    const c = r.cuotas as unknown as { unidad: string; concepto: string; monto: number; recargo: number; monto_pagado: number; vence: string; estado: string } | null;
    const marcar = (estado: string, detalle: string | null) =>
      supabase.from("cobranza_recordatorios").update({ estado, detalle, enviado_en: estado === "enviado" ? new Date().toISOString() : null }).eq("id", r.id);
    if (!c || c.estado === "pagada" || c.estado === "cancelada") {
      await marcar("fallido", "La cuota ya está pagada o cancelada");
      continue;
    }
    const { data: contactos } = await supabase.from("contactos_unidad").select("nombre, celular").eq("condominio_id", condominioId).eq("unidad", c.unidad).eq("tipo", "propietario");
    const destinos = new Map<string, string>();
    for (const k of contactos ?? []) {
      const n = normalizarCelular(k.celular);
      if (n && !destinos.has(n)) destinos.set(n, k.nombre);
    }
    if (!destinos.size) {
      await marcar("fallido", "No hay un celular válido de un propietario en el directorio de la unidad");
      continue;
    }
    const saldo = Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado));
    const monto = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(saldo);
    let enviados = 0;
    let ultimo = "";
    for (const [numero, nombre] of destinos) {
      const res = await enviarWhatsApp(numero, [nombre.split(" ")[0], c.concepto, monto, c.vence]);
      if (res.ok) enviados++;
      else ultimo = res.detalle ?? "Error al enviar";
      await new Promise((ok) => setTimeout(ok, 300));
    }
    await marcar(enviados ? "enviado" : "fallido", enviados ? null : ultimo);
    if (enviados) cuenta.enviados++;
    else cuenta.fallidos++;
  }
  return cuenta;
}

/** Envía por correo (y WhatsApp) los recordatorios pendientes de un condominio. Lo que no esté configurado no se envía. */
export async function enviarPendientes(supabase: SupabaseClient, condominioId: string, nombreCondominio: string) {
  const wa = await enviarWhatsAppPendientes(supabase, condominioId);
  const resumen = { correos: 0, whatsapp: wa.enviados, fallidos: wa.fallidos };
  if (!correoConfigurado()) return resumen;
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
    // La cobranza solo se avisa a los propietarios del directorio
    const { data: duenios } = await supabase.from("contactos_unidad").select("correo").eq("condominio_id", condominioId).eq("unidad", c.unidad).eq("tipo", "propietario").not("correo", "is", null);
    const propietarios = new Set((duenios ?? []).map((d) => String(d.correo).toLowerCase()));
    const correos = [...new Set((perfiles ?? []).map((p) => p.correo).filter((x): x is string => !!x && propietarios.has(x.toLowerCase())))];
    if (!correos.length) {
      await marcar("fallido", "No hay un propietario con cuenta y correo inscrito en la unidad");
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
    const res = await enviarCorreo(correos, asunto, html, undefined, await responderA(condominioId));
    await marcar(res.ok ? "enviado" : "fallido", res.ok ? null : (res.detalle ?? "Error al enviar"));
    if (res.ok) resumen.correos++;
    else resumen.fallidos++;
  }
  return resumen;
}
