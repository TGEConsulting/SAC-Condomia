import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cifrar, descifrar } from "@/lib/pagos-config";

/*
 * Conexión con OneDrive mediante Microsoft Graph (OAuth 2.0 con permiso delegado).
 * El superadministrador conecta su cuenta una vez; se guarda solo el refresh token, cifrado.
 * Variables en Vercel: MS_CLIENT_ID y MS_CLIENT_SECRET (registro de la app en Microsoft Entra),
 * opcional MS_TENANT (por omisión «common»: cuentas personales y de trabajo).
 */

const ALCANCES = "offline_access Files.ReadWrite User.Read";
const GRAPH = "https://graph.microsoft.com/v1.0";
const LIMITE_SUBIDA_SIMPLE = 4 * 1024 * 1024;
const TROZO = 320 * 1024 * 10; // múltiplo de 320 KiB, como pide Graph

const tenant = () => process.env.MS_TENANT || "common";
const login = (ruta: string) => `https://login.microsoftonline.com/${tenant()}/oauth2/v2.0/${ruta}`;

export const oneDriveConfigurado = () => !!(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET && process.env.CREDENCIALES_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);

export const urlRetorno = (origen: string) => process.env.MS_REDIRECT_URI || `${origen}/api/onedrive/callback`;

export function urlAutorizacion(estado: string, retorno: string): string {
  const p = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID ?? "",
    response_type: "code",
    redirect_uri: retorno,
    response_mode: "query",
    scope: ALCANCES,
    state: estado,
    prompt: "select_account",
  });
  return `${login("authorize")}?${p}`;
}

type Tokens = { access_token: string; refresh_token?: string };

async function pedirToken(campos: Record<string, string>): Promise<Tokens> {
  const r = await fetch(login("token"), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.MS_CLIENT_ID ?? "", client_secret: process.env.MS_CLIENT_SECRET ?? "", scope: ALCANCES, ...campos }),
  });
  const j = (await r.json().catch(() => ({}))) as Tokens & { error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Microsoft rechazó el acceso${j.error_description ? `: ${j.error_description.split("\r\n")[0]}` : ""}`);
  return j;
}

/** Canjea el código de autorización y guarda la conexión. Devuelve la cuenta conectada. */
export async function conectarCuenta(db: SupabaseClient, codigo: string, retorno: string): Promise<string> {
  const t = await pedirToken({ grant_type: "authorization_code", code: codigo, redirect_uri: retorno });
  if (!t.refresh_token) throw new Error("Microsoft no entregó acceso permanente (offline_access)");
  const yo = await fetch(`${GRAPH}/me?$select=userPrincipalName,mail`, { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json()).catch(() => ({}));
  const cuenta = String(yo?.mail || yo?.userPrincipalName || "Cuenta de Microsoft");
  const { error } = await db.from("onedrive_conexion").upsert({ id: 1, cuenta, refresh_token: cifrar(t.refresh_token), conectado_en: new Date().toISOString(), ultimo_resultado: null }, { onConflict: "id" });
  if (error) throw new Error("No se pudo guardar la conexión");
  return cuenta;
}

/** Token de acceso vigente. Microsoft rota el refresh token: se guarda el nuevo cada vez. */
export async function tokenAcceso(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.from("onedrive_conexion").select("refresh_token").eq("id", 1).maybeSingle();
  const refresco = data?.refresh_token ? descifrar(data.refresh_token) : null;
  if (!refresco) return null;
  const t = await pedirToken({ grant_type: "refresh_token", refresh_token: refresco });
  if (t.refresh_token && t.refresh_token !== refresco) await db.from("onedrive_conexion").update({ refresh_token: cifrar(t.refresh_token) }).eq("id", 1);
  return t.access_token;
}

/** Quita lo que OneDrive no acepta en nombres de archivo y carpeta. */
export function limpiarNombre(s: string): string {
  const limpio = s.replace(/["*:<>?\\/|#%\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");
  return (limpio || "Sin nombre").slice(0, 120);
}

const rutaGraph = (segmentos: string[]) => segmentos.map((s) => encodeURIComponent(s)).join("/");

/** Sube (o reemplaza) un archivo en OneDrive. `segmentos` ya vienen limpios. */
export async function subirArchivo(token: string, segmentos: string[], datos: Buffer, tipo = "application/octet-stream"): Promise<void> {
  const ruta = rutaGraph(segmentos);
  if (datos.length <= LIMITE_SUBIDA_SIMPLE) {
    const r = await fetch(`${GRAPH}/me/drive/root:/${ruta}:/content`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": tipo }, body: new Uint8Array(datos) });
    if (!r.ok) throw new Error(`OneDrive rechazó ${segmentos.at(-1)} (${r.status})`);
    return;
  }
  const s = await fetch(`${GRAPH}/me/drive/root:/${ruta}:/createUploadSession`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }),
  });
  const { uploadUrl } = (await s.json().catch(() => ({}))) as { uploadUrl?: string };
  if (!s.ok || !uploadUrl) throw new Error(`OneDrive no abrió la subida de ${segmentos.at(-1)} (${s.status})`);
  for (let inicio = 0; inicio < datos.length; inicio += TROZO) {
    const fin = Math.min(inicio + TROZO, datos.length);
    const r = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Range": `bytes ${inicio}-${fin - 1}/${datos.length}` }, body: new Uint8Array(datos.subarray(inicio, fin)) });
    if (!r.ok) throw new Error(`OneDrive cortó la subida de ${segmentos.at(-1)} (${r.status})`);
  }
}
