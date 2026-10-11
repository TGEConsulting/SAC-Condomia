"use server";

import { revalidatePath } from "next/cache";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { correoConfigurado, enviarCorreo, plantillaRecordatorio } from "@/lib/envio";
import type { SupabaseClient } from "@supabase/supabase-js";

const ROLES = ["administrador", "vigilante", "residente", "comite", "proveedor"];
const ESTADOS_INCIDENCIA = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];

export async function publicarComunicado(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const titulo = String(formData.get("titulo") ?? "").trim();
  if (!titulo) return;
  await supabase.from("comunicados").insert({
    condominio_id: condominioId,
    autor_id: user.id,
    titulo,
    cuerpo: String(formData.get("cuerpo") ?? "").trim() || null,
    confirmar_lectura: formData.get("confirmar") === "on",
  });
  revalidatePath("/admin/comunicados");
  revalidatePath("/admin");
}

export async function resolverReservacion(id: string, estado: "aprobada" | "rechazada") {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase
    .from("reservaciones")
    .update({ estado })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  revalidatePath("/admin/reservaciones");
  revalidatePath("/admin");
}

export async function cambiarIncidencia(id: string, estado: string) {
  if (!ESTADOS_INCIDENCIA.includes(estado)) return;
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("incidencias").update({ estado }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath("/admin/incidencias");
  revalidatePath("/admin");
}

export async function asignarProveedor(incidenciaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const proveedorId = String(formData.get("proveedor") ?? "");
  if (!proveedorId) return;
  // El proveedor debe tener una inscripción activa en este condominio.
  const { data: ins } = await supabase
    .from("inscripciones")
    .select("id")
    .eq("condominio_id", condominioId)
    .eq("user_id", proveedorId)
    .eq("rol", "proveedor")
    .eq("estado", "activo")
    .limit(1);
  if (!ins?.length) return;
  await supabase
    .from("incidencias")
    .update({ proveedor_id: proveedorId, estado: "asignada" })
    .eq("id", incidenciaId)
    .eq("condominio_id", condominioId)
    .in("estado", ["nueva", "asignada"]);
  revalidatePath("/admin/incidencias");
}

export async function solicitarGasto(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const concepto = String(formData.get("concepto") ?? "").trim();
  const monto = Number(formData.get("monto"));
  if (!concepto || !(monto > 0)) return;
  await supabase
    .from("gastos")
    .insert({ condominio_id: condominioId, concepto, monto, solicitado_por: user.id });
  revalidatePath("/admin/cobranza");
}

export async function crearCuota(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const unidad = String(formData.get("unidad") ?? "").trim();
  const concepto = String(formData.get("concepto") ?? "").trim();
  const monto = Number(formData.get("monto"));
  const vence = String(formData.get("vence") ?? "");
  if (!unidad || !concepto || !(monto > 0) || !vence) return;
  await supabase
    .from("cuotas")
    .insert({ condominio_id: condominioId, unidad, concepto, monto, vence });
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin");
}

export async function conciliarCuota(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const folio = `F-${Date.now().toString(36).toUpperCase()}`;
  await supabase
    .from("cuotas")
    .update({ estado: "pagada", folio, pagada_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .neq("estado", "pagada");
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin");
}

export async function invitarUsuario(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const rol = String(formData.get("rol") ?? "");
  if (!ROLES.includes(rol)) return;
  await supabase.from("invitaciones").insert({
    condominio_id: condominioId,
    rol,
    unidad: String(formData.get("unidad") ?? "").trim() || null,
  });
  revalidatePath("/admin/usuarios");
}

export async function crearTicket(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const asunto = String(formData.get("asunto") ?? "").trim();
  if (!asunto) return;
  await supabase.from("tickets").insert({
    condominio_id: condominioId,
    creado_por: user.id,
    asunto,
    descripcion: String(formData.get("descripcion") ?? "").trim() || null,
  });
  revalidatePath("/admin/soporte");
}

export async function guardarReglas(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const dias = Math.min(30, Math.max(0, Number(formData.get("dias_antes")) | 0));
  const canales = ["correo", "whatsapp", "push"].filter((c) => formData.get(`canal_${c}`) === "on");
  await supabase.from("cobranza_reglas").upsert({
    condominio_id: condominioId,
    activa: formData.get("activa") === "on",
    dias_antes: dias,
    canales: canales.length ? canales : ["correo"],
    actualizado_en: new Date().toISOString(),
  });
  revalidatePath("/admin/cobranza/automatizada");
}

/**
 * Genera los recordatorios que corresponden hoy: «previo» a cuotas que vencen dentro de la
 * ventana y «vencida» a las ya vencidas. No hay proveedor de envío conectado, así que quedan
 * como «pendiente_envio». Es idempotente por (cuota, tipo, canal).
 */
export async function ejecutarCobranza() {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data: reglas } = await supabase
    .from("cobranza_reglas")
    .select("*")
    .eq("condominio_id", condominioId)
    .maybeSingle();
  if (reglas && !reglas.activa) return;
  const dias = reglas?.dias_antes ?? 3;
  const canales: string[] = reglas?.canales ?? ["correo"];

  const hoy = hoyISO();
  const limite = new Date(`${hoy}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + dias);
  const hasta = limite.toISOString().slice(0, 10);

  const { data: cuotas } = await supabase
    .from("cuotas")
    .select("id, vence, estado")
    .eq("condominio_id", condominioId)
    .neq("estado", "pagada")
    .lte("vence", hasta);

  const filas = (cuotas ?? []).flatMap((c) =>
    canales.map((canal) => ({
      condominio_id: condominioId,
      cuota_id: c.id,
      tipo: c.vence < hoy ? "vencida" : "previo",
      canal,
    })),
  );
  if (filas.length)
    await supabase
      .from("cobranza_recordatorios")
      .upsert(filas, { onConflict: "cuota_id,tipo,canal", ignoreDuplicates: true });
  await enviarPendientes(supabase, condominioId, condominio.nombre);
  revalidatePath("/admin/cobranza/automatizada");
}

/** Envía por correo los recordatorios pendientes. Sin RESEND_API_KEY no hace nada. */
async function enviarPendientes(supabase: SupabaseClient, condominioId: string, nombreCondominio: string) {
  if (!correoConfigurado()) return;
  const { data: pendientes } = await supabase
    .from("cobranza_recordatorios")
    .select("id, tipo, cuotas(unidad, concepto, monto, vence, estado)")
    .eq("condominio_id", condominioId)
    .eq("canal", "correo")
    .eq("estado", "pendiente_envio")
    .limit(100);

  for (const r of pendientes ?? []) {
    const c = r.cuotas as unknown as { unidad: string; concepto: string; monto: number; vence: string; estado: string } | null;
    const marcar = (estado: string, detalle: string | null) =>
      supabase
        .from("cobranza_recordatorios")
        .update({ estado, detalle, enviado_en: estado === "enviado" ? new Date().toISOString() : null })
        .eq("id", r.id);

    if (!c || c.estado === "pagada") {
      await marcar("fallido", "La cuota ya está pagada");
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
      monto: Number(c.monto),
      vence: c.vence,
      tipo: r.tipo as "previo" | "vencida",
    });
    const res = await enviarCorreo(correos, asunto, html);
    await marcar(res.ok ? "enviado" : "fallido", res.ok ? null : (res.detalle ?? "Error al enviar"));
  }
}
