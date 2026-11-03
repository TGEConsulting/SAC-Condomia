"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";

const RUTA = "/admin/encuestas";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Publica la encuesta «Construyamos el Futuro de Nuestro Condominio» con fecha de cierre opcional. */
export async function publicarCuestionario(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const cierre = String(formData.get("cierra_en") ?? "").trim();
  if (cierre && !/^\d{4}-\d{2}-\d{2}$/.test(cierre)) aviso("error", "La fecha de cierre no es válida.");
  const { error } = await supabase.from("cuestionarios").insert({
    condominio_id: condominioId,
    creado_por: user.id,
    titulo: TITULO_BOSQUE,
    estructura: ESTRUCTURA_BOSQUE,
    cierra_en: cierre || null,
  });
  if (error) aviso("error", "No se pudo publicar la encuesta.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", "Encuesta publicada. Los residentes la ven en Comunidad.");
}

export async function cerrarCuestionario(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("cuestionarios").update({ abierto: false }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", "Encuesta cerrada.");
}
