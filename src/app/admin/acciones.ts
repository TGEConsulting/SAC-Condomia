"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { enviarPendientes } from "@/lib/recordatorios";
import { despacharPush } from "@/lib/push";

const ROLES = ["administrador", "vigilante", "residente", "comite", "proveedor", "contador"];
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
  // Aviso dentro de la aplicación (y push al teléfono si está configurado)
  await supabase.rpc("notificar", { p_condominio: condominioId, p_titulo: `Nuevo comunicado: ${titulo}`, p_cuerpo: null, p_url: "/residente/comunidad", p_unidad: null });
  await despacharPush().catch(() => 0);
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

export async function crearCuota(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/cobranza?${tipo}=${encodeURIComponent(mensaje)}`);
  const unidad = String(formData.get("unidad") ?? "").trim();
  const concepto = String(formData.get("concepto") ?? "").trim();
  const monto = Number(formData.get("monto"));
  const vence = String(formData.get("vence") ?? "");
  const tipo = String(formData.get("tipo") ?? "extraordinaria");
  if (!unidad || !concepto || !(monto > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(vence)) volver("error", "Completa la unidad, el concepto, el monto y la fecha de vencimiento.");
  if (!["ordinaria", "fondo_reserva", "extraordinaria"].includes(tipo)) volver("error", "Tipo de cuota inválido.");
  const { data: existe } = await supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("numero", unidad).maybeSingle();
  if (!existe) volver("error", `La unidad ${unidad} no existe en este condominio.`);
  const { error } = await supabase.from("cuotas").insert({ condominio_id: condominioId, unidad, concepto, monto, vence, periodo: `${vence.slice(0, 7)}-01`, tipo });
  if (error) {
    volver("error", error.code === "23505" ? `La unidad ${unidad} ya tiene una cuota de ese tipo para el mes ${vence.slice(0, 7)}. Si es un cargo adicional, elige el tipo «Extraordinaria / otro cargo».` : "No se pudo crear la cuota. Intenta de nuevo.");
  }
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin");
  volver("ok", `Cuota creada para la unidad ${unidad} (${concepto}, $${monto.toFixed(2)}). Búscala en Cobranza con el filtro «Todas» o «Con saldo».`);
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
    recargo_tipo: ["ninguno", "porcentaje", "fijo", "fijo_unico"].includes(String(formData.get("recargo_tipo"))) ? String(formData.get("recargo_tipo")) : "ninguno",
    recargo_valor: Math.max(0, Number(formData.get("recargo_valor")) || 0),
    dias_gracia: Math.min(90, Math.max(0, Number(formData.get("dias_gracia")) | 0)),
    auto_generar_cuotas: formData.get("auto_generar_cuotas") === "on",
    dia_generacion: Math.min(28, Math.max(1, Number(formData.get("dia_generacion")) | 0 || 1)),
    dia_vencimiento: Math.min(28, Math.max(1, Number(formData.get("dia_vencimiento")) | 0 || 10)),
    auto_recargos: formData.get("auto_recargos") === "on",
    auto_recordatorios: formData.get("auto_recordatorios") === "on",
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
    .select("id, vence, estado, monto, recargo, monto_pagado")
    .eq("condominio_id", condominioId)
    .not("estado", "in", "(pagada,cancelada)")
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
