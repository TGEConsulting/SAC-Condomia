import { timingSafeEqual } from "node:crypto";
import { enviarCartera } from "@/lib/cartera-correo";
import { correoConfigurado } from "@/lib/envio";
import { hoyISO } from "@/lib/fechas";
import { adminClient } from "@/lib/supabase/admin";

/**
 * Recuperación de cartera por correo, con su Excel. Vercel Cron lo invoca el día 2 de cada mes (ver vercel.json): manda el cierre
 * del último día del mes anterior y, en enero, también el reporte anual. Va a los correos de Reportes mensuales, si el envío está activo.
 * Se invoca dos veces el mismo día: la segunda solo cubre lo que no haya salido en la primera.
 */
export const maxDuration = 300;

function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET || !correoConfigurado()) return Response.json({ error: "No configurado" }, { status: 503 });
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const { data, error } = await db.from("reportes_config").select("condominio_id, destinatarios, cartera_mes_enviado, cartera_anio_enviado, condominios!inner(nombre, estatus, logo_ruta)").eq("activo", true);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const reportes = hoyISO().slice(5, 7) === "01" ? (["mensual", "anual"] as const) : (["mensual"] as const);
  const total = { correos: 0, fallidos: 0, errores: [] as string[] };
  for (const c of data ?? []) {
    const condo = c.condominios as unknown as { nombre: string; estatus: string; logo_ruta: string | null };
    if (condo.estatus !== "activo" || !c.destinatarios?.length) continue;
    for (const cual of reportes) {
      try {
        const x = await enviarCartera(db, { condominioId: c.condominio_id, nombre: condo.nombre, logoRuta: condo.logo_ruta, destinatarios: c.destinatarios }, cual, { mes: c.cartera_mes_enviado, anio: c.cartera_anio_enviado });
        total.correos += x.correos;
        total.fallidos += x.fallidos;
      } catch (e) {
        console.error(`Recuperación de cartera ${cual}`, c.condominio_id, e);
        total.errores.push(`${cual}: ${e instanceof Error ? e.message : "error"}`);
      }
    }
  }
  return Response.json(total, { status: total.errores.length ? 500 : 200 });
}
