import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/supabase/admin";
import { correoConfigurado, enviarCorreo, enviarCorreosEnLote, plantillaComunicado, plantillaEstadoBancario, plantillaFirmaAviso } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";
import { plantillaEstadoCuenta } from "@/lib/estado-cuenta-correo";
import { prepararEstados } from "@/lib/estados";
import { hoyISO } from "@/lib/fechas";
import { MESES } from "@/lib/finanzas";
import { urlImagenComunicado } from "@/lib/fotos";
import { despacharPush } from "@/lib/push";
import { avisarAdministradores } from "@/lib/aviso-admin";

/**
 * Envíos automáticos mensuales a los vecinos (9:00 hora de México). Son los únicos envíos automáticos de la
 * aplicación hacia los vecinos; cada uno se activa por condominio con su casilla en cobranza_reglas:
 *  1. Día 1  · envio_comunicado:    el comunicado elegido (comunicado_mensual_id), a todos.
 *  2. Día 10 · envio_estado_cuenta: estado de cuenta de la unidad, solo a quien debe 2 o más cuotas
 *                                   ordinarias o extraordinarias vencidas.
 *  3. Día 10 · envio_estado_banco:  estado de cuenta del banco (PDF) a quienes firmaron el aviso de privacidad
 *                                   vigente y están al corriente.
 *  4. Día 15 · envio_firma_aviso:   recordatorio a los propietarios de unidades que aún no firman el aviso.
 * Al terminar cada uno, avisa a los administradores con un resumen. Ninguno se repite en el mismo mes.
 * Con `?tarea=comunicado|estado_cuenta|estado_banco|firma` se corre una tarea fuera de su día (si no se ha enviado este mes).
 */
export const maxDuration = 300;

type Tarea = "comunicado" | "estado_cuenta" | "estado_banco" | "firma";
const TAREAS_POR_DIA: Record<number, Tarea[]> = { 1: ["comunicado"], 10: ["estado_cuenta", "estado_banco"], 15: ["firma"] };
const CASILLA: Record<Tarea, string> = { comunicado: "envio_comunicado", estado_cuenta: "envio_estado_cuenta", estado_banco: "envio_estado_banco", firma: "envio_firma_aviso" };
/** Cuotas ordinarias o extraordinarias vencidas a partir de las cuales se manda el estado de cuenta: 2 o más. */
const MIN_CUOTAS_VENCIDAS = 2;
const CORREO_OK = /^[^\s@]{3,}@[^\s@]+\.[^\s@]+$/;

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

type Condo = { id: string; nombre: string };

/** Reclama el envío del mes: devuelve false si ya se hizo (la tarea se invocó dos veces). */
async function reclamar(db: SupabaseClient, condominioId: string, columna: string, inicioMes: string) {
  const { data } = await db.from("cobranza_reglas").update({ [columna]: inicioMes }).eq("condominio_id", condominioId).or(`${columna}.is.null,${columna}.lt.${inicioMes}`).select("condominio_id");
  return !!data?.length;
}

/** 1. Comunicado mensual, a todos: cuentas activas del condominio y correos del directorio. */
async function enviarComunicado(db: SupabaseClient, condo: Condo, comunicadoId: string | null, inicioMes: string) {
  const { data: c } = comunicadoId ? await db.from("comunicados").select("titulo, cuerpo, imagen_ruta").eq("id", comunicadoId).eq("condominio_id", condo.id).maybeSingle() : { data: null };
  if (!c) {
    await avisarAdministradores(db, condo.id, condo.nombre, "Comunicado mensual no enviado", ["No hay un comunicado elegido para el envío del día 1. Elígelo en Cobranza → Recordatorios y recargos."], "/admin/cobranza/automatizada");
    return { correos: 0, fallidos: 0 };
  }
  if (!(await reclamar(db, condo.id, "comunicado_enviado_mes", inicioMes))) return { correos: 0, fallidos: 0 };

  const [{ data: insc }, { data: contactos }] = await Promise.all([
    db.from("inscripciones").select("user_id").eq("condominio_id", condo.id).eq("estado", "activo"),
    db.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condo.id).not("correo", "is", null),
  ]);
  const ids = [...new Set((insc ?? []).map((i) => i.user_id as string))];
  const { data: perfiles } = ids.length ? await db.from("perfiles").select("nombre, correo").in("id", ids) : { data: [] };

  // La notificación en la aplicación llega a quien tiene cuenta
  if (ids.length) {
    await db.from("notificaciones").insert(ids.map((user_id) => ({ user_id, condominio_id: condo.id, titulo: c.titulo, cuerpo: c.cuerpo ? String(c.cuerpo).slice(0, 140) : "Entra a la aplicación para leer el comunicado.", url: "/residente/comunidad" })));
  }
  if (!correoConfigurado()) return { correos: 0, fallidos: 0, titulo: c.titulo as string, notificaciones: ids.length };

  const destinos = new Map<string, string>();
  for (const p of [...(perfiles ?? []), ...(contactos ?? [])]) {
    const correo = String(p.correo ?? "").trim().toLowerCase();
    if (CORREO_OK.test(correo) && !destinos.has(correo)) destinos.set(correo, String(p.nombre ?? ""));
  }
  const imagenUrl = urlImagenComunicado(c.imagen_ruta as string | null);
  const { enviados, fallidos } = await enviarCorreosEnLote(
    [...destinos].map(([para, nombre]) => {
      const m = plantillaComunicado({ condominio: condo.nombre, nombre, titulo: c.titulo as string, cuerpo: c.cuerpo as string | null, imagenUrl });
      return { para, asunto: m.asunto, html: m.html };
    }),
    await responderA(condo.id),
  );
  return { correos: enviados, fallidos, titulo: c.titulo as string, notificaciones: ids.length };
}

/** 2. Estado de cuenta de la unidad a quien debe 2 o más cuotas ordinarias o extraordinarias. */
async function enviarEstadosDeCuenta(db: SupabaseClient, condo: Condo, hoy: string, inicioMes: string) {
  const c = { unidades: 0, correos: 0, notificaciones: 0, fallidos: 0 };
  if (!(await reclamar(db, condo.id, "estado_cuenta_enviado_mes", inicioMes))) return c;
  const etiquetaMes = `${MESES[Number(hoy.slice(5, 7)) - 1]} ${hoy.slice(0, 4)}`;
  const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const { data: cuenta } = await db.from("cuentas").select("banco, titular, clabe").eq("condominio_id", condo.id).eq("activa", true).eq("recibe_pagos", true).not("clabe", "is", null).order("creado_en").limit(1).maybeSingle();
  const pago = cuenta?.clabe ? { banco: cuenta.banco as string | null, titular: cuenta.titular as string | null, clabe: cuenta.clabe as string } : null;
  const { unidades } = await prepararEstados(db, condo.id, "1900-01-01", hoy);
  const deudoras = unidades.filter((u) => u.filas.filter((f) => f.vencida && (f.tipo === "ordinaria" || f.tipo === "extraordinaria")).length >= MIN_CUOTAS_VENCIDAS);

  for (const u of deudoras) {
    c.unidades++;
    const vencido = u.filas.filter((f) => f.vencida).reduce((s, f) => s + f.saldo, 0);
    const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condo.id).eq("unidad", u.unidad).eq("rol", "residente").eq("estado", "activo");
    const usuarios = [...new Set((insc ?? []).map((i) => i.user_id as string))];
    if (usuarios.length) {
      const cuerpo = `Tu unidad ${u.unidad} tiene pagos vencidos por ${mxn.format(vencido)} (total por pagar ${mxn.format(u.total)}). Revisa tu estado de cuenta y regulariza tu pago.`;
      const { error } = await db.from("notificaciones").insert(usuarios.map((id) => ({ user_id: id, condominio_id: condo.id, titulo: "Estado de cuenta: tienes pagos vencidos", cuerpo, url: "/residente/perfil" })));
      if (!error) c.notificaciones += usuarios.length;
    }
    if (!correoConfigurado()) continue;
    for (const d of u.destinatarios) {
      const { asunto, html } = plantillaEstadoCuenta({ condominio: condo.nombre, unidad: u.unidad, nombre: d.nombre, periodo: etiquetaMes, filas: u.filas, pago });
      const res = await enviarCorreo([d.correo], asunto, html, undefined, await responderA(condo.id));
      if (res.ok) c.correos++;
      else c.fallidos++;
      await pausa(600); // el servicio de correo limita los envíos por segundo
    }
  }
  return c;
}

/** 3. Estado de cuenta del banco a firmantes del aviso que están al corriente. No repite a quien ya lo recibió. */
async function enviarEstadoDelBanco(db: SupabaseClient, condo: Condo, hoy: string) {
  const c = { correos: 0, fallidos: 0, lineas: [] as string[] };
  if (!correoConfigurado()) return c;
  // El del mes anterior; si aún no está subido, el más reciente que no se haya enviado todavía
  const mesAnterior = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const { data: estado } = await db.from("estados_bancarios").select("id, periodo, ruta").eq("condominio_id", condo.id).lte("periodo", `${mesAnterior}-01`).order("periodo", { ascending: false }).limit(1).maybeSingle();
  if (!estado || estado.periodo.slice(0, 7) !== mesAnterior) {
    c.lineas.push(`No hay estado de cuenta del banco de ${etiquetaPeriodo(mesAnterior)} subido: no se envió. Súbelo en Estados de cuenta del banco.`);
  }
  if (!estado) return c;
  const { data: pdf } = await db.storage.from("estados_bancarios").download(estado.ruta);
  const { data: dest } = await db.rpc("destinatarios_estado_bancario_auto", { p_estado: estado.id });
  if (!pdf || !dest) return c;
  const base64 = Buffer.from(await pdf.arrayBuffer()).toString("base64");
  type D = { user_id: string; unidad: string; correo: string; nombre: string };
  const grupos = new Map<string, D[]>();
  for (const d of dest as D[]) grupos.set(d.correo.toLowerCase(), [...(grupos.get(d.correo.toLowerCase()) ?? []), d]);
  const periodo = etiquetaPeriodo(estado.periodo.slice(0, 7));
  for (const [correo, filas] of grupos) {
    const { asunto, html } = plantillaEstadoBancario({ condominio: condo.nombre, nombre: filas[0].nombre, periodo, unidades: filas.map((f) => f.unidad) });
    const res = await enviarCorreo([correo], asunto, html, [{ filename: `Estado de cuenta ${estado.periodo.slice(0, 7)}.pdf`, content: base64 }], await responderA(condo.id));
    if (res.ok) {
      c.correos++;
      await db.from("envios_estado_bancario").insert(filas.map((f) => ({ estado_id: estado.id, user_id: f.user_id, unidad: f.unidad, correo })));
    } else c.fallidos++;
    await pausa(600);
  }
  c.lineas.push(`Periodo enviado: ${periodo}`);
  return c;
}

/** 4. Recordatorio a los propietarios de las unidades que aún no firman el aviso de privacidad vigente. */
async function recordarFirma(db: SupabaseClient, condo: Condo, inicioMes: string) {
  const c = { correos: 0, fallidos: 0, unidades: 0, sinAviso: false };
  if (!correoConfigurado()) return c;
  const { data: aviso } = await db.from("avisos_condominio").select("id").eq("condominio_id", condo.id).eq("vigente", true).limit(1).maybeSingle();
  if (!aviso) return { ...c, sinAviso: true };
  if (!(await reclamar(db, condo.id, "firma_enviado_mes", inicioMes))) return c;
  const [{ data: unidades }, { data: firmas }, { data: contactos }] = await Promise.all([
    db.from("unidades").select("numero").eq("condominio_id", condo.id).eq("activa", true),
    db.from("firmas_aviso").select("unidad").eq("condominio_id", condo.id).eq("aviso_id", aviso.id),
    db.from("contactos_unidad").select("id, unidad, nombre, correo").eq("condominio_id", condo.id).eq("tipo", "propietario").not("correo", "is", null),
  ]);
  const firmadas = new Set((firmas ?? []).map((f) => String(f.unidad)));
  const sinFirma = new Set((unidades ?? []).map((u) => String(u.numero)).filter((n) => !firmadas.has(n)));
  c.unidades = sinFirma.size;
  const grupos = new Map<string, { nombre: string; unidades: string[]; ids: string[] }>();
  for (const k of contactos ?? []) {
    const correo = String(k.correo ?? "").trim().toLowerCase();
    if (!CORREO_OK.test(correo) || !sinFirma.has(String(k.unidad))) continue;
    const g = grupos.get(correo) ?? { nombre: (k.nombre as string | null) ?? "vecino", unidades: [] as string[], ids: [] as string[] };
    g.unidades.push(String(k.unidad));
    g.ids.push(k.id as string);
    grupos.set(correo, g);
  }
  for (const [correo, g] of grupos) {
    const { asunto, html } = plantillaFirmaAviso({ condominio: condo.nombre, nombre: g.nombre, unidades: g.unidades });
    const res = await enviarCorreo([correo], asunto, html, undefined, await responderA(condo.id));
    if (res.ok) {
      c.correos++;
      await db.from("contactos_unidad").update({ recordatorio_aviso_en: new Date().toISOString() }).in("id", g.ids);
    } else c.fallidos++;
    await pausa(600);
  }
  return c;
}

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return Response.json({ error: "No configurado (faltan CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY)" }, { status: 503 });
  }
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  const hoy = hoyISO();
  const inicioMes = `${hoy.slice(0, 7)}-01`;
  const pedida = new URL(request.url).searchParams.get("tarea");
  const tareas: Tarea[] = pedida ? (pedida in CASILLA ? [pedida as Tarea] : []) : (TAREAS_POR_DIA[Number(hoy.slice(8, 10))] ?? []);
  if (!tareas.length) return Response.json({ tareas: [], nota: "Hoy no toca ningún envío mensual." });

  const db = adminClient();
  const { data: reglas, error } = await db
    .from("cobranza_reglas")
    .select("condominio_id, envio_comunicado, comunicado_mensual_id, envio_estado_cuenta, envio_estado_banco, envio_firma_aviso, condominios!inner(nombre, estatus)")
    .eq("activa", true);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const total = { condominios: 0, correos: 0, fallidos: 0 };
  for (const r of reglas ?? []) {
    const datos = r.condominios as unknown as { nombre: string; estatus: string };
    if (datos.estatus !== "activo") continue;
    const condo: Condo = { id: r.condominio_id as string, nombre: datos.nombre };
    const activa = (t: Tarea) => tareas.includes(t) && (r as unknown as Record<string, unknown>)[CASILLA[t]] === true;
    if (!tareas.some(activa)) continue;
    total.condominios++;
    const sumar = (x: { correos: number; fallidos: number }) => {
      total.correos += x.correos;
      total.fallidos += x.fallidos;
    };
    const fallas = (n: number) => (n ? [`Correos fallidos: ${n}`] : []);

    if (activa("comunicado")) {
      const x = await enviarComunicado(db, condo, r.comunicado_mensual_id as string | null, inicioMes);
      sumar(x);
      if ("titulo" in x) {
        await avisarAdministradores(db, condo.id, condo.nombre, "Comunicado mensual enviado", [`Comunicado: ${x.titulo}`, `Correos enviados: ${x.correos}`, `Notificaciones en la aplicación: ${x.notificaciones}`, ...fallas(x.fallidos)], "/admin/comunicados");
      }
    }
    if (activa("estado_cuenta")) {
      const x = await enviarEstadosDeCuenta(db, condo, hoy, inicioMes);
      sumar(x);
      if (x.unidades || x.fallidos) {
        await avisarAdministradores(db, condo.id, condo.nombre, "Estados de cuenta enviados a unidades con adeudo", [`Unidades con 2 o más cuotas vencidas: ${x.unidades}`, `Correos enviados: ${x.correos}`, `Notificaciones en la aplicación: ${x.notificaciones}`, ...fallas(x.fallidos)], "/admin/cobranza");
      }
    }
    if (activa("estado_banco")) {
      const x = await enviarEstadoDelBanco(db, condo, hoy);
      sumar(x);
      if (x.correos || x.fallidos || x.lineas.length) {
        await avisarAdministradores(db, condo.id, condo.nombre, "Estado de cuenta del banco: envío mensual", [`Correos enviados: ${x.correos}`, ...fallas(x.fallidos), ...x.lineas], "/admin/estados-bancarios");
      }
    }
    if (activa("firma")) {
      const x = await recordarFirma(db, condo, inicioMes);
      sumar(x);
      if (x.sinAviso) {
        await avisarAdministradores(db, condo.id, condo.nombre, "Recordatorio de firma no enviado", ["El condominio no tiene un aviso de privacidad vigente."], "/admin/estados-bancarios");
      } else if (x.correos || x.fallidos) {
        await avisarAdministradores(db, condo.id, condo.nombre, "Recordatorio de firma del aviso de privacidad enviado", [`Unidades sin firma: ${x.unidades}`, `Correos enviados: ${x.correos}`, ...fallas(x.fallidos)], "/admin/estados-bancarios");
      }
    }
  }

  const push = await despacharPush().catch(() => 0);
  return Response.json({ tareas, ...total, push });
}
