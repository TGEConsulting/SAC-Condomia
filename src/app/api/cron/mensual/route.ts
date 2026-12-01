import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { correoConfigurado, enviarCorreo, plantillaEstadoBancario } from "@/lib/envio";
import { plantillaEstadoCuenta } from "@/lib/estado-cuenta-correo";
import { prepararEstados } from "@/lib/estados";
import { hoyISO } from "@/lib/fechas";
import { MESES } from "@/lib/finanzas";
import { despacharPush } from "@/lib/push";
import { avisarAdministradores } from "@/lib/aviso-admin";

/**
 * Envío automático mensual (día 10, 9:00 hora de México). Es el único envío automático de la aplicación hacia los vecinos:
 *  1. Recordatorio a las unidades morosas (con cuotas vencidas): estado de cuenta por correo a los propietarios del
 *     directorio y aviso en la aplicación a los residentes de la unidad.
 *  2. Estado de cuenta del banco (PDF) a quienes firmaron el aviso de privacidad vigente y, si el condominio lo exige,
 *     están al corriente con sus pagos.
 * Al terminar, avisa a los administradores con un resumen. Se puede pausar por condominio con cobranza_reglas.envio_mensual.
 */
export const maxDuration = 300;

const TITULO = "Recordatorio mensual: tienes pagos vencidos";

function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const a = Buffer.from(request.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const etiquetaPeriodo = (ym: string) => {
  const [a, m] = ym.split("-").map(Number);
  return `${MES_LARGO[m - 1]} de ${a}`;
};
const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "No configurado (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const db = adminClient();
  const { data: reglas, error } = await db
    .from("cobranza_reglas")
    .select("condominio_id, condominios!inner(nombre, estatus)")
    .eq("envio_mensual", true)
    .eq("activa", true);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const hoy = hoyISO();
  const etiquetaMes = `${MESES[Number(hoy.slice(5, 7)) - 1]} ${hoy.slice(0, 4)}`;
  const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const hace20dias = new Date(Date.now() - 20 * 86400000).toISOString();
  const total = { condominios: 0, morosos: 0, notificaciones: 0, correosMorosos: 0, correosEstado: 0, fallidos: 0 };

  for (const r of reglas ?? []) {
    const condo = r.condominios as unknown as { nombre: string; estatus: string };
    if (condo.estatus !== "activo") continue;
    const condominioId = r.condominio_id as string;
    total.condominios++;
    const c = { morosos: 0, notificaciones: 0, correosMorosos: 0, correosEstado: 0, fallidos: 0 };
    const lineasExtra: string[] = [];

    // ---------- 1. Recordatorio a morosos ----------
    const { data: cuenta } = await db.from("cuentas").select("banco, titular, clabe").eq("condominio_id", condominioId).eq("activa", true).eq("recibe_pagos", true).not("clabe", "is", null).order("creado_en").limit(1).maybeSingle();
    const pago = cuenta?.clabe ? { banco: cuenta.banco as string | null, titular: cuenta.titular as string | null, clabe: cuenta.clabe as string } : null;
    const { unidades } = await prepararEstados(db, condominioId, "1900-01-01", hoy);
    const morosas = unidades.filter((u) => u.filas.some((f) => f.vencida));
    const { data: yaAvisados } = await db.from("notificaciones").select("user_id").eq("condominio_id", condominioId).eq("titulo", TITULO).gte("creado_en", hace20dias);
    const yaNotificado = new Set((yaAvisados ?? []).map((n) => n.user_id as string));

    for (const u of morosas) {
      const vencido = u.filas.filter((f) => f.vencida).reduce((s, f) => s + f.saldo, 0);
      const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("unidad", u.unidad).eq("rol", "residente").eq("estado", "activo");
      const todos = [...new Set((insc ?? []).map((i) => i.user_id as string))];
      if (todos.length && todos.every((id) => yaNotificado.has(id))) continue; // ya se le recordó este mes (ruta invocada dos veces)
      c.morosos++;
      const usuarios = todos.filter((id) => !yaNotificado.has(id));
      if (usuarios.length) {
        const cuerpo = `Tu unidad ${u.unidad} tiene pagos vencidos por ${mxn.format(vencido)} (total por pagar ${mxn.format(u.total)}). Revisa tu estado de cuenta y regulariza tu pago.`;
        const { error: errIns } = await db.from("notificaciones").insert(usuarios.map((id) => ({ user_id: id, condominio_id: condominioId, titulo: TITULO, cuerpo, url: "/residente/perfil" })));
        if (!errIns) c.notificaciones += usuarios.length;
      }
      if (!correoConfigurado()) continue;
      for (const d of u.destinatarios) {
        const { asunto, html } = plantillaEstadoCuenta({ condominio: condo.nombre, unidad: u.unidad, nombre: d.nombre, periodo: etiquetaMes, filas: u.filas, pago });
        const res = await enviarCorreo([d.correo], `Recordatorio mensual · ${asunto}`, html);
        if (res.ok) c.correosMorosos++;
        else c.fallidos++;
        await pausa(600); // el servicio de correo limita los envíos por segundo
      }
    }

    // ---------- 2. Estado de cuenta del banco ----------
    if (correoConfigurado()) {
      // El del mes anterior; si aún no está subido, el más reciente que no se haya enviado todavía
      const mesAnterior = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
      const { data: estado } = await db.from("estados_bancarios").select("id, periodo, ruta").eq("condominio_id", condominioId).lte("periodo", `${mesAnterior}-01`).order("periodo", { ascending: false }).limit(1).maybeSingle();
      if (!estado || estado.periodo.slice(0, 7) !== mesAnterior) {
        lineasExtra.push(`No hay estado de cuenta del banco de ${etiquetaPeriodo(mesAnterior)} subido: no se envió. Súbelo en Estados de cuenta del banco.`);
      }
      if (estado) {
        const { data: pdf } = await db.storage.from("estados_bancarios").download(estado.ruta);
        const { data: dest } = await db.rpc("destinatarios_estado_bancario_auto", { p_estado: estado.id });
        if (pdf && dest) {
          const base64 = Buffer.from(await pdf.arrayBuffer()).toString("base64");
          type D = { user_id: string; unidad: string; correo: string; nombre: string };
          const grupos = new Map<string, D[]>();
          for (const d of dest as D[]) grupos.set(d.correo.toLowerCase(), [...(grupos.get(d.correo.toLowerCase()) ?? []), d]);
          const periodo = etiquetaPeriodo(estado.periodo.slice(0, 7));
          for (const [correo, filas] of grupos) {
            const { asunto, html } = plantillaEstadoBancario({ condominio: condo.nombre, nombre: filas[0].nombre, periodo, unidades: filas.map((f) => f.unidad) });
            const res = await enviarCorreo([correo], asunto, html, [{ filename: `Estado de cuenta ${estado.periodo.slice(0, 7)}.pdf`, content: base64 }]);
            if (res.ok) {
              c.correosEstado++;
              await db.from("envios_estado_bancario").insert(filas.map((f) => ({ estado_id: estado.id, user_id: f.user_id, unidad: f.unidad, correo })));
            } else c.fallidos++;
            await pausa(600);
          }
          lineasExtra.push(`Estado de cuenta del banco enviado: ${periodo}`);
        }
      }
    }

    total.morosos += c.morosos;
    total.notificaciones += c.notificaciones;
    total.correosMorosos += c.correosMorosos;
    total.correosEstado += c.correosEstado;
    total.fallidos += c.fallidos;

    // ---------- Resumen a la administración ----------
    await avisarAdministradores(db, condominioId, condo.nombre, "Envío automático mensual realizado", [
      `Unidades morosas recordadas: ${c.morosos} (${c.correosMorosos} correos y ${c.notificaciones} notificaciones en la aplicación)`,
      `Estados de cuenta del banco enviados: ${c.correosEstado}`,
      ...(c.fallidos ? [`Correos fallidos: ${c.fallidos}`] : []),
      ...lineasExtra,
    ], "/admin/cobranza");
  }

  const push = await despacharPush();
  return Response.json({ ...total, push });
}
