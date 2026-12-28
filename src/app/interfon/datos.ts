import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ahoraMs } from "@/lib/fechas";
import { autorizacionVigente, esReglaCasa, estadoVisible, instruccionCaseta, REGLA_INICIAL, VIGENCIA_MS, type EstadoLlamada, type Mensaje, COLUMNAS_MENSAJE, COLUMNAS_DEVOLUCION, COLUMNAS_LLAMADA, MAX_DEVOLUCIONES, puedeLlamarCaseta, VENTANA_CASA_MS, type Devolucion, type Llamada, type ReglaCasa, type ReglaVigente } from "@/lib/interfon";

/** Últimos mensajes del hilo de una casa, del más antiguo al más reciente. Lo que se puede leer lo decide la base. */
export async function mensajesDeCasa(supabase: SupabaseClient, condominioId: string, unidad: string): Promise<Mensaje[]> {
  const { data } = await supabase
    .from("interfon_mensajes")
    .select(COLUMNAS_MENSAJE)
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

/** La regla que dejó la casa para este tipo de llegada. Si no eligió, o no se pudo consultar, vale la más segura: no dejar pasar. */
export async function reglaDeLlamada(supabase: SupabaseClient, id: string): Promise<ReglaVigente> {
  const { data } = await supabase.rpc("interfon_regla_de_llamada", { p_llamada: id });
  const r = data as { regla?: unknown; elegida?: boolean; bloqueada?: boolean } | null;
  const bloqueada = r?.bloqueada === true;
  return r && esReglaCasa(r.regla) ? { regla: r.regla, elegida: r.elegida === true, bloqueada } : { regla: REGLA_INICIAL, elegida: false, bloqueada };
}

/** Las casas de «Unidades bloqueadas» (no cualquiera que deba): la caseta solo recibe los números. Si no se pudo consultar va vacía, y la base de todos modos no deja llamarles. */
export async function casasBloqueadas(supabase: SupabaseClient, condominioId: string): Promise<string[]> {
  const { data } = await supabase.rpc("unidades_bloqueadas_caseta", { p_condominio: condominioId });
  return (Array.isArray(data) ? data : []).map(String);
}

/** Llamada sin respuesta con la que la regla permite registrar la entrada: llena la casa y el nombre, y no autoriza nada. Sirve una vez.
 *  Si la casa contestó y no decidió, la regla no aplica. */
export async function llamadaSinRespuesta(supabase: SupabaseClient, condominioId: string, id: string) {
  const [vigente, { data }] = await Promise.all([
    reglaDeLlamada(supabase, id),
    supabase.from("interfon_llamadas").select("id, unidad, visitante, motivo, estado, expira_en, contestada_en, regla_usada_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle(),
  ]);
  if (!data || data.contestada_en || data.regla_usada_en || !instruccionCaseta(vigente, data.motivo).registro) return null;
  const l = data as { id: string; unidad: string; visitante: string; motivo: string; estado: EstadoLlamada; expira_en: string };
  const ahora = ahoraMs();
  return estadoVisible(l, ahora) === "sin_respuesta" && Date.parse(l.expira_en) > ahora - VIGENCIA_MS ? { id: l.id, unidad: l.unidad, visitante: l.visitante, motivo: l.motivo, regla: vigente.regla as ReglaCasa } : null;
}

/** En qué quedó una llamada que venció mientras el vigilante llenaba el registro: la casa pudo contestar tarde, y esa respuesta manda. */
export async function respuestaTardia(supabase: SupabaseClient, condominioId: string, id: string): Promise<{ estado: EstadoLlamada; unidad: string } | null> {
  const { data } = await supabase.from("interfon_llamadas").select("estado, unidad").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  return data as { estado: EstadoLlamada; unidad: string } | null;
}

/** Las veces que las casas llamaron a la caseta por estas llamadas, de la más reciente a la más antigua. */
export async function devolucionesDe(supabase: SupabaseClient, llamadas: string[]): Promise<Devolucion[]> {
  if (!llamadas.length) return [];
  const { data } = await supabase.from("interfon_devoluciones").select(COLUMNAS_DEVOLUCION).in("llamada_id", llamadas).order("creado_en", { ascending: false });
  return (data ?? []) as Devolucion[];
}

/** La llamada más reciente de la caseta por la que esta casa todavía puede llamarle, si la hay. */
export async function llamadaPorDevolver(supabase: SupabaseClient, condominioId: string, unidad: string): Promise<Llamada | null> {
  const ahora = ahoraMs();
  const { data } = await supabase
    .from("interfon_llamadas")
    .select(COLUMNAS_LLAMADA)
    .eq("condominio_id", condominioId)
    .eq("unidad", unidad)
    .gte("expira_en", new Date(ahora - VENTANA_CASA_MS).toISOString())
    .order("creado_en", { ascending: false })
    .limit(10);
  const recientes = (data ?? []) as Llamada[];
  // La caseta suele cancelar para volver a llamar: esa llamada ya no se ofrece si hubo otra después. Tampoco la de alguien por quien ya
  // volvieron a llamar. En la pantalla de cada llamada el botón sigue.
  const quien = (l: Llamada) => l.visitante.trim().toLowerCase();
  const reemplazada = (l: Llamada, i: number) => recientes.slice(0, i).some((otra) => l.estado === "cancelada" || quien(otra) === quien(l));
  const posibles = recientes.filter((l, i) => puedeLlamarCaseta(l, ahora) && !reemplazada(l, i));
  if (!posibles.length) return null;
  const hechas = await devolucionesDe(supabase, posibles.map((l) => l.id));
  return posibles.find((l) => hechas.filter((d) => d.llamada_id === l.id).length < MAX_DEVOLUCIONES) ?? null;
}
