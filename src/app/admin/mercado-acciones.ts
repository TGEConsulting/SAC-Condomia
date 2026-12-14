"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { DIAS_VIGENCIA_ANUNCIO } from "@/lib/mercado";
import { adminClient } from "@/lib/supabase/admin";

const RUTA = "/admin/mercado";
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const volver = (tipo: "ok" | "error", m: string, ver = ""): never => redirect(`${RUTA}?${ver ? `ver=${ver}&` : ""}${tipo}=${encodeURIComponent(m)}`);

/** Deja el aviso en la app al anunciante (la tabla de notificaciones solo la escribe el servidor). */
async function avisarAnunciante(userId: string, condominioId: string, titulo: string, cuerpo: string) {
  try {
    const { error } = await adminClient().from("notificaciones").insert({ user_id: userId, condominio_id: condominioId, titulo, cuerpo, url: "/residente/mercado#mis-anuncios" });
    if (error) console.error("No se pudo avisar al anunciante", error);
  } catch (e) {
    // Sin llave de servicio (vistas previas) no hay aviso, pero la moderación ya quedó hecha.
    console.error("No se pudo avisar al anunciante", e);
  }
}

export async function ocultarAnuncio(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const motivo = texto(formData, "motivo").slice(0, 300);
  if (motivo.length < 3) volver("error", "Escribe el motivo: el anunciante lo verá.");
  const { data, error } = await supabase
    .from("mercado_anuncios")
    .update({ estado: "oculto", motivo_moderacion: motivo, moderado_por: user.id, moderado_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .select("user_id, titulo")
    .single();
  revalidatePath(RUTA);
  revalidatePath("/residente/mercado");
  if (error || !data) return volver("error", "No se pudo ocultar el anuncio.");
  await avisarAnunciante(data.user_id, condominioId, "Tu anuncio del Mercado vecinal se ocultó", `«${data.titulo}». Motivo: ${motivo}`);
  volver("ok", "Anuncio oculto. Se avisó al anunciante con el motivo.");
}

/** Vuelve a mostrar el anuncio: los reportes que tenía dejan de contar y recibe 30 días más si ya había vencido. */
export async function restaurarAnuncio(id: string) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const { data: actual } = await supabase.from("mercado_anuncios").select("vence_en, user_id, titulo, estado").eq("id", id).eq("condominio_id", condominioId).single();
  if (!actual) return volver("error", "No encontramos ese anuncio.");
  const minimo = Date.now() + 7 * 86400000;
  const vence = Date.parse(actual.vence_en) < minimo ? new Date(Date.now() + DIAS_VIGENCIA_ANUNCIO * 86400000).toISOString() : actual.vence_en;
  const [{ error }, { error: errorRep }] = await Promise.all([
    supabase
      .from("mercado_anuncios")
      .update({ estado: "activo", vence_en: vence, motivo_moderacion: null, moderado_por: user.id, moderado_en: new Date().toISOString() })
      .eq("id", id)
      .eq("condominio_id", condominioId),
    supabase.from("mercado_reportes").update({ descartado: true }).eq("anuncio_id", id).eq("condominio_id", condominioId),
  ]);
  revalidatePath(RUTA);
  revalidatePath("/residente/mercado");
  if (error || errorRep) volver("error", "No se pudo volver a mostrar el anuncio.");
  if (actual.estado !== "activo") await avisarAnunciante(actual.user_id, condominioId, "Tu anuncio del Mercado vecinal se ve de nuevo", `«${actual.titulo}» fue revisado y vuelve a mostrarse.`);
  volver("ok", "El anuncio se muestra de nuevo; sus reportes quedaron descartados.");
}

export async function eliminarAnuncioAdmin(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("mercado_anuncios").delete().eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/residente/mercado");
  if (error) volver("error", "No se pudo eliminar el anuncio.");
  volver("ok", "Anuncio eliminado.");
}
