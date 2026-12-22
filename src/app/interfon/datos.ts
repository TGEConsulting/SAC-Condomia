import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ahoraMs } from "@/lib/fechas";
import { autorizacionVigente, type Mensaje } from "@/lib/interfon";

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
