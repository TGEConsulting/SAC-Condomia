"use server";

import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { VERSION } from "@/lib/privacidad";

/** La persona cerró el aviso del cambio de privacidad: no vuelve a salir en esta versión. */
export async function cerrarAvisoPrivacidad(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  // Solo se escriben estas columnas: si ya había registro del correo enviado, se conserva.
  const { error } = await adminClient().from("privacidad_avisos").upsert({ user_id: user.id, version: VERSION, visto_en: new Date().toISOString() }, { onConflict: "user_id,version" });
  return { ok: !error };
}
