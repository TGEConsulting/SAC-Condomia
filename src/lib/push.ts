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

/** Entrega por push las notificaciones recientes que aún no se han enviado. Devuelve cuántas se entregaron. */
export async function despacharPush(): Promise<number> {
  if (!pushConfigurado()) return 0;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:tge.consulting@outlook.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const db = adminClient();
  const desde = new Date(Date.now() - 3 * 86400000).toISOString();
  const { data: candidatas } = await db.from("notificaciones").select("id").is("push_enviado_en", null).gte("creado_en", desde).limit(300);
  if (!candidatas?.length) return 0;
  // Se reclaman antes de enviar: si dos entregas coinciden, cada aviso sale una sola vez.
  const { data: pendientes } = await db
    .from("notificaciones")
    .update({ push_enviado_en: new Date().toISOString() })
    .in("id", candidatas.map((c) => c.id))
    .is("push_enviado_en", null)
    .select("id, user_id, titulo, cuerpo, url");
  let entregadas = 0;
  for (const n of pendientes ?? []) {
    const { data: subs } = await db.from("suscripciones_push").select("id, endpoint, p256dh, auth").eq("user_id", n.user_id);
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ titulo: n.titulo, cuerpo: n.cuerpo, url: n.url ?? "/residente" }),
        );
        entregadas++;
      } catch (e) {
        const codigo = (e as { statusCode?: number }).statusCode;
        if (codigo === 404 || codigo === 410) await db.from("suscripciones_push").delete().eq("id", s.id); // el teléfono ya no está suscrito
      }
    }
  }
  return entregadas;
}
