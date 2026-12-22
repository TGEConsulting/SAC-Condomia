import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ahoraMs } from "@/lib/fechas";
import { autorizacionVigente, esRegla, estadoVisible, REGLA_INICIAL, REGLAS_SIN_RESPUESTA, VIGENCIA_MS, type EstadoLlamada, type Mensaje, type ReglaSinRespuesta } from "@/lib/interfon";

/** Últimos mensajes del hilo de una casa, del más antiguo al más reciente. Lo que se puede leer lo decide la base. */
export async function mensajesDeCasa(supabase: SupabaseClient, condominioId: string, unidad: string): Promise<Mensaje[]> {
  const { data } = await supabase
    .from("interfon_mensajes")
    .select("id, de, texto, leido_en, creado_en")
    .eq("condominio_id", condominioId)
    .eq("unidad", unidad)
    .order("creado_en", { ascending: false })
    .limit(60);
  return ((data ?? []) as Mensaje[]).reverse();
}

/** Los errores que escribe la base (P0001) ya vienen en palabras para la persona; cualquier otro se reemplaza. */
export const mensajeDeError = (e: { code?: string; message: string }, otro: string) => (e.code === "P0001" ? e.message : otro);

/** La llamada con la que la caseta va a registrar una entrada o entrega, si todavía sirve. La base lo vuelve a comprobar al guardar. */
export async function llamadaVigente(supabase: SupabaseClient, condominioId: string, id: string) {
  const { data } = await supabase.from("interfon_llamadas").select("id, unidad, visitante, estado, usada_en, respondida_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  return data && autorizacionVigente(data, ahoraMs()) ? (data as { id: string; unidad: string; visitante: string }) : null;
}

/** Regla del condominio para cuando nadie contesta. Si no eligió, o no se pudo consultar, vale la más segura. */
export async function reglaSinRespuesta(supabase: SupabaseClient, condominioId: string): Promise<ReglaSinRespuesta> {
  const { data } = await supabase.from("interfon_config").select("sin_respuesta").eq("condominio_id", condominioId).maybeSingle();
  return esRegla(data?.sin_respuesta) ? data.sin_respuesta : REGLA_INICIAL;
}

/** Llamada sin respuesta con la que la regla del condominio permite registrar la entrada: solo llena la casa y el nombre, no autoriza nada. */
export async function llamadaSinRespuesta(supabase: SupabaseClient, condominioId: string, id: string) {
  const [regla, { data }] = await Promise.all([
    reglaSinRespuesta(supabase, condominioId),
    supabase.from("interfon_llamadas").select("id, unidad, visitante, estado, expira_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle(),
  ]);
  if (!data || !REGLAS_SIN_RESPUESTA[regla].registro) return null;
  const l = data as { id: string; unidad: string; visitante: string; estado: EstadoLlamada; expira_en: string };
  const ahora = ahoraMs();
  return estadoVisible(l, ahora) === "sin_respuesta" && Date.parse(l.expira_en) > ahora - VIGENCIA_MS ? { id: l.id, unidad: l.unidad, visitante: l.visitante, regla } : null;
}

/** En qué quedó una llamada que venció mientras el vigilante llenaba el registro: la casa pudo contestar tarde, y esa respuesta manda. */
export async function respuestaTardia(supabase: SupabaseClient, condominioId: string, id: string): Promise<{ estado: EstadoLlamada; unidad: string } | null> {
  const { data } = await supabase.from("interfon_llamadas").select("estado, unidad").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  return data as { estado: EstadoLlamada; unidad: string } | null;
}
