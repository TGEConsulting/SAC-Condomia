"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { despacharPush } from "@/lib/push";
import { terminarVoz } from "@/lib/voz";
import { mensajeDeError } from "@/app/interfon/datos";
import { esReglaCasa, reglasPara, TIPOS_REGLA, type EstadoLlamada } from "@/lib/interfon";

export type Respuesta = { resultado: "ok" | "ya_respondida" | "cancelada" | "tarde"; estado: EstadoLlamada } | { error: string };

export async function responderLlamada(id: string, autoriza: boolean): Promise<Respuesta> {
  const { supabase } = await contextoRol(["residente"]);
  if (typeof autoriza !== "boolean") return { error: "Falta la respuesta." };
  const { data, error } = await supabase.rpc("interfon_responder", { p_llamada: id, p_autoriza: autoriza });
  if (error) return { error: mensajeDeError(error, "No se pudo enviar tu respuesta. Intenta de nuevo.") };
  // Al autorizar no se cuelga: siguen hablando hasta que alguien cuelgue o se acabe el tiempo de la llamada.
  after(() => Promise.all([despacharPush().catch(() => 0), (data as { estado?: string }).estado === "autorizada" ? null : terminarVoz(id)]));
  return data as Respuesta;
}

export async function enviarDesdeCasa(unidad: string, texto: string): Promise<string | null> {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("interfon_enviar", { p_condominio: condominioId, p_unidad: String(unidad), p_de: "casa", p_texto: String(texto) });
  if (error) return mensajeDeError(error, "No se pudo enviar. Intenta de nuevo.");
  after(() => despacharPush().catch(() => 0));
  return null;
}

export async function leerEnCasa(unidad: string): Promise<void> {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  await supabase.rpc("interfon_leer", { p_condominio: condominioId, p_unidad: String(unidad), p_de: "casa" });
}

/** Las reglas de la casa para cuando nadie contesta. La base vuelve a comprobar que sea residente de esa casa. */
export async function guardarReglasCasa(formData: FormData): Promise<void> {
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  const ruta = "/residente/interfon/reglas";
  for (const { motivo } of TIPOS_REGLA) {
    const elegida = formData.get(motivo);
    if (elegida === null) continue; // ese tipo no venía en el formulario: se queda como está
    if (!esReglaCasa(elegida) || !reglasPara(motivo).includes(elegida)) redirect(`${ruta}?error=${encodeURIComponent("Elige una opción.")}`);
    const { error } = await supabase.rpc("interfon_guardar_regla_casa", { p_condominio: condominioId, p_unidad: unidad, p_motivo: motivo, p_regla: elegida });
    if (error) redirect(`${ruta}?error=${encodeURIComponent(mensajeDeError(error, "No se pudieron guardar las reglas. Intenta de nuevo."))}`);
  }
  after(() => despacharPush().catch(() => 0));
  revalidatePath("/residente/interfon", "layout");
  redirect(`${ruta}?ok=${encodeURIComponent("Reglas guardadas.")}`);
}

/** El audio ya se subió desde el celular al bucket interfon_audios; la base comprueba que sea de esta persona y de esta casa. */
export async function enviarAudioDesdeCasa(unidad: string, ruta: string, segundos: number, transcripcion = ""): Promise<string | null> {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const base = { p_condominio: condominioId, p_unidad: String(unidad), p_de: "casa", p_audio: String(ruta), p_segundos: Math.round(Number(segundos)) };
  const texto = String(transcripcion ?? "").trim().slice(0, 280);
  let { error } = await supabase.rpc("interfon_enviar_audio", texto ? { ...base, p_transcripcion: texto } : base);
  // Si la base aún no tiene la versión con transcripción, el audio se manda sin ella.
  if (error?.code === "PGRST202" && texto) ({ error } = await supabase.rpc("interfon_enviar_audio", base));
  if (error) return mensajeDeError(error, "No se pudo enviar el audio. Intenta de nuevo.");
  after(() => despacharPush().catch(() => 0));
  return null;
}
