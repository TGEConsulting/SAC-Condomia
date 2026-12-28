import "server-only";
import { createHash } from "node:crypto";
import webpush from "web-push";
import { esIphone, iphoneConfigurado, mandarAIphone } from "@/lib/apns";
import { appConfigurada, borrarRegistro, mandarACelular, type DatosDeAviso, type Entrega } from "@/lib/firebase";
import { adminClient } from "@/lib/supabase/admin";
import { vozActiva } from "@/lib/voz";

/**
 * Notificaciones push al teléfono: al navegador (Web Push) y a la app de Condomia para celular (lib/firebase.ts en Android
 * y lib/apns.ts en iPhone).
 * Las del navegador se activan solo si existen las llaves VAPID: NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
 * (y opcionalmente VAPID_SUBJECT).
 * Las notificaciones dentro de la aplicación funcionan siempre, con o sin push.
 */
export const pushConfigurado = () =>
  !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

function configurar() {
  if (!pushConfigurado()) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:tge.consulting@outlook.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  return true;
}

/** Entrega por push las notificaciones recientes que aún no se han enviado. Devuelve cuántas se entregaron. */
export async function despacharPush(): Promise<number> {
  const navegador = configurar();
  const app = (appConfigurada() || iphoneConfigurado()) && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!navegador && !app) return 0;
  const db = adminClient();
  const desde = new Date(Date.now() - 3 * 86400000).toISOString();
  const { data: candidatas } = await db.from("notificaciones").select("id").is("push_enviado_en", null).gte("creado_en", desde).order("creado_en", { ascending: false }).limit(300);
  if (!candidatas?.length) return 0;
  // Se reclaman antes de enviar: si dos entregas coinciden, cada aviso sale una sola vez.
  const { data: pendientes } = await db
    .from("notificaciones")
    .update({ push_enviado_en: new Date().toISOString() })
    .in("id", candidatas.map((c) => c.id))
    .is("push_enviado_en", null)
    .select("id, user_id, titulo, cuerpo, url");
  const { vivas, esLlamada } = await llamadasVivas(pendientes ?? []);
  // Las llamadas de la caseta salen primero: hay alguien esperando en la entrada.
  const enOrden = [...(pendientes ?? [])].sort((a, b) => Number(esLlamada(b.url)) - Number(esLlamada(a.url)));
  let entregadas = 0;
  const deLlamadas = new Map<string, number>();
  for (const n of enOrden) {
    const llamada = vivas.get(n.url ?? "");
    if (esLlamada(n.url) && !llamada) continue; // la llamada ya terminó: avisar ahora solo confundiría
    const contar = (clave: string) => llamada && deLlamadas.set(clave, (deLlamadas.get(clave) ?? 0) + 1);
    // Primero la app: donde está instalada, el aviso del navegador de ese mismo celular ya no sale y no suenan los dos.
    const conApp = new Set<string>();
    if (app) {
      const { data: celulares } = await db.from("celulares_app").select("id, registro, p256dh, auth, aparato").eq("user_id", n.user_id);
      const datos = { titulo: n.titulo, cuerpo: n.cuerpo ?? "", url: n.url ?? "/residente", ...(llamada && !llamada.deCasa ? datosDeLlamada(llamada) : {}) };
      const resultados = await Promise.all((celulares ?? []).map(async (c) => ({ c, r: await aCelular(c, datos, llamada?.segundos ?? 86400) })));
      for (const { c, r } of resultados) {
        contar(`app ${r}`);
        if (r !== "aceptado") continue; // si la app no lo recibe, que le llegue al navegador
        entregadas++;
        if (c.aparato) conApp.add(c.aparato);
      }
    }
    if (!navegador) continue;
    const { data: subs } = await db.from("suscripciones_push").select("id, endpoint, p256dh, auth, aparato").eq("user_id", n.user_id);
    for (const s of subs ?? []) {
      if (s.aparato && conApp.has(s.aparato)) continue;
      const codigo = await enviar(
        s,
        { titulo: n.titulo, cuerpo: n.cuerpo, url: n.url ?? "/residente", ...(!llamada ? {} : llamada.deCasa ? { casa: llamada.id, segundos: llamada.segundos } : { llamada: llamada.id, intento: llamada.intento, segundos: llamada.segundos }) },
        // Prioridad alta y caducidad: si el celular no tiene señal, el aviso no llega cuando la visita ya se fue.
        llamada ? { TTL: llamada.segundos, urgency: "high", topic: llamada.id.replace(/-/g, "") } : {},
      );
      if (aceptado(codigo)) entregadas++;
      contar(`${servicio(s.endpoint)} ${codigo || "sin respuesta"}`);
    }
  }
  // Para saber por qué no sonó un celular: cuántos equipos aceptaron la llamada. Sin nombres, casas ni direcciones de equipos.
  if (vivas.size) console.info("interfon: avisos de llamada", JSON.stringify(Object.fromEntries(deLlamadas)));
  return entregadas;
}

/** Los datos de la llamada como los espera la app (movil/android, Llamada.java; movil/ios, Llamada.swift): todos los valores son texto. */
const datosDeLlamada = (l: { id: string; intento: number; segundos: number; voz: boolean }) => ({ llamada: l.id, intento: String(l.intento), segundos: String(l.segundos), voz: l.voz ? "1" : "0" });

type Celular = { id: string; registro: string; p256dh: string; auth: string };

async function aCelular(c: Celular, datos: DatosDeAviso, segundos: number, soloRevisar = false): Promise<Entrega> {
  // Apple no tiene cómo revisar sin mandar: si ese iPhone ya no recibe, se sabe con el siguiente aviso.
  const r = !esIphone(c.registro) ? await mandarACelular(c, datos, segundos, soloRevisar) : soloRevisar ? (iphoneConfigurado() ? "aceptado" : "error") : await mandarAIphone(c, datos, segundos);
  if (r === "sin_registro") await adminClient().from("celulares_app").delete().eq("id", c.id);
  return r;
}

/**
 * Borra en Firebase los identificadores de quien cerró su sesión o eliminó su cuenta, por si la app no pudo hacerlo
 * (celulares_app_olvidar.sql). Los que fallen se quedan en la lista para el día siguiente.
 */
export async function olvidarCelulares(): Promise<{ borrados: number; pendientes: number }> {
  const cuentas = { borrados: 0, pendientes: 0 };
  if (!appConfigurada() && !iphoneConfigurado()) return cuentas;
  const db = adminClient();
  const { data, error } = await db.from("celulares_app_por_olvidar").select("registro").order("pedido_en").limit(200);
  if (error) throw new Error(error.message);
  for (let i = 0; i < (data ?? []).length; i += 10) {
    await Promise.all(
      data!.slice(i, i + 10).map(async ({ registro }) => {
        // Apple no guarda nada que borrar: la app deja de usar sus direcciones al cerrar la sesión.
        const listo = (esIphone(registro) || (await borrarRegistro(registro))) && !(await db.from("celulares_app_por_olvidar").delete().eq("registro", registro)).error;
        cuentas[listo ? "borrados" : "pendientes"]++;
      }),
    );
  }
  return cuentas;
}

/**
 * Huella del celular para una cuenta: el navegador y la app del mismo aparato dan la misma, y así no suenan los dos. Se revuelve
 * con la cuenta para no guardar el modelo ni poder relacionar a dos personas.
 */
export const huellaDeAparato = (usuario: string, modelo: unknown) =>
  typeof modelo === "string" && modelo.trim() ? createHash("sha256").update(`${usuario}|${modelo.trim()}`).digest("base64url") : null;

type Suscripcion = { id: string; endpoint: string; p256dh: string; auth: string };

const aceptado = (codigo: number) => codigo >= 200 && codigo < 300;
const servicio = (endpoint: string) => {
  try {
    return new URL(endpoint).host;
  } catch {
    return "desconocido";
  }
};

/** Manda un aviso a un equipo y devuelve lo que contestó el servicio del teléfono (0 si no contestó). */
async function enviar(s: Suscripcion, contenido: object, opciones: webpush.RequestOptions): Promise<number> {
  try {
    // El límite de tiempo evita que un celular que no contesta detenga los avisos de los demás.
    const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(contenido), { timeout: 5000, ...opciones });
    return r.statusCode;
  } catch (e) {
    const codigo = (e as { statusCode?: number }).statusCode ?? 0;
    if (codigo === 404 || codigo === 410) await adminClient().from("suscripciones_push").delete().eq("id", s.id); // el teléfono ya no está suscrito
    else console.error("push: aviso rechazado", JSON.stringify({ servicio: servicio(s.endpoint), codigo }));
    return codigo;
  }
}

export type ResultadoPrueba = "enviado" | "caducado" | "error";

/** Aviso de prueba a un solo equipo, con el mismo sonido y prioridad que una llamada de la caseta. */
export async function enviarPrueba(s: Suscripcion, segundos = 0): Promise<ResultadoPrueba> {
  if (!configurar()) return "error";
  const codigo = await enviar(s, { titulo: "Prueba de la caseta", cuerpo: "Así te avisará Condomia cuando llamen de la caseta.", url: "/residente/notificaciones", prueba: true, segundos }, { TTL: 60, urgency: "high" });
  if (aceptado(codigo)) return "enviado";
  // 400, 401 y 403: el registro se hizo con otra llave o ya no es válido. Se arregla activando los avisos de nuevo.
  return codigo >= 400 && codigo < 429 ? "caducado" : "error";
}

/** ¿El celular sigue registrado? Lo revisa sin mandarle nada. */
export async function revisarCelular(c: Celular): Promise<ResultadoPrueba> {
  const r = await aCelular(c, { prueba: "1" }, 60, true);
  return r === "aceptado" ? "enviado" : r === "sin_registro" ? "caducado" : "error";
}

/** Hace sonar la app como si llamaran de la caseta, solo en ese celular. No crea ninguna llamada. */
export const probarCelular = (c: Celular, segundos: number) => aCelular(c, { prueba: "1", segundos: String(segundos) }, segundos);

const RUTA_LLAMADA = /^\/residente\/interfon\/([0-9a-f-]{36})$/;
/** Una casa que llama a la caseta (interfon_casa_llama.sql). En la app para celular va como un aviso normal. */
const RUTA_CASA_LLAMA = /^\/vigilante\/interfon\/llamada\/[0-9a-f-]{36}\?casa=([0-9a-f-]{36})$/;

/** De los avisos pendientes, las llamadas (de la caseta a una casa, o de una casa a la caseta) que siguen esperando respuesta y cuántos segundos les quedan. */
async function llamadasVivas(avisos: { url: string | null }[]) {
  const esLlamada = (url: string | null) => RUTA_LLAMADA.test(url ?? "") || RUTA_CASA_LLAMA.test(url ?? "");
  const vivas = new Map<string, { id: string; intento: number; segundos: number; voz: boolean; deCasa?: boolean }>();
  const ids = [...new Set(avisos.flatMap((a) => RUTA_LLAMADA.exec(a.url ?? "")?.[1] ?? []))];
  if (ids.length) {
    const { data } = await adminClient().from("interfon_llamadas").select("id, intentos, expira_en, condominios(modulos)").in("id", ids).eq("estado", "llamando");
    for (const l of data ?? []) {
      const segundos = Math.ceil((Date.parse(l.expira_en) - Date.now()) / 1000);
      if (segundos > 0) vivas.set(`/residente/interfon/${l.id}`, { id: l.id, intento: l.intentos, segundos, voz: vozActiva((l.condominios as unknown as { modulos: Record<string, boolean> } | null)?.modulos) });
    }
  }
  const deCasa = new Map(avisos.flatMap((a) => (RUTA_CASA_LLAMA.test(a.url ?? "") ? [[RUTA_CASA_LLAMA.exec(a.url!)![1], a.url!] as const] : [])));
  if (deCasa.size) {
    const { data } = await adminClient().from("interfon_devoluciones").select("id, expira_en").in("id", [...deCasa.keys()]).eq("estado", "llamando");
    for (const d of data ?? []) {
      const segundos = Math.ceil((Date.parse(d.expira_en) - Date.now()) / 1000);
      if (segundos > 0) vivas.set(deCasa.get(d.id)!, { id: d.id, intento: 1, segundos, voz: true, deCasa: true });
    }
  }
  return { vivas, esLlamada };
}
