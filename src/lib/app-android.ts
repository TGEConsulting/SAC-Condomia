import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { moduloActivo } from "@/lib/modulos";
import instalador from "@/lib/instalador-android.json";

/** Lo que la página necesita para ofrecer la app de Android. */
export type Descarga = { ruta: string; codigo: number; version: string; megas: number; prueba: boolean };

/**
 * El instalador que se ofrece a esta persona, o null si no hay (docs/APP_ANDROID.md).
 * `para` en instalador-android.json: «nadie», «prueba» (solo el superadministrador) o «todos» (residentes con interfón de caseta).
 */
export async function descargaAndroid(supabase: SupabaseClient, usuario: string, modulos: Record<string, boolean>): Promise<Descarga | null> {
  const { para, version, codigo, bytes } = instalador;
  if (!version || (para !== "prueba" && para !== "todos") || !moduloActivo(modulos, "interfon")) return null;
  const prueba = para === "prueba";
  if (prueba) {
    const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", usuario).maybeSingle();
    if (!data?.es_superadmin) return null;
  }
  return { ruta: `/app/Condomia-${version}.apk`, codigo, version, megas: Math.ceil(bytes / 1_000_000), prueba };
}
