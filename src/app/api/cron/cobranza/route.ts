import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { enviarPendientes } from "@/lib/recordatorios";
import { despacharPush } from "@/lib/push";
import { avisarAdministradores } from "@/lib/aviso-admin";

/**
 * Envío diario de recordatorios por correo. Las cuotas, los recargos y los recordatorios los
 * genera la base de datos (pg_cron, 6:00 hora de México); esta ruta, que Vercel Cron invoca
 * una hora después, solo manda los correos pendientes de los condominios con la opción activa.
 */
function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "No configurado (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const { data: reglas, error } = await db
    .from("cobranza_reglas")
    .select("condominio_id, condominios!inner(nombre, estatus)")
    .eq("auto_recordatorios", true)
    .eq("activa", true);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let condominios = 0;
  for (const r of reglas ?? []) {
    const c = r.condominios as unknown as { nombre: string; estatus: string };
    if (c.estatus !== "activo") continue;
    const env = await enviarPendientes(db, r.condominio_id, c.nombre);
    if (env.correos + env.whatsapp + env.fallidos > 0) {
      await avisarAdministradores(db, r.condominio_id, c.nombre, "Recordatorios de cobranza enviados", [
        `Correos enviados: ${env.correos}`,
        ...(env.whatsapp ? [`WhatsApp enviados: ${env.whatsapp}`] : []),
        ...(env.fallidos ? [`Fallidos: ${env.fallidos}`] : []),
      ], "/admin/cobranza/automatizada");
    }
    condominios++;
  }
  const push = await despacharPush();
  return Response.json({ condominios, push });
}
