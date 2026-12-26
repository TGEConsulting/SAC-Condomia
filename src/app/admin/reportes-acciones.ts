"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo } from "@/lib/envio";
import { plantillaReporteMensual, type ResumenMensual } from "@/lib/reporte-correo";

const RUTA = "/admin/reportes";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const CORREO_OK = /^[^\s@]{3,}@[^\s@]+\.[^\s@]+$/;

export async function guardarReporte(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const lista = String(formData.get("destinatarios") ?? "")
    .split(/[\s,;]+/)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  const invalidos = lista.filter((c) => !CORREO_OK.test(c));
  if (invalidos.length) aviso("error", `Estos correos no son válidos: ${invalidos.join(", ")}`);
  if (lista.length > 15) aviso("error", "Máximo 15 destinatarios.");
  const { error } = await supabase.from("reportes_config").upsert({ condominio_id: condominioId, activo: formData.get("activo") === "on", destinatarios: [...new Set(lista)], actualizado_en: new Date().toISOString() });
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo guardar.");
  aviso("ok", "Configuración guardada.");
}

/** Envía el resumen del mes anterior solo al correo de quien lo pide, para ver cómo queda. */
export async function enviarVistaPrevia() {
  const { supabase, user, condominioId, condominio } = await contextoAdmin();
  if (!correoConfigurado()) aviso("error", "El envío de correo no está configurado en el servidor.");
  if (!user.email) aviso("error", "Tu cuenta no tiene correo.");
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const d = new Date(`${hoy.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  const { data, error } = await supabase.rpc("resumen_mensual", { p_condominio: condominioId, p_mes: `${d.toISOString().slice(0, 7)}-01` });
  if (error || !data) aviso("error", "No se pudo preparar el resumen.");
  const { asunto, html } = plantillaReporteMensual(condominio.nombre, data as ResumenMensual, condominio.logo_url);
  const r = await enviarCorreo([user.email!], `[Vista previa] ${asunto}`, html);
  if (!r.ok) aviso("error", r.detalle ?? "No se pudo enviar.");
  aviso("ok", `Vista previa enviada a ${user.email}.`);
}
