// Lo que Condomia le manda a un iPhone, contra un Apple de mentira. Necesita lo mismo que hablar.mjs; ver correr.sh.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { createECDH, createPublicKey, randomBytes, verify } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import http2 from "node:http2";
import ece from "http_ece";

const CON = "http://localhost:3100", FOTOS = process.env.FOTOS ?? "resultados", C = "a0000000-0000-0000-0000-000000000001", ANA = "00000000-0000-0000-0000-000000000005";
mkdirSync(FOTOS, { recursive: true });
let bien = 0, mal = 0;
const ok = (b, que, detalle) => (b ? (bien++, console.log("ok ", que)) : (mal++, console.log("FALLA", que, detalle ?? "")));
const hasta = async (que, f, seg = 15) => {
  const fin = Date.now() + seg * 1000;
  let r;
  do {
    r = await f();
    if (r) break;
    await new Promise((s) => setTimeout(s, 200));
  } while (Date.now() < fin);
  ok(r, que);
  return r;
};
const base = (sql) => execFileSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" }).trim();
const como = (n, sql) => base(`begin; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000${n}', true); ${sql}; commit;`).split("\n").pop();
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const celular = createECDH("prime256v1");
const llaves = { p256dh: celular.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
// Las dos direcciones que da Apple, como las manda Registro.swift. Una lleva «_» y «-», que en la base son comodines o parte del texto.
const nueva = () => randomBytes(32);
const llamadas = Buffer.from("fbf0".repeat(16), "hex"), avisos = nueva();
const registro = `ios:${llamadas.toString("base64url")}:${avisos.toString("base64url")}`;
const registros = () => base(`select coalesce(string_agg(registro, ',' order by registro), '') from public.celulares_app where user_id = '${ANA}'`).split(",").filter(Boolean);

// Hace de Apple: revisa el permiso y guarda lo que le llega.
const publica = createPublicKey(process.env.APNS_LLAVE);
const llego = [], desinstalada = nueva();
let conexiones = 0;
const apple = http2.createServer().on("session", () => conexiones++).on("stream", async (s, h) => {
  let cuerpo = "";
  for await (const c of s) cuerpo += c;
  const [a, b, firma] = String(h.authorization).replace(/^bearer /, "").split(".");
  const quien = JSON.parse(Buffer.from(b ?? "", "base64url").toString() || "{}"), llave = JSON.parse(Buffer.from(a, "base64url").toString() || "{}");
  const bueno = verify("sha256", Buffer.from(`${a}.${b}`), { key: publica, dsaEncoding: "ieee-p1363" }, Buffer.from(firma ?? "", "base64url")) && llave.alg === "ES256" && llave.kid === "LLAVE12345" && quien.iss === "EQUIPO1234" && Math.abs(quien.iat - Date.now() / 1000) < 3600;
  const fin = (codigo, d) => (s.respond({ ":status": codigo }), s.end(d && JSON.stringify(d)));
  if (!bueno) return fin(403, { reason: "InvalidProviderToken" });
  const a_ = h[":path"].replace("/3/device/", "");
  if (a_ === desinstalada.toString("hex")) return fin(410, { reason: "Unregistered" });
  const crudo = JSON.parse(cuerpo);
  let datos = {};
  try {
    datos = JSON.parse(ece.decrypt(Buffer.from(crudo.cifrado, "base64url"), { version: "aes128gcm", privateKey: celular, authSecret: llaves.auth }).toString());
  } catch { /* no era para este celular */ }
  llego.push({ a: a_, h, cuerpo, crudo, datos });
  fin(200);
}).listen(54323, "127.0.0.1");

const sub = ANA, exp = Math.floor(Date.now() / 1000) + 86400;
const sesion = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, exp, role: "authenticated", aud: "authenticated" })}.${b64("x")}`, refresh_token: "x", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id: sub, email: "persona@ejemplo.test", aud: "authenticated", app_metadata: {}, user_metadata: {} } };
const despachar = () => fetch(CON + "/api/push/despachar", { method: "POST" });
const avisar = async (titulo) => (base(`insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url) values ('${ANA}', '${C}', '${titulo}', 'Está en la caseta', '/residente/visitas')`), despachar());
const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : { channel: "chrome" });
try {
  // Este mismo iPhone, antes de que Apple le cambiara una de sus direcciones, y otro donde ya desinstalaron la app.
  const anterior = `ios:${llamadas.toString("base64url")}:${nueva().toString("base64url")}`, parecido = `ios:${llamadas.toString("base64url").replace(/_/, "x")}:${nueva().toString("base64url")}`;
  const otro = `ios:${desinstalada.toString("base64url")}:${desinstalada.toString("base64url")}`;
  base(`insert into public.celulares_app (user_id, registro, p256dh, auth) select '${ANA}', r, '${llaves.p256dh}', '${llaves.auth}' from unnest(array['${anterior}', '${otro}', '${parecido}']) r`);

  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es-MX" });
  await ctx.addCookies([{ name: "sb-localhost-auth-token", value: "base64-" + b64(sesion), url: CON }, { name: "inscripcion_activa", value: "b0000000-0000-0000-0000-000000000005", url: CON }]);
  await ctx.addInitScript((r) => {
    window.Capacitor = { getPlatform: () => "ios", Plugins: { Caseta: { estado: async () => ({ avisos: false, timbre: false, suena: true }), registrar: async () => r, olvidar: async () => {}, callar: async () => {}, ajustes: async () => void (window.ajustes = true) } } };
  }, { registro, modelo: "", ...llaves });
  const p = await ctx.newPage();
  await p.goto(CON + "/residente");
  await p.getByRole("button", { name: "Dar permisos" }).waitFor();
  ok(await p.getByText("Tus avisos pasan cifrados por Apple, que no puede leerlos.").isVisible(), "la tarjeta dice que pasan por Apple");
  await p.screenshot({ path: `${FOTOS}/iphone-permisos.png` });
  await p.getByRole("button", { name: "Dar permisos" }).click();
  await hasta("al tocarla queda registrado, y se quita el registro anterior de ese iPhone", async () => registros().includes(registro) && !registros().includes(anterior));
  ok(registros().includes(parecido) && registros().includes(otro), "sin tocar los de otros iPhone", registros());
  base(`delete from public.celulares_app where registro = '${parecido}'`);

  const llamada = como("01", `select public.interfon_llamar('${C}', '107', 'Llega al iPhone', 'visita')`);
  await despachar();
  const suena = await hasta("la llamada sale hacia Apple", async () => llego.find((x) => x.datos.llamada === llamada));
  if (suena) {
    const espera = Number(suena.h["apns-expiration"]) - Date.now() / 1000;
    ok(suena.a === llamadas.toString("hex") && suena.h["apns-topic"] === "mx.condomia.app.voip" && suena.h["apns-push-type"] === "voip" && suena.h["apns-priority"] === "10", "por la dirección de llamadas y con prioridad", suena.h);
    ok(espera > 10 && espera <= 60, "y caduca con la llamada", espera);
    ok(suena.datos.voz === "1" && Object.values(suena.datos).every((v) => typeof v === "string"), "con los datos que espera la app", suena.datos);
    ok(Object.keys(suena.crudo).sort().join() === "aps,cifrado" && !Object.keys(suena.crudo.aps).length && suena.cuerpo.length < 5120, "Apple solo recibe el aviso cerrado", suena.cuerpo.slice(0, 80));
  }
  await hasta("donde ya la desinstalaron, se borra", async () => !registros().includes(otro));
  await p.waitForTimeout(3000);
  ok(await p.getByRole("button", { name: "No autorizar" }).isVisible(), "con Condomia abierta también sale la hoja para responder");
  como("05", `select public.interfon_responder('${llamada}', false)`);

  base(`update public.condominios set modulos = modulos - 'interfon_voz' where id = '${C}'`);
  const muda = como("01", `select public.interfon_llamar('${C}', '107', 'Llega sin voz', 'visita')`);
  await despachar();
  const m = await hasta("sin voz, la llamada también llega", async () => llego.find((x) => x.datos.llamada === muda));
  if (m) ok(m.a === avisos.toString("hex") && m.h["apns-push-type"] === "alert" && m.h["apns-topic"] === "mx.condomia.app" && m.crudo.aps["interruption-level"] === "time-sensitive", "pero como aviso urgente: Apple solo deja sonar llamadas con voz", m.h);
  base(`update public.condominios set modulos = modulos || '{"interfon_voz":true}' where id = '${C}'`);

  await avisar("Llegó un paquete");
  const paquete = await hasta("los demás avisos llegan como avisos", async () => llego.find((x) => x.datos.titulo === "Llegó un paquete"));
  if (paquete) {
    ok(paquete.a === avisos.toString("hex") && paquete.h["apns-push-type"] === "alert" && paquete.crudo.aps["mutable-content"] === 1 && !paquete.crudo.aps["interruption-level"], "para que la app los abra antes de mostrarlos", paquete.crudo.aps);
    ok(paquete.cuerpo.length < 4096, "y caben en lo que Apple acepta", paquete.cuerpo.length);
  }
  const textos = ["Llega al iPhone", "Llega sin voz", "Llegó un paquete", "Está en la caseta", "107", llamada, muda];
  ok(!llego.some((x) => textos.some((t) => x.cuerpo.includes(t) && !x.crudo.cifrado.includes(t))), "ningún texto viaja legible");
  const bitacora = readFileSync("resultados/condomia.txt", "utf8");
  ok(!textos.filter((t) => t !== "107").some((t) => bitacora.includes(t)) && !bitacora.includes(llaves.auth) && !bitacora.includes(llamadas.toString("hex")) && !bitacora.includes(registro), "ni queda en los registros del servidor");
  ok(conexiones === 1, "reutiliza la conexión con Apple", conexiones);

  await p.goto(CON + "/seleccionar-condominio?cambiar=1");
  await p.getByRole("button", { name: "Cerrar sesión" }).click();
  await hasta("al cerrar la sesión deja de recibir avisos", async () => !registros().length);
  const hecho = await (await fetch(CON + "/api/cron/retencion", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json();
  ok(hecho.celulares >= 1 && base("select count(*) from public.celulares_app_por_olvidar where registro like 'ios:%'") === "0", "y no queda pendiente nada que borrar", hecho);
} catch (e) {
  mal++;
  console.log("FALLA", e);
} finally {
  await nav.close();
  apple.close();
}
console.log(`${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
