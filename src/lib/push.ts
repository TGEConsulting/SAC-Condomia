import "server-only";
import webpush from "web-push";
import { adminClient } from "@/lib/supabase/admin";

/**
 * Notificaciones push al teléfono (Web Push). Se activan solo si existen las llaves VAPID:
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (y opcionalmente VAPID_SUBJECT).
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
  if (!configurar()) return 0;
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
    const { data: subs } = await db.from("suscripciones_push").select("id, endpoint, p256dh, auth").eq("user_id", n.user_id);
    for (const s of subs ?? []) {
      const codigo = await enviar(
        s,
        { titulo: n.titulo, cuerpo: n.cuerpo, url: n.url ?? "/residente", ...(llamada ? { llamada: llamada.id, intento: llamada.intento, segundos: llamada.segundos } : {}) },
        // Prioridad alta y caducidad: si el celular no tiene señal, el aviso no llega cuando la visita ya se fue.
        llamada ? { TTL: llamada.segundos, urgency: "high", topic: llamada.id.replace(/-/g, "") } : {},
      );
      if (aceptado(codigo)) entregadas++;
      if (llamada) {
        const clave = `${servicio(s.endpoint)} ${codigo || "sin respuesta"}`;
        deLlamadas.set(clave, (deLlamadas.get(clave) ?? 0) + 1);
      }
    }
  }
  // Para saber por qué no sonó un celular: cuántos equipos aceptaron la llamada. Sin nombres, casas ni direcciones de equipos.
  if (vivas.size) console.info("interfon: avisos de llamada", JSON.stringify(Object.fromEntries(deLlamadas)));
  return entregadas;
}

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

const RUTA_LLAMADA = /^\/residente\/interfon\/([0-9a-f-]{36})$/;

/** De los avisos pendientes, las llamadas de la caseta que siguen esperando respuesta y cuántos segundos les quedan. */
async function llamadasVivas(avisos: { url: string | null }[]) {
  const esLlamada = (url: string | null) => RUTA_LLAMADA.test(url ?? "");
  const vivas = new Map<string, { id: string; intento: number; segundos: number }>();
  const ids = [...new Set(avisos.flatMap((a) => RUTA_LLAMADA.exec(a.url ?? "")?.[1] ?? []))];
  if (ids.length) {
    const { data } = await adminClient().from("interfon_llamadas").select("id, intentos, expira_en").in("id", ids).eq("estado", "llamando");
    for (const l of data ?? []) {
      const segundos = Math.ceil((Date.parse(l.expira_en) - Date.now()) / 1000);
      if (segundos > 0) vivas.set(`/residente/interfon/${l.id}`, { id: l.id, intento: l.intentos, segundos });
    }
  }
  return { vivas, esLlamada };
}
