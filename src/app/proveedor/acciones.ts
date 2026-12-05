"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { rutaValida } from "@/lib/fotos";

/** Aceptar y comenzar: asignada → en proceso. Solo sobre órdenes asignadas a este proveedor. */
export async function aceptarOrden(id: string) {
  const { supabase, user, condominioId } = await contextoRol(["proveedor"]);
  const { data, error } = await supabase
    .from("incidencias")
    .update({ estado: "en_proceso" })
    .eq("id", id)
    .eq("proveedor_id", user.id)
    .eq("condominio_id", condominioId)
    .eq("estado", "asignada")
    .select("id");
  revalidatePath("/proveedor", "layout");
  redirect(error || !data?.length ? "/proveedor/ordenes?error=aceptar" : "/proveedor/ordenes?ok=aceptada");
}

/** Completar con evidencia (descripción, fotos o ambas): en proceso → resuelta. */
export async function completarOrden(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["proveedor"]);
  const evidencia = String(formData.get("evidencia") ?? "").trim().slice(0, 2000);
  const fotos = ["foto", "foto2", "foto3"].map((k) => rutaValida(String(formData.get(k) ?? ""), condominioId)).filter((r): r is string => !!r);
  // Para reportar el trabajo hace falta al menos una descripción o una foto.
  if (!evidencia && !fotos.length) redirect("/proveedor/ordenes?error=evidencia");
  const { data, error } = await supabase
    .from("incidencias")
    .update({
      estado: "resuelta",
      evidencia: evidencia || null,
      evidencia_foto: fotos[0] ?? null,
      evidencia_fotos: fotos,
    })
    .eq("id", id)
    .eq("proveedor_id", user.id)
    .eq("condominio_id", condominioId)
    .eq("estado", "en_proceso")
    .select("id");
  revalidatePath("/proveedor", "layout");
  redirect(error || !data?.length ? "/proveedor/ordenes?error=completar" : "/proveedor/ordenes?ok=completada");
}
