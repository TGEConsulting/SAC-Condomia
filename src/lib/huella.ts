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
 * El celular de la caseta lo usan varias personas: con una cuenta de vigilante no se ofrece, y la base quita las llaves que hubiera.
 * El superadministrador sí: entra a todos los roles para probarlos, y su cuenta nunca es la de una caseta.
 */
export function admiteHuella(inscripciones: InscripcionSesion[], superadmin: boolean) {
  if (superadmin) return true;
  return PARA === "todos" && inscripciones.length > 0 && !inscripciones.some((i) => i.rol === "vigilante");
}

/** ¿A esta persona se le ofrece entrar con huella? Se lee de la base en cada pantalla. */
export async function puedeUsarHuella(supabase: SupabaseClient, usuario: string) {
  const [{ data: perfil }, { data: inscripciones }] = await Promise.all([
    supabase.from("perfiles").select("es_superadmin").eq("id", usuario).maybeSingle(),
    supabase.from("inscripciones").select("rol, comite").eq("user_id", usuario).eq("estado", "activo"),
  ]);
  return admiteHuella(inscripciones ?? [], !!perfil?.es_superadmin);
}
