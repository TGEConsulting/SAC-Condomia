import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { correoConfigurado } from "@/lib/envio";
import { enviarRecordatorios, limiteAntesDe } from "@/lib/recordatorio-pago";
import { hoyISO } from "@/lib/fechas";
import { despacharPush } from "@/lib/push";
import { avisarAdministradores } from "@/lib/aviso-admin";

/**
 * Recordatorio del fondo de reserva programado. Vercel Cron la invoca a diario a las 9:00 hora de México (ver vercel.json)
 * con `Authorization: Bearer $CRON_SECRET`: si el condominio lo programó para hoy, avisa en la aplicación y por correo
 * solo a las casas que deben el fondo en ese momento, sin convenio y sin aviso en los últimos 7 días.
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
  const inicio = Date.now();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET || !correoConfigurado()) {
    return Response.json({ error: "Envíos no configurados (faltan CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY o el correo)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const { data: programados, error } = await db.from("cobranza_reglas").select("condominio_id").lte("recordatorio_fondo_el", hoyISO());
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!programados.length) return Response.json({ condominios: 0 });
  const { data: condominios } = await db.from("condominios").select("id, nombre").eq("estatus", "activo").in("id", programados.map((p) => p.condominio_id as string));

  const resultado = [];
  for (const condo of condominios ?? []) {
    const id = condo.id as string;
    const { data: casas, error: e } = await db.rpc("fondo_por_recordar", { p_condominio: id });
    if (e) {
      resultado.push({ condominio: id, error: e.message });
      continue;
    }
    // Se reclama antes de enviar (al quitar la fecha): si la tarea corre dos veces, solo una envía.
    const { data: mio } = await db.from("cobranza_reglas").update({ recordatorio_fondo_el: null }).eq("condominio_id", id).lte("recordatorio_fondo_el", hoyISO()).select("condominio_id");
    if (!mio?.length) continue;
    const objetivos = ((casas ?? []) as { unidad: string; saldo: number; suspendida: boolean; desde: string }[]).map((c) => ({
      unidad: c.unidad,
      saldos: { fondo: Number(c.saldo) },
      suspendida: c.suspendida,
      limite: c.suspendida ? null : limiteAntesDe(c.desde),
    }));
    const x = await enviarRecordatorios(db, { id, nombre: condo.nombre as string }, objetivos, ["fondo"], inicio + 240_000);
    const faltan = objetivos.length - x.unidades;
    await avisarAdministradores(
      db,
      id,
      condo.nombre as string,
      "Recordatorio del fondo de reserva enviado",
      [
        `Casas avisadas: ${x.unidades - x.sinMedio.length}`,
        `Correos enviados: ${x.correos}`,
        `Avisos en la aplicación: ${x.notificados}`,
        ...(x.fallidos ? [`Correos fallidos: ${x.fallidos}`] : []),
        ...(x.sinMedio.length ? [`Sin correo ni cuenta, avísales en papel: ${x.sinMedio.join(", ")}`] : []),
        ...(faltan ? [`Faltaron por avisar: ${faltan}. Envíalos con el botón de Unidades bloqueadas`] : []),
      ],
      "/admin/cobranza/bloqueadas",
    );
    resultado.push({ condominio: id, ...x, faltan });
  }
  const push = resultado.length ? await despacharPush().catch(() => 0) : 0;
  return Response.json({ condominios: resultado.length, resultado, push });
}
