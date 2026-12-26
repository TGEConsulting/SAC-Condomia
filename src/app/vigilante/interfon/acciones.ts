"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { despacharPush } from "@/lib/push";
import { terminarVoz } from "@/lib/voz";
import { mensajeDeError } from "@/app/interfon/datos";

const RUTA = "/vigilante/interfon";
const caseta = () => contextoRol(["vigilante"]);
/** El aviso sale en cuanto se responde a la pantalla: el vigilante no espera a que se entregue a cada celular. */
const avisar = () => after(() => despacharPush().catch(() => 0));

export async function llamarCasa(formData: FormData) {
  const { supabase, condominioId } = await caseta();
  const { data, error } = await supabase.rpc("interfon_llamar", {
    p_condominio: condominioId,
    p_unidad: String(formData.get("unidad") ?? "").trim(),
    p_visitante: String(formData.get("visitante") ?? ""),
    p_motivo: String(formData.get("motivo") ?? ""),
  });
  if (error) redirect(`${RUTA}?error=${encodeURIComponent(mensajeDeError(error, "No se pudo llamar a la casa. Intenta de nuevo."))}`);
  avisar();
  redirect(`${RUTA}/llamada/${data}`);
}

/** Repite el aviso (lo pide la pantalla sola) o, con `reintento`, vuelve a llamar después de una llamada sin respuesta. */
export async function repetirLlamada(id: string, reintento: boolean): Promise<string | null> {
  const { supabase } = await caseta();
  const { error } = await supabase.rpc("interfon_repetir", { p_llamada: id, p_reintento: reintento === true });
  if (error) return mensajeDeError(error, "No se pudo volver a llamar. Intenta de nuevo.");
  avisar();
  return null;
}

/** Sin `cancelar`, solo cierra la llamada si su tiempo ya se acabó. */
export async function cerrarLlamada(id: string, cancelar: boolean): Promise<string | null> {
  const { supabase } = await caseta();
  const { error } = await supabase.rpc("interfon_cerrar", { p_llamada: id, p_cancelar: cancelar === true });
  if (error) return mensajeDeError(error, "No se pudo cancelar. Intenta de nuevo.");
  after(() => terminarVoz(id));
  return null;
}

export async function enviarDesdeCaseta(unidad: string, texto: string): Promise<string | null> {
  const { supabase, condominioId } = await caseta();
  const { error } = await supabase.rpc("interfon_enviar", { p_condominio: condominioId, p_unidad: String(unidad), p_de: "caseta", p_texto: String(texto) });
  if (error) return mensajeDeError(error, "No se pudo enviar. Intenta de nuevo.");
  avisar();
  return null;
}

export async function leerEnCaseta(unidad: string): Promise<void> {
  const { supabase, condominioId } = await caseta();
  await supabase.rpc("interfon_leer", { p_condominio: condominioId, p_unidad: String(unidad), p_de: "caseta" });
}

/** El audio ya se subió desde el celular al bucket interfon_audios; la base comprueba que sea de esta persona y de esta casa. */
export async function enviarAudioDesdeCaseta(unidad: string, ruta: string, segundos: number, transcripcion = ""): Promise<string | null> {
  const { supabase, condominioId } = await caseta();
  const base = { p_condominio: condominioId, p_unidad: String(unidad), p_de: "caseta", p_audio: String(ruta), p_segundos: Math.round(Number(segundos)) };
  const texto = String(transcripcion ?? "").trim().slice(0, 280);
  let { error } = await supabase.rpc("interfon_enviar_audio", texto ? { ...base, p_transcripcion: texto } : base);
  // Si la base aún no tiene la versión con transcripción, el audio se manda sin ella.
  if (error?.code === "PGRST202" && texto) ({ error } = await supabase.rpc("interfon_enviar_audio", base));
  if (error) return mensajeDeError(error, "No se pudo enviar el audio. Intenta de nuevo.");
  avisar();
  return null;
}
