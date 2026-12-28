"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { contextoRol, type Rol } from "@/lib/contexto";
import { anterioresDelIphone } from "@/lib/apns";
import { enviarPrueba, huellaDeAparato, probarCelular, revisarCelular, type ResultadoPrueba } from "@/lib/push";
import { COOKIE_CELULAR, opcionesCelular } from "@/lib/sesion";
import { adminClient } from "@/lib/supabase/admin";

type Suscripcion = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Cualquier persona con sesión y rol activo puede recibir avisos (residentes, administración, comité y vigilancia). */
const TODOS: Rol[] = ["administrador", "vigilante", "residente", "comite", "proveedor", "contador"];

export async function guardarSuscripcion(s: Suscripcion, modelo?: string): Promise<boolean> {
  const { supabase, user } = await contextoRol(TODOS);
  if (!s?.endpoint?.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) return false;
  const { error } = await supabase
    .from("suscripciones_push")
    .upsert({ user_id: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, aparato: huellaDeAparato(user.id, modelo) }, { onConflict: "endpoint" });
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

/** `p256dh` y `auth`: las claves del celular para cifrar sus avisos. La base no acepta un celular sin ellas. */
export type Celular = { registro: string; modelo: string; p256dh: string; auth: string };

/** La app de Condomia para celular: desde ahora le llegan los avisos de la cuenta que está abierta en ella. */
export async function guardarCelular({ registro, modelo, p256dh, auth }: Celular): Promise<boolean> {
  const { supabase, user } = await contextoRol(TODOS);
  if (![registro, p256dh, auth].every((v) => typeof v === "string" && v)) return false;
  const { error } = await supabase.rpc("registrar_celular", { p_registro: registro, p_p256dh: p256dh, p_auth: auth, p_aparato: huellaDeAparato(user.id, modelo) });
  if (error) return false;
  for (const parecido of anterioresDelIphone(registro)) await adminClient().from("celulares_app").delete().like("registro", parecido).neq("registro", registro);
  // Para dejar de avisarle al cerrar la sesión (app/acciones.ts), aunque la app ya no conteste.
  (await cookies()).set(COOKIE_CELULAR, registro, opcionesCelular);
  return true;
}

/** Prueba completa de la app: revisa el registro al momento y, 15 segundos después, la hace sonar ya cerrada. */
export async function probarTimbreDeApp(registro: string): Promise<ResultadoPrueba> {
  const { user } = await contextoRol(TODOS);
  const { data } = await adminClient().from("celulares_app").select("id, registro, p256dh, auth").eq("user_id", user.id).eq("registro", String(registro)).maybeSingle();
  if (!data) return "caducado";
  const resultado = await revisarCelular(data);
  if (resultado === "enviado") {
    after(async () => {
      await new Promise((listo) => setTimeout(listo, 15_000));
      await probarCelular(data, 30);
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
