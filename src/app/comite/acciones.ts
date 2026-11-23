"use server";

import { revalidatePath } from "next/cache";
import { contextoRol } from "@/lib/contexto";

export async function resolverGasto(id: string, estado: "aprobado" | "rechazado") {
  const { supabase, user, condominioId } = await contextoRol(["comite"]);
  await supabase
    .from("gastos")
    .update({ estado, resuelto_por: user.id, resuelto_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente");
  revalidatePath("/comite");
  revalidatePath("/comite/comunidad");
}

export async function crearEncuesta(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["comite"]);
  const pregunta = String(formData.get("pregunta") ?? "").trim();
  const opciones = String(formData.get("opciones") ?? "")
    .split("\n")
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 6);
  if (!pregunta || opciones.length < 2) return;
  await supabase
    .from("encuestas")
    .insert({ condominio_id: condominioId, creada_por: user.id, pregunta, opciones });
  revalidatePath("/comite");
  revalidatePath("/comite/comunidad");
}

/** El comité levanta una incidencia; llega a la mesa de ayuda de la administración marcada como del comité. */
export async function crearIncidenciaComite(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["comite"]);
  const categoria = String(formData.get("categoria") ?? "").trim().slice(0, 80);
  const prioridad = String(formData.get("prioridad") ?? "");
  if (!categoria || !["baja", "media", "alta"].includes(prioridad)) return;
  await supabase.from("incidencias").insert({
    condominio_id: condominioId,
    reportada_por: user.id,
    origen: "comite",
    categoria,
    prioridad,
    ubicacion: String(formData.get("ubicacion") ?? "").trim().slice(0, 120) || null,
    descripcion: String(formData.get("descripcion") ?? "").trim().slice(0, 2000) || null,
  });
  revalidatePath("/comite");
  revalidatePath("/comite/comunidad");
  revalidatePath("/admin/incidencias");
}

export async function cerrarEncuesta(id: string) {
  const { supabase, condominioId } = await contextoRol(["comite"]);
  await supabase.from("encuestas").update({ abierta: false }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath("/comite");
  revalidatePath("/comite/comunidad");
}
