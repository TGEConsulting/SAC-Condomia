"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";

/** El comité levanta una incidencia; llega a la mesa de ayuda de la administración marcada como del comité. */
export async function crearIncidenciaComite(formData: FormData) {
  const { supabase, user, condominioId, comite } = await contextoRol(["residente"]);
  if (!comite) redirect("/residente");
  const categoria = String(formData.get("categoria") ?? "").trim().slice(0, 80);
  const prioridad = String(formData.get("prioridad") ?? "");
  if (!categoria || !["baja", "media", "alta"].includes(prioridad)) return;
  const { error } = await supabase.from("incidencias").insert({
    condominio_id: condominioId,
    reportada_por: user.id,
    origen: "comite",
    categoria,
    prioridad,
    ubicacion: String(formData.get("ubicacion") ?? "").trim().slice(0, 120) || null,
    descripcion: String(formData.get("descripcion") ?? "").trim().slice(0, 2000) || null,
  });
  revalidatePath("/residente/comite");
  revalidatePath("/admin/incidencias");
  redirect(`/residente/comite?${error ? "error" : "ok"}=1#incidencias`);
}
