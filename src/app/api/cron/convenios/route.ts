import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { enviarAvisosConvenio } from "@/lib/convenios-correo";
import { despacharPush } from "@/lib/push";

/**
 * Correos de los convenios de pago. Vercel Cron la invoca a diario (ver vercel.json) con `Authorization: Bearer $CRON_SECRET`,
 * después de la tarea «convenios-diario» de la base, que es la que revisa los pagos y escribe los avisos.
 */
export const maxDuration = 120;

function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "Envíos no configurados (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });
  const correos = await enviarAvisosConvenio(adminClient());
  const push = await despacharPush().catch(() => 0);
  return Response.json({ ...correos, push });
}
