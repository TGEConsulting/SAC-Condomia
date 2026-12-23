import "server-only";
import { adminClient } from "@/lib/supabase/admin";

const esCorreo = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/**
 * A quién le llega la respuesta cuando un vecino contesta un correo de la aplicación.
 * El remitente (avisos@…) no tiene buzón, así que sin esto la respuesta rebota.
 * Orden: el correo de respuesta del condominio (condominios.correo_respuesta); si no tiene,
 * RESEND_REPLY_TO para todos los condominios; si tampoco, los correos de los administradores activos.
 * Nunca lanza: sin dirección de respuesta el correo se envía igual.
 */
export async function responderA(condominioId: string): Promise<string[]> {
  try {
    const db = adminClient();
    const { data: condo } = await db.from("condominios").select("correo_respuesta").eq("id", condominioId).maybeSingle();
    const propio = String(condo?.correo_respuesta ?? "").trim().toLowerCase();
    if (esCorreo(propio)) return [propio];
    const fija = (process.env.RESEND_REPLY_TO ?? "").split(",").map((s) => s.trim()).filter(esCorreo);
    if (fija.length) return fija;
    const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "administrador").eq("estado", "activo");
    const ids = [...new Set((insc ?? []).map((i) => i.user_id as string))];
    if (!ids.length) return [];
    const { data: perfiles } = await db.from("perfiles").select("correo").in("id", ids);
    return [...new Set((perfiles ?? []).map((p) => String(p.correo ?? "").trim().toLowerCase()).filter(esCorreo))].slice(0, 5);
  } catch {
    return [];
  }
}
