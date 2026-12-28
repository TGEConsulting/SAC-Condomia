import type { SupabaseClient } from "@supabase/supabase-js";
import { escapar } from "@/lib/envio";

/** Dirección pública del logo a partir de su ruta guardada, o null si el condominio no tiene. */
export const urlLogo = (supabase: SupabaseClient, ruta: string | null | undefined) => (ruta ? supabase.storage.from("logos").getPublicUrl(ruta).data.publicUrl : null);

/** Encabezado de los correos con documentos: logo, condominio y título sobre una franja azul marino. Con tablas, para que se vea igual en Outlook. */
export function cabeceraCorreo(condominio: string, titulo: string, logoUrl?: string | null) {
  return `<table role="presentation" style="width:100%;border-collapse:collapse;border-bottom:4px solid #132c4b;margin-bottom:16px"><tr>${
    logoUrl ? `<td style="padding:0 16px 10px 0;width:1%;vertical-align:middle"><img src="${escapar(logoUrl)}" alt="${escapar(condominio)}" style="max-height:64px;max-width:150px;height:auto;display:block" height="64"></td>` : ""
  }<td style="padding:0 0 10px;vertical-align:middle"><div style="font-size:20px;font-weight:bold;color:#132c4b">${escapar(condominio)}</div><div style="font-size:14px;color:#1d6fa5;font-weight:bold">${escapar(titulo)}</div></td></tr></table>`;
}
