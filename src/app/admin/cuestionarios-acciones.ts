"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { ENCUESTA_EN_BLANCO, idsDeComplemento, leerRespuestas, tieneTodas, validarEstructura, type Estructura, type Respuestas } from "@/lib/cuestionarios";
import { adminClient } from "@/lib/supabase/admin";
import { correoConfigurado, enviarCorreosEnLote, plantillaEncuesta } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";
import { despacharPush } from "@/lib/push";
import { fechaCorta } from "@/lib/fechas";

const RUTA = "/admin/encuestas";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/**
 * Avisa a los residentes de una encuesta visible, una sola vez por encuesta: notificación en la aplicación (y push),
 * y correo con el enlace para entrar a responderla. El correo y el push salen después de responder al administrador.
 */
async function avisarEncuesta(id: string, condominioId: string, condominio: string, supabase: Awaited<ReturnType<typeof contextoAdmin>>["supabase"]) {
  const db = adminClient();
  // Reclama el aviso para que no se repita aunque se oculte y muestre la encuesta varias veces.
  const { data: c } = await db
    .from("cuestionarios")
    .update({ notificada_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("abierto", true)
    .eq("visible", true)
    .eq("borrador", false)
    .is("notificada_en", null)
    .select("titulo, cierra_en, estructura, complementa_a")
    .maybeSingle();
  if (!c) return;
  const minutos = (c.estructura as Estructura | null)?.minutos;
  // Un complemento solo se avisa (y solo lo ven) a quienes ya respondieron la encuesta principal.
  let destinatarios: string[] | null = null;
  if (c.complementa_a) {
    const faltan = idsDeComplemento(c.estructura as Estructura);
    const { data: previas } = await db.from("cuestionario_respuestas").select("user_id, respuestas").eq("cuestionario_id", c.complementa_a).not("user_id", "is", null);
    const { data: yaRespondieron } = await db.from("cuestionario_respuestas").select("user_id").eq("cuestionario_id", id).not("user_id", "is", null);
    const hechos = new Set((yaRespondieron ?? []).map((y) => y.user_id as string));
    destinatarios = [...new Set((previas ?? []).filter((p) => !tieneTodas(p.respuestas as Respuestas, faltan) && !hechos.has(p.user_id as string)).map((p) => p.user_id as string))];
    if (destinatarios.length)
      await db.from("notificaciones").insert(
        destinatarios.map((u) => ({
          user_id: u,
          condominio_id: condominioId,
          titulo: `Encuesta complementaria: ${c.titulo}`,
          cuerpo: "Gracias por responder la encuesta. Te pedimos unos minutos más: entra a la aplicación para completarla.",
          url: `/residente/cuestionario/${id}`,
        })),
      );
  } else {
    await supabase.rpc("notificar", {
      p_condominio: condominioId,
      p_titulo: `Nueva encuesta: ${c.titulo}`,
      p_cuerpo: "Entra a la aplicación para completarla.",
      p_url: `/residente/cuestionario/${id}`,
      p_unidad: null,
    });
  }
  after(async () => {
    await despacharPush().catch(() => 0);
    if (!correoConfigurado()) return;
    let ids = destinatarios;
    if (!ids) {
      const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "residente").eq("estado", "activo");
      ids = [...new Set((insc ?? []).map((i) => i.user_id))];
    }
    if (!ids.length) return;
    const { data: perfiles } = await db.from("perfiles").select("nombre, correo").in("id", ids);
    const cierra = c.cierra_en ? fechaCorta(`${c.cierra_en}T12:00:00`) : null;
    const correos = (perfiles ?? [])
      .filter((p) => p.correo)
      .map((p) => {
        const m = plantillaEncuesta({ condominio, nombre: p.nombre ?? "", titulo: c.titulo, minutos, cierra, id });
        return { para: p.correo as string, asunto: m.asunto, html: m.html };
      });
    await enviarCorreosEnLote(correos, await responderA(condominioId)).catch(() => null);
  });
}

const hoyOk = (v: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);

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
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const cierre = String(formData.get("cierra_en") ?? "").trim();
  if (!hoyOk(cierre)) aviso("error", "La fecha de cierre no es válida.");
  const { data, error } = await supabase
    .from("cuestionarios")
    .update({ borrador: false, abierto: true, visible: formData.get("visible") === "on", enlace_activo: formData.get("enlace") === "on", cierra_en: cierre || null })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("borrador", true)
    .select("id");
  if (error || !data?.length) aviso("error", "No se pudo publicar la encuesta.");
  if (formData.get("visible") === "on") await avisarEncuesta(id, condominioId, condominio.nombre, supabase);
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", formData.get("visible") === "on" ? "Encuesta publicada y visible: se avisó a los residentes por la aplicación y por correo, y funcionan el enlace y el QR." : "Encuesta publicada sin mostrarla en la app ni avisar. Marca «Visible en la app» cuando quieras mostrarla y avisar.");
}

/** Muestra u oculta una encuesta publicada en la app de los residentes (el enlace público y el QR se controlan aparte). */
export async function cambiarVisibilidad(id: string, formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const visible = formData.get("visible") === "on";
  await supabase.from("cuestionarios").update({ visible }).eq("id", id).eq("condominio_id", condominioId);
  if (visible) await avisarEncuesta(id, condominioId, condominio.nombre, supabase);
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
}

/** Cambia o quita la fecha de cierre de una encuesta publicada (la última fecha en que aún se puede responder). */
export async function cambiarCierre(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const cierre = String(formData.get("cierra_en") ?? "").trim();
  if (!hoyOk(cierre)) aviso("error", "La fecha de cierre no es válida.");
  await supabase.from("cuestionarios").update({ cierra_en: cierre || null }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", cierre ? `Fecha de cierre guardada: ${fechaCorta(`${cierre}T12:00:00`)}.` : "Se quitó la fecha de cierre: la encuesta sigue abierta hasta que la cierres.");
}

/** Activa o desactiva el enlace público y el QR de una encuesta publicada. */
export async function cambiarEnlace(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("cuestionarios").update({ enlace_activo: formData.get("enlace") === "on" }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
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
  const { data: c } = await supabase.from("cuestionarios").select("estructura, max_por_unidad, complementa_a").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) return vuelta("error", "No se encontró la encuesta.");
  const leido = leerRespuestas(c.estructura as Estructura, formData);
  if ("error" in leido) return vuelta("error", leido.error);
  const casa = String(formData.get("p1") ?? "").trim();
  const { data: validas } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  if (!((validas ?? []) as string[]).map(String).includes(casa)) return vuelta("error", `La casa ${casa} no existe en este condominio.`);
  const db = adminClient();
  if (c.complementa_a) {
    const ids = idsDeComplemento(c.estructura as Estructura);
    const { data: previas } = await db.from("cuestionario_respuestas").select("respuestas").eq("cuestionario_id", c.complementa_a).eq("unidad", casa);
    if ((previas ?? []).some((p) => tieneTodas(p.respuestas as Respuestas, ids))) return vuelta("error", `La casa ${casa} ya respondió estas preguntas en la encuesta principal.`);
  }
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
