"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { avisarSala, cerrarSala, videoActivo } from "@/lib/asamblea-video";
import type { Resultado } from "@/app/asamblea/votacion";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** El campo datetime-local trae la hora de México (UTC-6, sin horario de verano). */
const fechaMx = (v: string) => new Date(`${v.slice(0, 16)}:00-06:00`).toISOString();
const ruta = (id: string) => `/admin/asambleas/${id}`;
const aviso = (r: string, tipo: "ok" | "error", mensaje: string): never => redirect(`${r}?${tipo}=${encodeURIComponent(mensaje)}`);
const mensajeDe = (e: { code?: string; message: string } | null) => (e && e.code === "P0001" ? e.message : "No se pudo completar la operación.");

/** La casilla «Con videoconferencia». Donde el módulo está apagado no se manda nada a la base. */
const conVideo = (f: FormData, modulos: Record<string, boolean>) => (videoActivo(modulos) ? { video: f.get("video") === "on" } : {});

export async function crearAsamblea(formData: FormData) {
  const { supabase, user, condominioId, condominio } = await contextoAdmin();
  const titulo = texto(formData, "titulo");
  const fecha = texto(formData, "fecha");
  if (titulo.length < 3 || !fecha || Number.isNaN(Date.parse(fecha))) aviso("/admin/asambleas", "error", "Escribe el título y la fecha.");
  const quorum = Math.min(100, Math.max(1, Number(texto(formData, "quorum")) || 50));
  const { data, error } = await supabase
    .from("asambleas")
    .insert({
      condominio_id: condominioId,
      titulo,
      tipo: texto(formData, "tipo") === "extraordinaria" ? "extraordinaria" : "ordinaria",
      fecha: fechaMx(fecha),
      lugar: texto(formData, "lugar") || null,
      descripcion: texto(formData, "descripcion") || null,
      quorum_pct: quorum,
      creado_por: user.id,
      ...conVideo(formData, condominio.modulos),
    })
    .select("id")
    .single();
  if (error || !data) aviso("/admin/asambleas", "error", "No se pudo crear la asamblea.");
  revalidatePath("/admin/asambleas");
  redirect(ruta(data!.id));
}

export async function editarAsamblea(id: string, formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const titulo = texto(formData, "titulo");
  const fecha = texto(formData, "fecha");
  if (titulo.length < 3 || !fecha || Number.isNaN(Date.parse(fecha))) aviso(ruta(id), "error", "Escribe el título y la fecha.");
  const quorum = Math.min(100, Math.max(1, Number(texto(formData, "quorum")) || 50));
  const { error } = await supabase
    .from("asambleas")
    .update({ titulo, fecha: fechaMx(fecha), lugar: texto(formData, "lugar") || null, descripcion: texto(formData, "descripcion") || null, quorum_pct: quorum, ...conVideo(formData, condominio.modulos) })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  revalidatePath(ruta(id));
  revalidatePath("/admin/asambleas");
  aviso(ruta(id), error ? "error" : "ok", error ? "No se pudo guardar." : "Asamblea actualizada.");
}

export async function cambiarEstadoAsamblea(id: string, estado: "programada" | "en_curso" | "cerrada" | "cancelada") {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  await supabase.from("asambleas").update({ estado }).eq("id", id).eq("condominio_id", condominioId);
  if (estado === "cerrada") await supabase.from("asamblea_puntos").update({ abierta: false }).eq("asamblea_id", id);
  if (videoActivo(condominio.modulos)) {
    // Al cerrar o cancelar también termina la videoconferencia, para que no siga gastando minutos.
    if (estado === "cerrada" || estado === "cancelada") await terminarVideo(supabase, condominioId, id);
    else await avisarSala(id);
  }
  revalidatePath(ruta(id));
  aviso(ruta(id), "ok", estado === "en_curso" ? "Asamblea iniciada: los residentes ya pueden votar los puntos abiertos." : estado === "cerrada" ? "Asamblea cerrada." : "Asamblea actualizada.");
}

export async function agregarPunto(asambleaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const { data: a } = await supabase.from("asambleas").select("id").eq("id", asambleaId).eq("condominio_id", condominioId).maybeSingle();
  if (!a) aviso("/admin/asambleas", "error", "Asamblea no encontrada.");
  const titulo = texto(formData, "titulo");
  if (titulo.length < 3) aviso(ruta(asambleaId), "error", "Escribe el punto del orden del día.");
  const { count } = await supabase.from("asamblea_puntos").select("id", { count: "exact", head: true }).eq("asamblea_id", asambleaId);
  await supabase.from("asamblea_puntos").insert({ asamblea_id: asambleaId, orden: (count ?? 0) + 1, titulo, descripcion: texto(formData, "descripcion") || null, votacion: formData.get("votacion") === "on" });
  revalidatePath(ruta(asambleaId));
  aviso(ruta(asambleaId), "ok", "Punto agregado.");
}

export async function quitarPunto(asambleaId: string, puntoId: string) {
  const { supabase } = await contextoAdmin();
  await supabase.from("asamblea_puntos").delete().eq("id", puntoId).eq("asamblea_id", asambleaId);
  revalidatePath(ruta(asambleaId));
  aviso(ruta(asambleaId), "ok", "Punto eliminado.");
}

export async function abrirVotacion(asambleaId: string, puntoId: string) {
  const { supabase, condominio } = await contextoAdmin();
  const { error } = await supabase.from("asamblea_puntos").update({ abierta: true }).eq("id", puntoId).eq("asamblea_id", asambleaId).eq("votacion", true).eq("cerrado", false);
  revalidatePath(ruta(asambleaId));
  if (error) aviso(ruta(asambleaId), "error", "No se pudo abrir la votación.");
  if (videoActivo(condominio.modulos)) await avisarSala(asambleaId);
  aviso(ruta(asambleaId), "ok", "Votación abierta. La asamblea debe estar «en curso» para que los residentes voten.");
}

export async function cerrarVotacion(asambleaId: string, puntoId: string) {
  const { supabase, condominio } = await contextoAdmin();
  const { data, error } = await supabase.rpc("cerrar_votacion", { p_punto: puntoId });
  revalidatePath(ruta(asambleaId));
  if (error) aviso(ruta(asambleaId), "error", mensajeDe(error));
  if (videoActivo(condominio.modulos)) await avisarSala(asambleaId);
  aviso(ruta(asambleaId), "ok", `Votación cerrada: ${data}.`);
}

/** Asistencia y voto de quien está presente en persona. */
export async function registrarAsistencia(asambleaId: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const unidad = texto(formData, "unidad");
  const { data: u } = await supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("numero", unidad).maybeSingle();
  if (!u) aviso(ruta(asambleaId), "error", "Esa unidad no existe.");
  await supabase.from("asamblea_asistencia").upsert({ asamblea_id: asambleaId, unidad, asistente: texto(formData, "asistente") || null, presencial: true, registrado_por: user.id }, { onConflict: "asamblea_id,unidad" });
  revalidatePath(ruta(asambleaId));
  aviso(ruta(asambleaId), "ok", `Asistencia de la unidad ${unidad} registrada.`);
}

export async function quitarAsistencia(asambleaId: string, unidad: string) {
  const { supabase } = await contextoAdmin();
  await supabase.from("asamblea_asistencia").delete().eq("asamblea_id", asambleaId).eq("unidad", unidad);
  revalidatePath(ruta(asambleaId));
  aviso(ruta(asambleaId), "ok", `Asistencia de la unidad ${unidad} quitada.`);
}

export async function registrarVotoPresencial(asambleaId: string, puntoId: string, formData: FormData) {
  const { supabase, user } = await contextoAdmin();
  const unidad = texto(formData, "unidad");
  const voto = texto(formData, "voto");
  if (!["favor", "contra", "abstencion"].includes(voto)) aviso(ruta(asambleaId), "error", "Elige el voto.");
  const { data: asiste } = await supabase.from("asamblea_asistencia").select("unidad").eq("asamblea_id", asambleaId).eq("unidad", unidad).maybeSingle();
  if (!asiste) aviso(ruta(asambleaId), "error", "Primero registra la asistencia de esa unidad.");
  const { data: p } = await supabase.from("asamblea_puntos").select("cerrado").eq("id", puntoId).eq("asamblea_id", asambleaId).maybeSingle();
  if (!p || p.cerrado) aviso(ruta(asambleaId), "error", "La votación de este punto ya está cerrada.");
  await supabase.from("asamblea_votos").upsert({ punto_id: puntoId, unidad, voto, registrado_por: user.id }, { onConflict: "punto_id,unidad" });
  revalidatePath(ruta(asambleaId));
  aviso(ruta(asambleaId), "ok", `Voto de la unidad ${unidad} registrado.`);
}

export async function vincularActa(asambleaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const doc = texto(formData, "documento");
  if (!doc) aviso(ruta(asambleaId), "error", "Elige el documento del acta.");
  await supabase.from("asambleas").update({ acta_documento: doc }).eq("id", asambleaId).eq("condominio_id", condominioId);
  revalidatePath(ruta(asambleaId));
  aviso(ruta(asambleaId), "ok", "Acta vinculada a la asamblea.");
}

type Cliente = Awaited<ReturnType<typeof contextoAdmin>>["supabase"];
async function terminarVideo(supabase: Cliente, condominioId: string, id: string) {
  const { error } = await supabase.from("asambleas").update({ video_abierta_en: null }).eq("id", id).eq("condominio_id", condominioId);
  // Primero la base, para que nadie vuelva a entrar; después se saca a quienes siguen dentro.
  await cerrarSala(id);
  return !error;
}

/** Abre la sala y entra. Solo la administración la abre; los vecinos ven el botón para entrar en su Asamblea. */
export async function abrirVideo(id: string) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  if (!videoActivo(condominio.modulos)) aviso(ruta(id), "error", "La videoconferencia no está activa en este condominio.");
  const { data, error } = await supabase
    .from("asambleas").update({ video: true, video_abierta_en: new Date().toISOString() })
    .eq("id", id).eq("condominio_id", condominioId).in("estado", ["programada", "en_curso"]).select("id");
  if (error || !data?.length) aviso(ruta(id), "error", "No se pudo abrir la videoconferencia.");
  revalidatePath(ruta(id));
  redirect(`${ruta(id)}/sala`);
}

export async function cerrarVideo(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const bien = await terminarVideo(supabase, condominioId, id);
  revalidatePath(ruta(id));
  aviso(ruta(id), bien ? "ok" : "error", bien ? "Videoconferencia terminada." : "No se pudo terminar la videoconferencia.");
}

/** Las mismas acciones dentro de la videoconferencia: contestan sin cambiar de pantalla y avisan a quienes están en la sala. */
export async function iniciarEnSala(id: string): Promise<Resultado> {
  const { supabase, condominioId } = await contextoAdmin();
  const { data, error } = await supabase.from("asambleas").update({ estado: "en_curso" }).eq("id", id).eq("condominio_id", condominioId).eq("estado", "programada").select("id");
  if (error || !data?.length) return { error: "No se pudo iniciar la Asamblea." };
  await avisarSala(id);
  revalidatePath(`${ruta(id)}/sala`);
  return null;
}

export async function moverVotacionEnSala(id: string, puntoId: string, _previo: Resultado, formData: FormData): Promise<Resultado> {
  const { supabase } = await contextoAdmin();
  const { error } = formData.get("valor") === "cerrar"
    ? await supabase.rpc("cerrar_votacion", { p_punto: puntoId })
    : await supabase.from("asamblea_puntos").update({ abierta: true }).eq("id", puntoId).eq("asamblea_id", id).eq("votacion", true).eq("cerrado", false);
  if (error) return { error: mensajeDe(error) };
  await avisarSala(id);
  revalidatePath(`${ruta(id)}/sala`);
  return null;
}
