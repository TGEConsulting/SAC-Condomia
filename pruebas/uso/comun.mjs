// Supabase de mentira y sesiones inventadas, una por rol. No comprueba firmas: solo para pruebas.
import http from "node:http";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
export const CONDOMINIO = "11111111-1111-4111-8111-111111111111";
export const SITIO = "http://127.0.0.1:3100";
const base = { condominio_id: CONDOMINIO, unidad: null, presidente: false, comite: false };
export const PERSONAS = {
  presidente: { ...base, rol: "administrador", presidente: true },
  administrador: { ...base, rol: "administrador" },
  superadministrador: { ...base, rol: "administrador", superadmin: true },
  comite: { ...base, rol: "residente", unidad: "12", comite: true },
  residente: { ...base, rol: "residente", unidad: "12" },
  vigilante: { ...base, rol: "vigilante" },
  contador: { ...base, rol: "contador" },
  proveedor: { ...base, rol: "proveedor" },
  // Datos imposibles en la base (hay una regla que lo impide): aun así no debe entrar.
  "residente con marca de presidente": { ...base, rol: "residente", unidad: "12", presidente: true },
};
const uid = (p) => `00000000-0000-4000-8000-${String(Object.keys(PERSONAS).indexOf(p) + 1).padStart(12, "0")}`;
export let modulos = { uso: true };
export const ponerModulos = (m) => { modulos = m; };
/** Celulares con la app, para pruebas/app-android. Solo los lee la llave de servicio. */
export let celulares = [];
export const ponerCelulares = (c) => { celulares = c; };
export const usuario = (p) => uid(p);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function galletas(p) {
  const exp = Math.floor(Date.now() / 1000) + 36000, user = { id: uid(p), email: "persona@ejemplo.test" };
  const sesion = { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: uid(p), exp })}.x`, refresh_token: "x", expires_at: exp, expires_in: 36000, token_type: "bearer", user };
  return { "sb-127-auth-token": `base64-${b64(sesion)}`, inscripcion_activa: uid(p) };
}

export const supabase = () => new Promise((listo) => {
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"), uno = (q.headers.accept ?? "").includes("pgrst.object");
    const cab = { "content-type": "application/json", "access-control-allow-origin": q.headers.origin ?? "*", "access-control-allow-headers": q.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*", "content-range": "*/0" };
    const fin = (c, d) => { r.writeHead(c, cab); r.end(q.method === "HEAD" ? "" : JSON.stringify(d)); };
    if (q.method === "OPTIONS") return fin(200, "");
    let sub = null;
    try { sub = JSON.parse(Buffer.from(q.headers.authorization.split(".")[1], "base64url")).sub; } catch { /* sin sesión */ }
    const persona = PERSONAS[Object.keys(PERSONAS).find((p) => uid(p) === sub)];
    if (u.pathname === "/auth/v1/user") return persona ? fin(200, { id: sub, aud: "authenticated", role: "authenticated", email: "persona@ejemplo.test", last_sign_in_at: new Date(Date.now() - 3600e3).toISOString(), app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" }) : fin(401, { message: "no" });
    const tabla = u.pathname.split("/").pop();
    const filas = tabla === "celulares_app" ? (q.headers.apikey === "servicio" ? celulares : []) : !persona ? [] : tabla === "inscripciones" ? [{ id: sub, ...persona, estado: "activo", condominios: { nombre: "Condominio Demo", estatus: "activo", modulos, logo_ruta: null } }]
      : tabla === "perfiles" ? [{ id: sub, nombre: "Persona de Prueba", es_superadmin: !!persona.superadmin, creado_en: new Date().toISOString() }] : [];
    if (uno) return filas.length ? fin(200, filas[0]) : fin(406, { code: "PGRST116", message: "0 filas", details: "0 rows" });
    fin(200, filas);
  }).listen(54321, "127.0.0.1", () => listo(s));
});

export const BITACORA = "/tmp/uso-posthog.jsonl";
export const LLAVES = { POSTHOG_TOKEN: "phc_publica", POSTHOG_API_KEY: "phx_secreta", POSTHOG_PROJECT_ID: "123" };
/** Enciende la aplicación ya compilada, con PostHog simulado, y la apaga al terminar. */
export async function conApp(env, pruebas) {
  writeFileSync(BITACORA, "");
  const app = spawn("node_modules/.bin/next", ["start", "-p", "3100", "-H", "127.0.0.1"], { env: { ...process.env, BITACORA_POSTHOG: BITACORA, NODE_OPTIONS: `--import ${new URL("./posthog-falso.mjs", import.meta.url)}`, ...env }, stdio: ["ignore", "ignore", "inherit"] });
  try {
    for (let i = 0; ; i++) { try { await fetch(`${SITIO}/robots.txt`); break; } catch (e) { if (i > 100) throw e; await new Promise((s) => setTimeout(s, 200)); } }
    await pruebas();
  } finally {
    app.kill();
    await new Promise((s) => app.once("exit", s));
  }
}
