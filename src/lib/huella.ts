import type { SupabaseClient } from "@supabase/supabase-js";
import type { InscripcionSesion } from "@/lib/sesion";

/**
 * Entrar con la huella (docs/ENTRAR_CON_HUELLA.md). El celular guarda una llave que solo abre con la huella, el rostro o el PIN de la
 * persona; Supabase guarda la parte pública. Condomia nunca recibe la huella ni guarda la contraseña.
 *
 * A quién se le ofrece activarla: «prueba» (solo el superadministrador) o «todos». Quien ya la activó siempre puede entrar con ella.
 */
export const PARA: "prueba" | "todos" = "prueba";

/** Las llaves se crean para este dominio y solo sirven en él: en otra dirección (una vista previa) no se ofrecen. */
export const DOMINIO = "condomia.mx";

/** En este navegador se activó la huella: el inicio de sesión enseña el botón. No da permisos; guarda qué llave es, no la llave. */
export const COOKIE_HUELLA = "huella";

/**
 * En este celular ha entrado una cuenta de vigilante: es el de la caseta, y ahí no se le ofrece a nadie, sea cual sea su cuenta.
 * Dura 7 días y se renueva sola, porque el vigilante entra cada 24 horas. Así, un celular donde se probó una vez deja de contar.
 */
export const COOKIE_CASETA = "celular_caseta";
export const opcionesCaseta = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 86400 };

/** Al entrar a un condominio: ¿hay que marcar este celular como el de la caseta? El superadministrador entra ahí solo para probar. */
export async function esCelularDeCaseta(supabase: SupabaseClient, usuario: string, rol: string) {
  if (rol !== "vigilante") return false;
  const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", usuario).maybeSingle();
  return !data?.es_superadmin;
}

/**
 * El celular de la caseta lo usan varias personas: con una cuenta de vigilante no se ofrece, y la base quita las llaves que hubiera.
 * El superadministrador sí: entra a todos los roles para probarlos, y su cuenta nunca es la de una caseta.
 */
export function admiteHuella(inscripciones: InscripcionSesion[], superadmin: boolean) {
  if (superadmin) return true;
  return PARA === "todos" && inscripciones.length > 0 && !inscripciones.some((i) => i.rol === "vigilante");
}

/** ¿A esta persona, en este celular, se le ofrece entrar con huella? Se lee de la base en cada pantalla. */
export async function puedeUsarHuella(supabase: SupabaseClient, usuario: string, galletas: { has(nombre: string): boolean }) {
  if (galletas.has(COOKIE_CASETA)) return false;
  const [{ data: perfil }, { data: inscripciones }] = await Promise.all([
    supabase.from("perfiles").select("es_superadmin").eq("id", usuario).maybeSingle(),
    supabase.from("inscripciones").select("rol, comite").eq("user_id", usuario).eq("estado", "activo"),
  ]);
  return admiteHuella(inscripciones ?? [], !!perfil?.es_superadmin);
}
