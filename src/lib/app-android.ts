import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Rol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import instalador from "@/lib/instalador-android.json";

/** Una versión que solo prueba el superadministrador mientras a los demás se les sigue ofreciendo la de arriba. */
type Archivo = { version: string; codigo: number; sha256: string; bytes: number };
const siguiente = (instalador as { prueba?: Archivo }).prueba;

/** Lo que la página necesita para ofrecer la app de Android. `codigo`: el de la versión que descarga «Actualizar», dentro de la app. */
export type Descarga = { ruta: string; codigo: number; version: string; megas: number; prueba: boolean };

/**
 * El instalador que se ofrece a esta persona, o null si no hay (docs/APP_ANDROID.md).
 * `para` en instalador-android.json: «nadie», «prueba» (solo el superadministrador), «residentes» o «todos» (todos los roles). Siempre en
 * condominios con interfón de caseta. Si hay `prueba`, el superadministrador descarga esa.
 */
export async function descargaAndroid(supabase: SupabaseClient, usuario: string, modulos: Record<string, boolean>, rol: Rol = "residente"): Promise<Descarga | null> {
  const { para, version, codigo, bytes } = instalador;
  if (!version || !["prueba", "residentes", "todos"].includes(para) || (para === "residentes" && rol !== "residente") || !moduloActivo(modulos, "interfon")) return null;
  let prueba = para === "prueba";
  if (prueba || siguiente) {
    const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", usuario).maybeSingle();
    if (prueba && !data?.es_superadmin) return null;
    prueba = !!data?.es_superadmin;
  }
  const archivo = prueba && siguiente ? siguiente : { version, bytes };
  return { ruta: `/app/Condomia-${archivo.version}.apk`, codigo, version: archivo.version, megas: Math.ceil(archivo.bytes / 1_000_000), prueba };
}
