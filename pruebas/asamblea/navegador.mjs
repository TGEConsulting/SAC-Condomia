// Una Asamblea completa: la administración y varias casas en navegadores distintos, con cámara y micrófono simulados, contra un
// LiveKit local. Necesita preparar.sh, puente.mjs, livekit-server --dev y Condomia en :3100. Ver correr.sh.
import { chromium } from "playwright-core";
import { RoomServiceClient } from "livekit-server-sdk";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://localhost:3100", FOTOS = process.env.FOTOS ?? "resultados", CASAS = Number(process.env.CASAS ?? 6);
const A = "c0000000-0000-0000-0000-000000000001", P2 = "d0000000-0000-0000-0000-000000000002", P3 = "d0000000-0000-0000-0000-000000000003";
mkdirSync(FOTOS, { recursive: true });
let bien = 0, mal = 0;
const ok = (b, que, detalle) => (b ? (bien++, console.log("ok  ", que)) : (mal++, console.log("FALLA", que, detalle ?? "")));
const hasta = async (que, f, seg = 15) => {
  const fin = Date.now() + seg * 1000;
  let r;
  while (!(r = await f().catch(() => false)) && Date.now() < fin) await new Promise((s) => setTimeout(s, 150));
  ok(r, que);
  return r;
};
const sql = (q) => execFileSync("psql", ["-qXAt", "-c", q], { env: { ...process.env, PGDATABASE: "prueba_asamblea" } }).toString().trim();
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
/** «m» es la administración; un número n es la casa 200 + n; «o» es un vecino de otro condominio y «v» la caseta. */
const cuenta = (q) => (q === "m" ? "0000000000" + "04" : q === "o" ? "000000000007" : q === "v" ? "000000000001" : `0000000002${String(q).padStart(2, "0")}`);
const cookies = (q) => {
  const sub = `00000000-0000-0000-0000-${cuenta(q)}`, exp = Math.floor(Date.now() / 1000) + 86400;
  const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, exp, role: "authenticated", aud: "authenticated" })}.${b64("x")}`;
  const sesion = { access_token, refresh_token: "x", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id: sub, email: "persona@ejemplo.test", aud: "authenticated", app_metadata: {}, user_metadata: {} } };
  return [{ name: "sb-localhost-auth-token", value: "base64-" + b64(sesion), url: BASE }, { name: "inscripcion_activa", value: `b0000000-0000-0000-0000-${cuenta(q)}`, url: BASE }];
};
const pedir = async (q, cuerpo, origin = BASE) => {
  const r = await fetch(BASE + "/api/asamblea/video", { method: "POST", redirect: "manual", headers: { "content-type": "application/json", origin, ...(q ? { cookie: cookies(q).map((c) => `${c.name}=${c.value}`).join("; ") } : {}) }, body: JSON.stringify({ asamblea: A, ...cuerpo }) });
  return { c: r.status, j: await r.json().catch(() => null) };
};
const salas = new RoomServiceClient("http://localhost:7880", "devkey", "secret"), SALA = `asamblea-${A}`;

/** Cámara de mentira: una figura inventada sobre un fondo de color, que se mueve un poco. */
function camara(n, [Y, U, V]) {
  const w = 640, h = 360, cuadros = [];
  for (let f = 0; f < 12; f++) {
    const y = Buffer.alloc(w * h), u = Buffer.alloc((w * h) / 4), v = Buffer.alloc((w * h) / 4), dx = Math.sin((f / 12) * 2 * Math.PI) * 6;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = i - 320 - dx, cabeza = (x / 52) ** 2 + ((j - 150) / 66) ** 2 < 1, pelo = (x / 58) ** 2 + ((j - 128) / 64) ** 2 < 1 && j < 128, torso = (x / 150) ** 2 + ((j - 370) / 140) ** 2 < 1;
      const [a, b, c] = pelo ? [45, 125, 132] : cabeza ? [165, 108, 150] : torso ? [Y - 50, 255 - U, 255 - V] : [Y + (j / h) * 25, U, V];
      y[j * w + i] = a;
      u[(j >> 1) * (w / 2) + (i >> 1)] = b;
      v[(j >> 1) * (w / 2) + (i >> 1)] = c;
    }
    cuadros.push(Buffer.from("FRAME\n"), y, u, v);
  }
  const ruta = `/tmp/camara-${n}.y4m`;
  writeFileSync(ruta, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F12:1 Ip A1:1 C420\n`), ...cuadros]));
  return ruta;
}
const CROMO = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: "chrome" };
const abiertos = [];
async function navegador(video) {
  const nav = await chromium.launch({ ...CROMO, args: ["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--auto-accept-this-tab-capture", "--auto-select-desktop-capture-source=Entire screen", `--use-file-for-fake-video-capture=${video}`] });
  abiertos.push(nav);
  return nav;
}
async function persona(nav, q, celular = true) {
  const ctx = await nav.newContext({ viewport: celular ? { width: 390, height: 844 } : { width: 1280, height: 800 }, locale: "es-MX", timezoneId: "America/Mexico_City", deviceScaleFactor: celular ? 2 : 1 });
  await ctx.addCookies(cookies(q));
  await ctx.addInitScript(() => sessionStorage.setItem("aviso-app", "1"));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => (mal++, console.log(`FALLA [${q}] error de página:`, String(e).slice(0, 300))));
  return p;
}
const boton = (p, name) => p.getByRole("button", { name, exact: true });
const enSala = (p) => () => p.locator('[data-sala="dentro"]').isVisible();
/** Cuadros de video que de verdad se están viendo (el elemento avanza). */
const seVe = (p, quien) => () => p.evaluate((q) => [...document.querySelectorAll(`[data-cuadro^="${q}"] video`)].some((v) => v.videoWidth > 0 && !v.paused && v.currentTime > 0), quien);
const audios = (p) => p.evaluate(() => [...document.querySelectorAll("[data-sala] audio")].filter((a) => a.srcObject?.getAudioTracks().some((t) => t.readyState === "live")).length);
const foto = (p, n) => p.screenshot({ path: `${FOTOS}/${n}.png` });

try {
  // Quién puede
  let r = await pedir(1, { accion: "entrar" }); ok(r.c === 409, "con la sala cerrada no se entra", r);
  const [n1, n2] = await Promise.all([navegador(camara("mesa", [120, 140, 118])), navegador(camara("casas", [150, 118, 125]))]);
  const mesa = await persona(n1, "m", false);
  await mesa.goto(`${BASE}/admin/asambleas/${A}`);
  ok(!(await mesa.getByText("Abrir videoconferencia").isVisible()), "sin la casilla no hay videoconferencia");
  await mesa.getByText("Editar datos de la asamblea").click();
  await mesa.getByLabel("Con videoconferencia").check();
  await mesa.getByRole("button", { name: "Guardar cambios" }).click();
  await hasta("la casilla «Con videoconferencia» se guarda", () => mesa.getByRole("button", { name: "Abrir videoconferencia" }).isVisible());
  await foto(mesa, "1-administracion-antes");
  const casas = await Promise.all(Array.from({ length: CASAS }, (_, i) => persona(n2, i + 1)));
  const [ana, luis] = casas;
  await ana.goto(`${BASE}/residente/asambleas?id=${A}`);
  await hasta("la casa lee que habrá videoconferencia", () => ana.getByText("Esta Asamblea tiene videoconferencia").isVisible());
  await mesa.getByRole("button", { name: "Abrir videoconferencia" }).click();
  await mesa.waitForURL(/\/sala$/);
  await boton(mesa, "Entrar a la videoconferencia").click();
  await hasta("la administración entra", enSala(mesa));
  await boton(mesa, "Cámara").click();
  await hasta("  y enciende su cámara", seVe(mesa, "mesa-"));
  await boton(mesa, "Micrófono").click();
  r = await pedir("o", { accion: "entrar" }); ok(r.c === 404, "un vecino de otro condominio no entra", r);
  r = await pedir("v", { accion: "entrar" }); ok(r.c === 403, "la caseta no entra", r);
  r = await pedir(null, { accion: "entrar" }); ok(r.c === 401 || r.c === 307, "sin sesión no se entra", r);
  r = await pedir(1, { accion: "entrar" }, "https://otra.test"); ok(r.c === 403, "otra página no puede entrar por el residente", r);

  // Entran las casas
  await ana.reload();
  await ana.getByRole("link", { name: "Entrar y votar" }).waitFor();
  await foto(ana, "2-casa-antes-de-entrar");
  await ana.getByRole("link", { name: "Entrar y votar" }).click();
  await ana.waitForURL(/\/sala$/);
  await Promise.all(casas.slice(1).map((p) => p.goto(`${BASE}/residente/asambleas/${A}/sala`)));
  await Promise.all(casas.map(async (p, i) => { await boton(p, "Entrar a la videoconferencia").click(); await hasta(`la casa ${201 + i} entra`, enSala(p), 25); }));
  await Promise.all(casas.map((p, i) => hasta(`  la casa ${201 + i} ve y oye a la administración`, async () => (await seVe(p, "mesa-")()) && (await audios(p)) === 1, 25)));
  ok(sql("select count(*) from asamblea_asistencia where conectada_en is not null") === String(CASAS), "queda la asistencia de cada casa que entró");
  ok(!(await boton(ana, "Micrófono").isVisible()) && !(await boton(ana, "Cámara").isVisible()), "una casa entra sin cámara ni micrófono");
  await hasta("la administración ve el quórum subir sola", () => mesa.getByText(`${CASAS} de 32 casas presentes`).isVisible(), 25);

  r = await pedir(CASAS + 1, { accion: "entrar" }); ok(r.c === 409 && /llena/.test(r.j.error), "con la sala llena no entra una casa más y se le dice", r);
  r = await pedir(1, { accion: "entrar" }); ok(r.c === 200, "  y quien ya estaba puede volver a entrar", r);

  // La palabra
  r = await pedir(2, { accion: "palabra", identidad: "casa-202-00000000", valor: true }); ok(r.c === 400, "una casa no se da la palabra sola", r);
  await boton(ana, "Pedir la palabra").click();
  await boton(luis, "Pedir la palabra").click();
  await hasta("la administración ve quién pidió la palabra, en orden", () => mesa.getByText("1. Casa 201 pide la palabra").isVisible().then(async (a) => a && mesa.getByText("2. Casa 202 pide la palabra").isVisible()));
  await boton(mesa, "Dar la palabra").first().click();
  await hasta("la casa se entera de que tiene la palabra", () => ana.getByText("Tienes la palabra.").isVisible());
  await boton(ana, "Micrófono").click(); await boton(ana, "Cámara").click();
  await hasta("la administración la ve", seVe(mesa, "casa-201"));
  await hasta("otra casa la ve y la oye", async () => (await seVe(luis, "casa-201")()) && (await audios(luis)) === 2);
  ok(!(await luis.locator("[data-sala]").innerText()).includes("Vecino"), "a los vecinos no se les muestra el nombre, solo la casa");

  // Votar durante la llamada
  ok(!(await mesa.getByRole("button", { name: "Abrir votación" }).first().isVisible()), "antes de iniciar no se abren votaciones");
  await boton(mesa, "Iniciar asamblea").click();
  await mesa.locator(`[data-punto="${P2}"]`).getByRole("button", { name: "Abrir votación" }).click();
  const t0 = Date.now();
  await Promise.all(casas.map((p, i) => hasta(`la boleta le aparece a la casa ${201 + i} sin salir de la llamada`, () => p.locator(`[data-votacion="${P2}"]`).isVisible(), 10)));
  console.log(`      en ${Date.now() - t0} ms`);
  await Promise.all(casas.map((p, i) => boton(p, i === 1 ? "En contra" : i === 2 ? "Abstención" : "A favor").click()));
  await Promise.all(casas.map((p, i) => hasta(`el voto de la casa ${201 + i} queda y la llamada sigue`, async () => (await p.getByText("Tu casa votó").first().isVisible()) && (await enSala(p)()) && (await seVe(p, "mesa-")()))));
  await boton(luis, "A favor").click();
  await hasta("cambia su voto mientras sigue abierta", async () => sql(`select voto from asamblea_votos where punto_id='${P2}' and unidad='202'`) === "favor");
  await hasta("la administración ve el conteo sin recargar", () => mesa.locator(`[data-punto="${P2}"]`).getByText(`votaron ${CASAS} de ${CASAS}`).isVisible(), 12);
  await foto(mesa, "3-administracion-votando"); await foto(ana, "4-casa-votando"); await foto(luis, "5-otra-casa-votando");
  await luis.setViewportSize({ width: 1280, height: 800 }); await luis.waitForTimeout(800); await foto(luis, "6-casa-en-computadora"); await luis.setViewportSize({ width: 390, height: 844 });
  await mesa.setViewportSize({ width: 390, height: 844 }); await mesa.waitForTimeout(800); await foto(mesa, "7-administracion-en-celular"); await mesa.setViewportSize({ width: 1280, height: 800 });

  // Quitar la palabra
  await mesa.getByRole("button", { name: "Quitar", exact: true }).click();
  await hasta("al quitarle la palabra se corta su voz y su cámara", async () => (await audios(luis)) === 1 && !(await seVe(luis, "casa-201")()));
  await hasta("  y vuelve a poder pedirla", () => boton(ana, "Pedir la palabra").isVisible());

  // Cerrar la votación
  await mesa.locator(`[data-punto="${P2}"]`).getByRole("button", { name: "Cerrar votación" }).click();
  await mesa.getByRole("alertdialog").getByRole("button", { name: "Cerrar votación" }).click();
  await hasta("al cerrar, la casa ve el resultado", () => ana.getByText("Aprobado").isVisible(), 10);
  ok(!(await ana.locator(`[data-votacion="${P2}"]`).isVisible()), "  y la boleta desaparece");
  ok(await enSala(mesa)() && (await seVe(ana, "mesa-")()), "la llamada nunca se cortó");

  // Pantalla compartida, donde el navegador de la prueba puede
  await boton(mesa, "Compartir pantalla").click();
  if (await hasta("la casa ve la pantalla compartida", () => ana.locator('[data-imagen="si"] video.object-contain').isVisible().then((v) => v && ana.evaluate(() => document.querySelector("video.object-contain").videoWidth > 0)), 10)) await foto(ana, "8-casa-viendo-pantalla");

  // Colgar y seguir votando
  await boton(luis, "Colgar").click();
  await mesa.locator(`[data-punto="${P3}"]`).getByRole("button", { name: "Abrir votación" }).click();
  await luis.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await hasta("quien colgó también puede votar", () => luis.locator(`[data-votacion="${P3}"]`).isVisible(), 10);
  await boton(luis, "En contra").click();
  await hasta("  y su voto queda", async () => sql(`select voto from asamblea_votos where punto_id='${P3}' and unidad='202'`) === "contra");
  await boton(luis, "Volver a entrar").click(); await hasta("  y puede volver a entrar", enSala(luis));

  // Terminar
  await mesa.getByRole("link", { name: "Salir" }).click(); await mesa.waitForURL(/asambleas\/[^/]+$/);
  await mesa.getByRole("button", { name: "Cerrar asamblea" }).click(); await mesa.getByRole("alertdialog").getByRole("button", { name: "Cerrar asamblea" }).click();
  await Promise.all(casas.map((p, i) => hasta(`al cerrar la Asamblea sale la casa ${201 + i}`, () => p.getByText("La administración terminó la videoconferencia.").isVisible())));
  await hasta("no queda sala gastando minutos", async () => (await salas.listRooms([SALA])).length === 0);
  ok(sql(`select video_abierta_en is null from asambleas where id='${A}'`) === "t", "la sala queda cerrada en la base");
  await mesa.goto(`${BASE}/admin/asambleas/${A}/acta`); await mesa.getByText("Unidades presentes").last().waitFor(); ok((await mesa.locator("article").innerText()).includes("201 (Vecino 1), por videoconferencia"), "el resumen dice quién asistió por videoconferencia");
  await foto(mesa, "9-resumen");
} catch (e) {
  mal++; console.log("FALLA", String(e).slice(0, 600));
  await Promise.all(abiertos.flatMap((n) => n.contexts()).flatMap((c) => c.pages()).slice(0, 3).map((p, i) => p.screenshot({ path: `${FOTOS}/falla-${i}.png` }).catch(() => null)));
}
await Promise.all(abiertos.map((n) => n.close()));
console.log(`${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
