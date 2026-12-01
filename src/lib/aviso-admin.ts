import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { correoConfigurado, enviarCorreo, escapar, URL_SITIO } from "@/lib/envio";

/**
 * Avisa a los administradores del condominio (notificación en la aplicación y correo) que la
 * aplicación envió correos o notificaciones automáticas, con un resumen de lo enviado.
 * Nunca lanza: un fallo aquí no debe romper el envío automático que se está reportando.
 */
export async function avisarAdministradores(
  db: SupabaseClient,
  condominioId: string,
  nombreCondominio: string,
  titulo: string,
  lineas: string[],
  url = "/admin",
) {
  try {
    const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "administrador").eq("estado", "activo");
    const admins = [...new Set((insc ?? []).map((i) => i.user_id as string))];
    if (!admins.length) return;

    await db.from("notificaciones").insert(admins.map((user_id) => ({ user_id, condominio_id: condominioId, titulo, cuerpo: lineas.join(" · "), url })));

    if (!correoConfigurado()) return;
    const { data: perfiles } = await db.from("perfiles").select("correo").in("id", admins);
    const correos = [...new Set((perfiles ?? []).map((p) => String(p.correo ?? "").trim()).filter(Boolean))];
    if (!correos.length) return;
    const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:560px">
      <h2 style="margin:0 0 8px">${escapar(nombreCondominio)}</h2>
      <p style="margin:0 0 12px"><strong>${escapar(titulo)}</strong></p>
      <ul style="padding-left:18px">${lineas.map((l) => `<li>${escapar(l)}</li>`).join("")}</ul>
      <p style="font-size:12px;color:#3b4660;margin-top:16px">Aviso automático de SAC Condomia a la administración. Revisa el detalle en <a href="${URL_SITIO}${url}">${URL_SITIO}</a>.</p></div>`;
    await enviarCorreo(correos, `Aviso de la aplicación · ${titulo}`, html);
  } catch {
    // el aviso a la administración es informativo
  }
}
