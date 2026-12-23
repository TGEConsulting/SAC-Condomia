import type { SupabaseClient } from "@supabase/supabase-js";
import { FECHA_VERSION, PUBLICADA_EN, VERSION } from "@/lib/privacidad";
import { CONTACTO } from "./(publico)/contenido";
import { TarjetaPrivacidad } from "./aviso-privacidad-tarjeta";

/**
 * Aviso de que cambió el aviso de privacidad. Sale al entrar, en todos los roles, hasta que la persona lo cierra
 * una vez en cualquier equipo. No sale a quien creó su cuenta cuando esta versión ya estaba publicada.
 */
export async function AvisoPrivacidad({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  const [perfil, registro] = await Promise.all([
    supabase.from("perfiles").select("creado_en").eq("id", userId).maybeSingle(),
    supabase.from("privacidad_avisos").select("visto_en").eq("user_id", userId).eq("version", VERSION).maybeSingle(),
  ]);
  // Si la consulta falla no se muestra: sin registro no se podría cerrar y saldría en cada pantalla.
  if (perfil.error || registro.error || !perfil.data) return null;
  if (registro.data?.visto_en || Date.parse(perfil.data.creado_en) >= Date.parse(PUBLICADA_EN)) return null;
  return <TarjetaPrivacidad fecha={FECHA_VERSION} correo={CONTACTO.correo} />;
}
