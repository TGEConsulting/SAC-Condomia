"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { leerRespuestas, type Estructura } from "@/lib/cuestionarios";
import { adminClient } from "@/lib/supabase/admin";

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

/** Guarda un formato impreso que el administrador transcribe. Una por casa; se acepta aunque la encuesta ya esté cerrada. */
export async function capturarImpresa(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const vuelta = (tipo: "ok" | "error", m: string): never => redirect(`/admin/encuestas/${id}/capturar?${tipo}=${encodeURIComponent(m)}`);
  const { data: c } = await supabase.from("cuestionarios").select("estructura").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) return vuelta("error", "No se encontró la encuesta.");
  const leido = leerRespuestas(c.estructura as Estructura, formData);
  if ("error" in leido) return vuelta("error", leido.error);
  const casa = String(formData.get("p1") ?? "").trim();
  const { data: validas } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  if (!((validas ?? []) as string[]).map(String).includes(casa)) return vuelta("error", `La casa ${casa} no existe en este condominio.`);
  const db = adminClient();
  const { count } = await db.from("cuestionario_respuestas").select("id", { count: "exact", head: true }).eq("cuestionario_id", id).eq("unidad", casa);
  if (count) return vuelta("error", `La casa ${casa} ya tiene una respuesta registrada.`);
  const { error } = await db.from("cuestionario_respuestas").insert({
    cuestionario_id: id,
    condominio_id: condominioId,
    unidad: casa,
    respuestas: leido.respuestas,
    origen: "impresa",
    capturada_por: user.id,
  });
  if (error) return vuelta("error", "No se pudo guardar el formato.");
  revalidatePath(RUTA);
  vuelta("ok", `Formato de la casa ${casa} guardado. Puedes capturar el siguiente.`);
}
