import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { generarRespaldo } from "@/lib/respaldo";

export const maxDuration = 60;

/** Respaldo semanal. Vercel Cron lo invoca los domingos (ver vercel.json) con `Authorization: Bearer $CRON_SECRET`. */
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
  try {
    return Response.json(await generarRespaldo(adminClient()));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Error" }, { status: 500 });
  }
}
