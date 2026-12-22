import "server-only";
import { createSign } from "node:crypto";

/**
 * Avisos a la app de Condomia para celular, por Firebase. Se activan solo si existe FIREBASE_CUENTA_DE_SERVICIO: el archivo
 * .json completo de la cuenta de servicio del proyecto. Va con supabase/migrations/celulares_app.sql.
 */
type Cuenta = { project_id: string; client_email: string; private_key: string; token_uri: string };

function cuenta(): Cuenta | null {
  try {
    const c = JSON.parse(process.env.FIREBASE_CUENTA_DE_SERVICIO || "null") as Partial<Cuenta> | null;
    return c?.project_id && c.client_email && c.private_key && c.token_uri ? (c as Cuenta) : null;
  } catch {
    console.error("firebase: FIREBASE_CUENTA_DE_SERVICIO no es el archivo .json completo");
    return null;
  }
}
export const appConfigurada = () => cuenta() !== null;

let permiso: { de: string; valor: string; vence: number } | null = null;

/** El permiso de Google para mandar avisos dura una hora: se reutiliza mientras el servidor siga encendido. */
async function pedirPermiso(c: Cuenta): Promise<string> {
  const ahora = Math.floor(Date.now() / 1000);
  if (permiso?.de === c.client_email && permiso.vence > ahora + 60) return permiso.valor;
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const texto = `${parte({ alg: "RS256", typ: "JWT" })}.${parte({ iss: c.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: c.token_uri, iat: ahora, exp: ahora + 3600 })}`;
  const firma = createSign("RSA-SHA256").update(texto).sign(c.private_key, "base64url");
  const r = await fetch(c.token_uri, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${texto}.${firma}` }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`permiso ${r.status}`);
  const d = (await r.json()) as { access_token: string; expires_in: number };
  permiso = { de: c.client_email, valor: d.access_token, vence: ahora + d.expires_in };
  return d.access_token;
}

export type Entrega = "aceptado" | "sin_registro" | "error";

/**
 * Manda datos a un celular; la app decide cómo se ven y suenan. Siempre con prioridad alta: sin ella Android los guarda
 * mientras el celular duerme. `segundos` es cuánto espera Google si no hay señal. Con `soloRevisar` no llega nada al celular.
 */
export async function mandarACelular(registro: string, datos: Record<string, string>, segundos: number, soloRevisar = false): Promise<Entrega> {
  const c = cuenta();
  if (!c) return "error";
  try {
    // FIREBASE_URL solo se usa en las pruebas (pruebas/voz).
    const r = await fetch(`${process.env.FIREBASE_URL ?? "https://fcm.googleapis.com"}/v1/projects/${c.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await pedirPermiso(c)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ validate_only: soloRevisar, message: { fid: registro, data: datos, android: { priority: "HIGH", ttl: `${segundos}s` } } }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) return "aceptado";
    if (r.status === 404) return "sin_registro"; // desinstalaron la app o borraron sus datos
    console.error("firebase: aviso rechazado", r.status);
  } catch (e) {
    console.error("firebase: no se pudo mandar", e instanceof Error ? e.message : "");
  }
  return "error";
}
