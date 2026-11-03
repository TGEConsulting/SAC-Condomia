"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { ENCUESTA_EN_BLANCO, leerRespuestas, validarEstructura, type Estructura } from "@/lib/cuestionarios";
import { adminClient } from "@/lib/supabase/admin";

const RUTA = "/admin/encuestas";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

const hoyOk = (v: string) => !v || /^d{4}-d{2}-d{2}$/.test(v);

/** Crea un borrador: en blanco, desde la plantilla de Bosque de Ahuehuetes o copiando una encuesta existente. Luego se edita y se publica. */
export async function crearBorrador(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const origen = String(formData.get("origen") ?? "blanco");
  let titulo = "Nueva encuesta";
  let estructura: Estructura = ENCUESTA_EN_BLANCO;
  if (origen === "bosque") {
    titulo = TITULO_BOSQUE;
    estructura = ESTRUCTURA_BOSQUE;
  } else if (origen.startsWith("copia:")) {
    const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura").eq("id", origen.slice(6)).eq("condominio_id", condominioId).maybeSingle();
    if (!c) aviso("error", "No se encontró la encuesta a copiar.");
    titulo = `${c!.titulo} (copia)`;
    estructura = c!.estructura as Estructura;
  }
  const { data, error } = await supabase
    .from("cuestionarios")
    .insert({ condominio_id: condominioId, creado_por: user.id, titulo, estructura, borrador: true, abierto: false })
    .select("id")
    .single();
  if (error || !data) aviso("error", "No se pudo crear el borrador.");
  redirect(`/admin/encuestas/${data!.id}/editar`);
}

/** Guarda el título y la estructura de un borrador (las encuestas ya publicadas no se editan: se duplican). */
export async function guardarBorrador(id: string, titulo: string, estructuraJson: string) {
  const { supabase, condominioId } = await contextoAdmin();
  let raw: unknown;
  try {
    raw = JSON.parse(estructuraJson);
  } catch {
    return { error: "No se pudo leer la encuesta. Recarga la página e intenta de nuevo." };
  }
  const v = validarEstructura(raw);
  if ("error" in v) return { error: v.error };
  const t = titulo.trim().slice(0, 150);
  if (!t) return { error: "Escribe el título de la encuesta." };
  const { data, error } = await supabase
    .from("cuestionarios")
    .update({ titulo: t, estructura: v.estructura })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("borrador", true)
    .select("id");
  if (error || !data?.length) return { error: "No se pudo guardar. Solo los borradores se pueden editar." };
  revalidatePath(RUTA);
  return { ok: "Borrador guardado." };
}

export async function publicarBorrador(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const cierre = String(formData.get("cierra_en") ?? "").trim();
  if (!hoyOk(cierre)) aviso("error", "La fecha de cierre no es válida.");
  const { data, error } = await supabase
    .from("cuestionarios")
    .update({ borrador: false, abierto: true, visible: formData.get("visible") === "on", cierra_en: cierre || null })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("borrador", true)
    .select("id");
  if (error || !data?.length) aviso("error", "No se pudo publicar la encuesta.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", formData.get("visible") === "on" ? "Encuesta publicada y visible: los residentes la ven en Comunidad y funcionan el enlace y el QR." : "Encuesta publicada pero oculta a los residentes. Marca «Visible a los residentes» cuando quieras mostrarla.");
}

/** Muestra u oculta una encuesta publicada a los residentes (app, enlace público y QR). */
export async function cambiarVisibilidad(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("cuestionarios").update({ visible: formData.get("visible") === "on" }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
}

export async function eliminarBorrador(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("cuestionarios").delete().eq("id", id).eq("condominio_id", condominioId).eq("borrador", true);
  revalidatePath(RUTA);
  aviso("ok", "Borrador eliminado.");
}

export async function cerrarCuestionario(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("cuestionarios").update({ abierto: false }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", "Encuesta cerrada.");
}

/** Guarda un formato impreso que el administrador transcribe. Máximo 2 por casa; se acepta aunque la encuesta ya esté cerrada. */
export async function capturarImpresa(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const vuelta = (tipo: "ok" | "error", m: string): never => redirect(`/admin/encuestas/${id}/capturar?${tipo}=${encodeURIComponent(m)}`);
  const { data: c } = await supabase.from("cuestionarios").select("estructura, max_por_unidad").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) return vuelta("error", "No se encontró la encuesta.");
  const leido = leerRespuestas(c.estructura as Estructura, formData);
  if ("error" in leido) return vuelta("error", leido.error);
  const casa = String(formData.get("p1") ?? "").trim();
  const { data: validas } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  if (!((validas ?? []) as string[]).map(String).includes(casa)) return vuelta("error", `La casa ${casa} no existe en este condominio.`);
  const db = adminClient();
  const { count } = await db.from("cuestionario_respuestas").select("id", { count: "exact", head: true }).eq("cuestionario_id", id).eq("unidad", casa);
  if ((count ?? 0) >= c.max_por_unidad) return vuelta("error", `La casa ${casa} ya alcanzó el máximo de ${c.max_por_unidad} respuestas.`);
  const { error } = await db.from("cuestionario_respuestas").insert({
    cuestionario_id: id,
    condominio_id: condominioId,
    unidad: casa,
    respuestas: leido.respuestas,
    origen: "impresa",
    capturada_por: user.id,
  });
  if (error?.message.includes("limite_unidad")) return vuelta("error", `La casa ${casa} ya alcanzó el máximo de ${c.max_por_unidad} respuestas.`);
  if (error) return vuelta("error", "No se pudo guardar el formato.");
  revalidatePath(RUTA);
  vuelta("ok", `Formato de la casa ${casa} guardado. Puedes capturar el siguiente.`);
}
