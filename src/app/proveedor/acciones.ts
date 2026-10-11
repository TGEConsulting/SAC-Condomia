"use server";

import { revalidatePath } from "next/cache";
import { contextoRol } from "@/lib/contexto";
import { rutaValida } from "@/lib/fotos";

/** Aceptar y comenzar: asignada → en proceso. Solo sobre órdenes asignadas a este proveedor. */
export async function aceptarOrden(id: string) {
  const { supabase, user, condominioId } = await contextoRol(["proveedor"]);
  await supabase
    .from("incidencias")
    .update({ estado: "en_proceso" })
    .eq("id", id)
    .eq("proveedor_id", user.id)
    .eq("condominio_id", condominioId)
    .eq("estado", "asignada");
  revalidatePath("/proveedor");
}

/** Completar con nota de evidencia: en proceso → resuelta. */
export async function completarOrden(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["proveedor"]);
  const evidencia = String(formData.get("evidencia") ?? "").trim();
  if (!evidencia) return;
  await supabase
    .from("incidencias")
    .update({
      estado: "resuelta",
      evidencia,
      evidencia_foto: rutaValida(String(formData.get("foto") ?? ""), condominioId),
    })
    .eq("id", id)
    .eq("proveedor_id", user.id)
    .eq("condominio_id", condominioId)
    .eq("estado", "en_proceso");
  revalidatePath("/proveedor");
}
