"use server";

import { revalidatePath } from "next/cache";
import { contextoRol } from "@/lib/contexto";

type Suscripcion = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function guardarSuscripcion(s: Suscripcion): Promise<boolean> {
  const { supabase, user } = await contextoRol(["residente"]);
  if (!s?.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) return false;
  const { error } = await supabase
    .from("suscripciones_push")
    .upsert({ user_id: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }, { onConflict: "endpoint" });
  return !error;
}

export async function quitarSuscripcion(endpoint: string): Promise<void> {
  const { supabase, user } = await contextoRol(["residente"]);
  await supabase.from("suscripciones_push").delete().eq("user_id", user.id).eq("endpoint", endpoint);
}

export async function marcarLeidas() {
  const { supabase, user } = await contextoRol(["residente"]);
  await supabase.from("notificaciones").update({ leida_en: new Date().toISOString() }).eq("user_id", user.id).is("leida_en", null);
  revalidatePath("/residente", "layout");
}
