import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { enviarCorreo } from "@/lib/envio";
import { plantillaReporteMensual, type ResumenMensual } from "@/lib/reporte-correo";

/**
 * Resumen mensual por correo. Vercel Cron lo invoca el día 1 de cada mes (ver vercel.json) con
 * `Authorization: Bearer $CRON_SECRET`. Solo envía a los condominios con la opción activa y no repite en el mismo mes.
 */
function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) return Response.json({ error: "No configurado" }, { status: 503 });
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const inicioMes = `${hoy.slice(0, 7)}-01`;
  const d = new Date(`${inicioMes}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  const mesAnterior = `${d.toISOString().slice(0, 7)}-01`;

  const { data: configs, error } = await db.from("reportes_config").select("condominio_id, destinatarios, ultimo_envio, condominios!inner(nombre, estatus)").eq("activo", true);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let enviados = 0;
  for (const c of configs ?? []) {
    const condo = c.condominios as unknown as { nombre: string; estatus: string };
    if (condo.estatus !== "activo" || !c.destinatarios?.length) continue;
    if (c.ultimo_envio && c.ultimo_envio >= inicioMes) continue;
    const { data: resumen } = await db.rpc("resumen_mensual", { p_condominio: c.condominio_id, p_mes: mesAnterior });
    if (!resumen) continue;
    const { asunto, html } = plantillaReporteMensual(condo.nombre, resumen as ResumenMensual);
    let alguno = false;
    for (const correo of c.destinatarios as string[]) {
      const r = await enviarCorreo([correo], asunto, html);
      if (r.ok) alguno = true;
      await new Promise((ok) => setTimeout(ok, 600));
    }
    if (alguno) {
      await db.from("reportes_config").update({ ultimo_envio: hoy }).eq("condominio_id", c.condominio_id);
      enviados++;
    }
  }
  return Response.json({ condominios: enviados });
}
