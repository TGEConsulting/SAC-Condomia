"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { contextoRol, type Rol } from "@/lib/contexto";
import { enviarPrueba, type ResultadoPrueba } from "@/lib/push";

type Suscripcion = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Cualquier persona con sesión y rol activo puede recibir avisos (residentes, administración, comité y vigilancia). */
const TODOS: Rol[] = ["administrador", "vigilante", "residente", "comite", "proveedor", "contador"];

export async function guardarSuscripcion(s: Suscripcion): Promise<boolean> {
  const { supabase, user } = await contextoRol(TODOS);
  if (!s?.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) return false;
  const { error } = await supabase
    .from("suscripciones_push")
    .upsert({ user_id: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }, { onConflict: "endpoint" });
  return !error;
}

export async function quitarSuscripcion(endpoint: string): Promise<void> {
  const { supabase, user } = await contextoRol(TODOS);
  await supabase.from("suscripciones_push").delete().eq("user_id", user.id).eq("endpoint", endpoint);
}

/**
 * Aviso de prueba, solo al teléfono que lo pide. El primero sale al momento y dice si el teléfono sigue registrado;
 * el segundo espera a que la persona cierre la app, para que oiga cómo suena cerrada.
 */
export async function probarAviso(endpoint: string): Promise<ResultadoPrueba> {
  const { supabase, user } = await contextoRol(TODOS);
  const { data } = await supabase.from("suscripciones_push").select("id, endpoint, p256dh, auth").eq("user_id", user.id).eq("endpoint", String(endpoint)).maybeSingle();
  if (!data) return "caducado";
  const resultado = await enviarPrueba(data);
  if (resultado === "enviado") {
    after(async () => {
      await new Promise((listo) => setTimeout(listo, 15_000));
      await enviarPrueba(data, 10); // cerrada, suena seguido como una llamada
    });
  }
  return resultado;
}

export async function marcarLeidas() {
  const { supabase, user } = await contextoRol(TODOS);
  await supabase.from("notificaciones").update({ leida_en: new Date().toISOString() }).eq("user_id", user.id).is("leida_en", null);
  revalidatePath("/residente", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/vigilante", "layout");
}
