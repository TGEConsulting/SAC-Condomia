// Caseta y casa hablan de verdad, en dos navegadores con micrófono simulado, contra un LiveKit local.
// Necesita: preparar.sh, puente.mjs, livekit-server --dev y Condomia en :3100 (con voz) y :3101 (sin voz). Ver correr.sh.
import { chromium } from "playwright-core";
import { RoomServiceClient } from "livekit-server-sdk";
import { execFileSync } from "node:child_process";
import { createECDH, createHash, createPublicKey, createVerify, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import ece from "http_ece";

const CON = "http://localhost:3100", SIN = "http://localhost:3101", FOTOS = process.env.FOTOS ?? "resultados";
mkdirSync(FOTOS, { recursive: true });
let bien = 0, mal = 0;
const ok = (b, que, detalle) => (b ? (bien++, console.log("ok ", que)) : (mal++, console.log("FALLA", que, detalle ?? "")));
const hasta = async (que, f, seg = 15) => {
  const fin = Date.now() + seg * 1000;
  let r;
  do {
    r = await f().catch((e) => (console.log("  ", String(e).slice(0, 160)), false));
    if (r) break;
    await new Promise((s) => setTimeout(s, 200));
  } while (Date.now() < fin);
  ok(r, que);
  return r;
};
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
function cookies(n, url, ins = n) {
  const sub = `00000000-0000-0000-0000-0000000000${n}`, exp = Math.floor(Date.now() / 1000) + 86400;
  const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, exp, role: "authenticated", aud: "authenticated" })}.${b64("x")}`;
  const sesion = { access_token, refresh_token: "x", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id: sub, email: "persona@ejemplo.test", aud: "authenticated", app_metadata: {}, user_metadata: {} } };
  return [
    { name: "sb-localhost-auth-token", value: "base64-" + b64(sesion), url },
    { name: "inscripcion_activa", value: `b0000000-0000-0000-0000-0000000000${ins}`, url },
  ];
}
const pedir = async (n, cuerpo, { base = CON, origin = base, ins = n } = {}) => {
  const r = await fetch(base + "/api/interfon/voz", { method: "POST", redirect: "manual", headers: { "content-type": "application/json", origin, ...(n ? { cookie: cookies(n, base, ins).map((c) => `${c.name}=${c.value}`).join("; ") } : {}) }, body: JSON.stringify(cuerpo) });
  return { c: r.status, j: await r.json().catch(() => null) };
};
// Hace de Google: da el permiso solo si la firma es buena y guarda cada aviso que Condomia le manda a la app.
const cuenta = JSON.parse(process.env.FIREBASE_CUENTA_DE_SERVICIO);
const avisos = [], borrados = [], borrar = "https://www.googleapis.com/auth/cloud-platform";
// Las claves del celular de la app. Google no las tiene: aquí se abren los avisos para revisar lo que leería la app.
const celular = createECDH("prime256v1");
const llaves = { p256dh: celular.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
const abrir = (m) => {
  try {
    return JSON.parse(ece.decrypt(Buffer.from(m.message.data.cifrado, "base64url"), { version: "aes128gcm", privateKey: celular, authSecret: llaves.auth }).toString());
  } catch {
    return {};
  }
};
const google = http.createServer(async (q, r) => {
  let cuerpo = "";
  for await (const c of q) cuerpo += c;
  const fin = (c, d) => (r.writeHead(c, { "content-type": "application/json" }), r.end(JSON.stringify(d)));
  if (q.url === "/token") {
    const [a, b, firma] = new URLSearchParams(cuerpo).get("assertion").split(".");
    const bueno = createVerify("RSA-SHA256").update(`${a}.${b}`).verify(createPublicKey(cuenta.private_key), firma, "base64url");
    const { scope } = JSON.parse(Buffer.from(b, "base64url").toString());
    return bueno ? fin(200, { access_token: scope === borrar ? "permiso-de-borrar" : "permiso-de-prueba", expires_in: 3600 }) : fin(401, {});
  }
  const aBorrar = q.method === "DELETE" && /^\/v1\/project\/prueba\/instanceId\/([\w-]+)$/.exec(q.url)?.[1];
  if (aBorrar) {
    if (q.headers.authorization !== "Bearer permiso-de-borrar") return fin(401, {});
    borrados.push(aBorrar);
    return fin(aBorrar === "registro-que-falla" ? 503 : aBorrar === "registro-ya-borrado" ? 404 : 200, {});
  }
  if (q.url !== "/v1/projects/prueba/messages:send" || q.headers.authorization !== "Bearer permiso-de-prueba") return fin(401, {});
  const m = JSON.parse(cuerpo);
  avisos.push({ validate_only: m.validate_only, crudo: cuerpo, message: { ...m.message, data: abrir(m) } });
  return m.message.fid === "registro-desinstalado" ? fin(404, {}) : fin(200, { name: "ok" });
}).listen(54322, "127.0.0.1");
const salas = new RoomServiceClient("http://localhost:7880", "devkey", "secret");

// Cada persona en su propio navegador. El micrófono simulado repite una «voz» de sílabas graves, parecida al habla: a un tono
// fijo el navegador lo trata como ruido y lo quita.
const VOZ = "/tmp/voz-simulada.wav";
{
  const hz = 48000, n = hz * 6, wav = Buffer.alloc(44 + n * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(hz, 24); wav.writeUInt32LE(hz * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0, fase = 0; i < n; i++) {
    const t = i / hz, silaba = (t * 4) % 1, fuerza = Math.sin(Math.PI * Math.min(1, silaba * 1.3)) ** 0.7;
    fase += (2 * Math.PI * (130 + 40 * Math.sin(t * 2.3) + 25 * Math.sin(t * 7.1))) / hz;
    let v = 0;
    for (let k = 1; k <= 18; k++) v += (Math.sin(k * fase) / k) * (1 + 1.5 * Math.exp(-(((k * 140 - 600 - 300 * Math.sin(t * 5)) / 250) ** 2)));
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * 0.3 * (silaba < 0.77 ? fuerza : 0))) * 28000), 44 + i * 2);
  }
  writeFileSync(VOZ, wav);
}
const navegadores = [];
async function persona(n, base = CON, ins = n) {
  const nav = await chromium.launch({ channel: "chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${VOZ}`] });
  navegadores.push(nav);
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: "es-MX" });
  await ctx.addCookies(cookies(n, base, ins));
  // Cuántas veces la página puso su propio timbre.
  await ctx.addInitScript(() => {
    window.timbres = 0;
    const crear = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      window.timbres++;
      return crear.call(this);
    };
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log(`  [${n}] error de página:`, String(e).slice(0, 300)));
  return p;
}
const voz = (p, fase) => () => p.locator(`[data-voz="${fase}"]`).isVisible();
/** Volumen de lo que sale por la bocina de esa página, medido en el audio que recibe. */
const volumen = (p) =>
  p.evaluate(async () => {
    const a = document.querySelector("[data-voz] audio");
    if (!a?.srcObject || a.paused) return 0;
    const ctx = new AudioContext(), medidor = ctx.createAnalyser();
    ctx.createMediaStreamSource(a.srcObject).connect(medidor);
    let mayor = 0;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const d = new Float32Array(medidor.fftSize);
      medidor.getFloatTimeDomainData(d);
      mayor = Math.max(mayor, ...d.map(Math.abs));
    }
    await ctx.close();
    return mayor;
  });
const llamar = async (p, base, quien, casa = "104") => {
  await p.goto(base + "/vigilante/interfon?llamar=1");
  await p.getByLabel("Número de casa").fill(casa);
  await p.getByLabel("Quién llega").fill(quien);
  await p.getByRole("button", { name: "Llamar a la casa" }).click();
  await p.waitForURL(/\/llamada\//, { timeout: 20000 });
  return p.url().split("/").pop();
};
const boton = (p, name) => p.getByRole("button", { name, exact: true });

try {
  const [caseta, ana, luis] = await Promise.all(["01", "02", "03"].map((n) => persona(n)));
  await Promise.all([ana, luis].map((p) => p.goto(CON + "/residente")));

  // En el celular, Inicio no lleva el botón de Incidencias: el vigilante reporta desde la pestaña de abajo.
  await caseta.goto(CON + "/vigilante");
  const incidencias = (donde) => caseta.locator(`${donde} a[href="/vigilante/incidencias"]`).filter({ visible: true });
  await caseta.screenshot({ path: `${FOTOS}/0-caseta-celular.png`, fullPage: true });
  ok(!(await incidencias("main").count()), "en el celular, Inicio no tiene el botón Incidencias");
  ok((await caseta.locator('main a[href="/vigilante/ronda"]').filter({ visible: true }).count()) === 1, "los demás botones siguen");
  await caseta.setViewportSize({ width: 1280, height: 900 });
  await caseta.screenshot({ path: `${FOTOS}/0-caseta-computadora.png`, fullPage: true });
  ok((await incidencias("main").count()) === 1, "en la computadora el botón sigue en Inicio");
  await caseta.setViewportSize({ width: 390, height: 844 });
  await incidencias("nav").click();
  await hasta("la pestaña Incidencias abre el formulario para reportar", () => boton(caseta, "Enviar incidencia").isVisible());

  const id = await llamar(caseta, CON, "Persona de Prueba");
  ok((await pedir("01", { llamada: id })).c === 409, "la caseta no oye a nadie antes de que contesten");
  await hasta("la casa ve «Contestar y hablar»", () => boton(ana, "Contestar y hablar").isVisible(), 12);
  await hasta("la otra persona de la casa también", () => boton(luis, "Contestar y hablar").isVisible(), 12);
  ok((await ana.evaluate(() => window.timbres)) > 0, "en el navegador suena el timbre de la página");
  await ana.screenshot({ path: `${FOTOS}/1-casa-suena.png` });
  await ana.waitForTimeout(700);
  const inicio = Date.now();
  await boton(ana, "Contestar y hablar").click();
  await hasta("la casa ya puede hablar", voz(ana, "hablando"));
  console.log(`   conectados en ${Date.now() - inicio} ms`);
  await hasta("la caseta ya puede hablar", voz(caseta, "hablando"));
  const [vCaseta, vAna] = await Promise.all([hasta("la caseta oye a la casa", async () => (await volumen(caseta)) > 0.01), hasta("la casa oye a la caseta", async () => (await volumen(ana)) > 0.01)]);
  await hasta("la pantalla dice quién habla", () => ana.locator("[data-se-oye]").isVisible());
  await Promise.all([ana.screenshot({ path: `${FOTOS}/2-casa-habla.png` }), caseta.screenshot({ path: `${FOTOS}/2-caseta-habla.png` })]);
  ok(vCaseta && vAna && !(await caseta.getByText("AUTORIZADO").isVisible()), "hablar no autoriza");

  await hasta("a la otra persona se le avisa que ya contestaron", () => luis.getByText("Tu casa ya contestó esta llamada.").isVisible(), 12);
  await boton(luis, "Hablar con la caseta").click();
  await hasta("y no puede entrar a oír", () => luis.getByText("Otra persona de tu casa ya está hablando con la caseta.").isVisible());
  for (const [n, q] of [["03", "otra cuenta de la casa"], ["05", "otra casa"], ["06", "la caseta de otro condominio"], ["04", "la administración"]]) ok((await pedir(n, { llamada: id })).c === 409, `${q} no recibe pase`);
  ok((await pedir("05", { llamada: id, contestar: true })).c === 409, "otra casa no puede contestar");
  ok((await pedir("01", { llamada: id }, { ins: "09" })).c === 409, "un vigilante con su perfil de residente no entra a la llamada de otra casa");
  ok((await pedir("02", { llamada: id }, { origin: "https://otra.example" })).c === 403, "otra página no puede pedir pase");
  ok((await pedir(null, { llamada: id })).c !== 200, "sin sesión no hay pase");
  ok((await pedir("02", { llamada: "x" })).c === 400, "dato inválido");
  const pase = (await pedir("02", { llamada: id })).j.pase;
  const datos = JSON.parse(Buffer.from(pase.split(".")[1], "base64url"));
  ok(datos.sub === "casa" && datos.video.room === `interfon-${id}` && datos.exp - Date.now() / 1000 <= 181 && !JSON.stringify(datos).includes("Ejemplo"), "el pase es de una sola llamada, caduca y no lleva datos", JSON.stringify(datos));
  ok((await salas.listParticipants(`interfon-${id}`)).length === 2, "solo hay dos personas en la conversación");

  await boton(ana, "Silenciarme").click();
  await hasta("al silenciarse, la caseta deja de oír", async () => (await volumen(caseta)) < 0.005);
  await boton(ana, "Activar micrófono").click();
  await hasta("y vuelve a oír al activarlo", async () => (await volumen(caseta)) > 0.01);

  await boton(ana, "Colgar").click();
  await hasta("si la casa cuelga, la caseta sabe que falta autorizar", voz(caseta, "solo"));
  await ana.screenshot({ path: `${FOTOS}/3-casa-colgo.png` });
  await boton(ana, "Volver a hablar").click();
  await hasta("la casa puede volver", voz(ana, "hablando"));
  if (!(await hasta("y se vuelven a oír", async () => (await volumen(caseta)) > 0.01))) {
    console.log("   caseta:", await caseta.evaluate(() => [...document.querySelectorAll("audio")].map((a) => ({ pausa: a.paused, listo: a.readyState, pistas: a.srcObject?.getTracks().map((t) => [t.readyState, t.muted, t.enabled]) }))));
    console.log("   sala:", JSON.stringify((await salas.listParticipants(`interfon-${id}`)).map((x) => [x.identity, x.tracks.map((t) => [t.sid, t.muted])])));
  }

  await boton(ana, "Autorizar").click();
  await hasta("la caseta ve AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).isVisible());
  await hasta("la casa ve que autorizó y que puede seguir hablando", () => ana.getByText("Pueden seguir hablando.").isVisible());
  await caseta.screenshot({ path: `${FOTOS}/4-caseta-autorizado.png` });
  await ana.screenshot({ path: `${FOTOS}/4-casa-autorizo.png` });
  await ana.waitForTimeout(9000); // más de lo que la hoja tarda en quitarse, de lo que se espera a quien no entra y de otra consulta de la llamada
  ok((await voz(caseta, "hablando")()) && (await voz(ana, "hablando")()), "después de autorizar siguen en línea");
  await Promise.all([hasta("la caseta sigue oyendo a la casa", async () => (await volumen(caseta)) > 0.01), hasta("la casa sigue oyendo a la caseta", async () => (await volumen(ana)) > 0.01)]);
  ok(!(await boton(ana, "Autorizar").count()) && !(await boton(ana, "No autorizar").count()), "y ya no se ofrece decidir otra vez");
  ok((await pedir("02", { llamada: id, contestar: true })).c === 409, "quien salga después de autorizar ya no vuelve a entrar");
  await boton(ana, "Colgar").click();
  await hasta("la casa cuelga y la caseta también termina", voz(caseta, "fin"));
  ok(await caseta.getByText("AUTORIZADO", { exact: true }).isVisible(), "la caseta sigue viendo AUTORIZADO");
  await hasta("la hoja se quita sola", async () => !(await ana.locator("#titulo-llamada").count()));
  await hasta("y se cierra en el servicio de voz", async () => !(await salas.listParticipants(`interfon-${id}`).catch(() => [])).length);

  await ana.waitForTimeout(4000);
  const dos = await llamar(caseta, CON, "Otra Persona");
  await hasta("segunda llamada: suena otra vez", () => boton(ana, "Contestar y hablar").isVisible(), 12);
  await ana.waitForTimeout(700);
  await boton(ana, "Contestar y hablar").click();
  await hasta("segunda llamada: hablan", voz(caseta, "hablando"));
  await boton(caseta, "Terminar la llamada").click();
  await hasta("si la caseta termina, la casa deja de estar en línea", async () => !(await ana.locator("[data-voz]").count()));
  ok((await pedir("02", { llamada: dos, contestar: true })).j.resultado === "cancelada", "y ya no puede volver a entrar");

  // Una sola cuenta en los dos equipos: en uno con el rol de vigilante y en el otro como residente de la casa.
  const propia = await persona("01", CON, "09");
  await propia.goto(CON + "/residente");
  const propiaId = await llamar(caseta, CON, "Misma Cuenta", "110");
  await hasta("misma cuenta en los dos equipos: suena en la casa", () => boton(propia, "Contestar y hablar").isVisible(), 12);
  await propia.waitForTimeout(700);
  await boton(propia, "Contestar y hablar").click();
  await hasta("misma cuenta: la caseta puede hablar", voz(caseta, "hablando"));
  await caseta.waitForTimeout(4000);
  ok((await voz(caseta, "hablando")()) && (await voz(propia, "hablando")()), "misma cuenta: ninguno saca al otro");
  await hasta("misma cuenta: la caseta oye a la casa", async () => (await volumen(caseta)) > 0.01);
  await hasta("misma cuenta: la casa oye a la caseta", async () => (await volumen(propia)) > 0.01);
  // Cada quien entra solo con el perfil que le toca, aunque la cuenta tenga otro.
  const suLado = async (r) => (r.j?.pase ? JSON.parse(Buffer.from(r.j.pase.split(".")[1], "base64url")).sub : r.c);
  ok((await suLado(await pedir("01", { llamada: propiaId }))) === "caseta" && (await suLado(await pedir("01", { llamada: propiaId }, { ins: "09" }))) === "casa", "misma cuenta: el lado lo da el perfil que usa el equipo");
  ok((await suLado(await pedir("01", { llamada: propiaId }, { ins: "08" }))) !== "caseta", "con el perfil de vigilante de otro condominio no entra como caseta");
  ok((await suLado(await pedir("03", { llamada: propiaId }, { ins: "01" }))) === 409, "con el perfil de otra persona no entra");
  await boton(propia, "Autorizar").click();
  await hasta("misma cuenta: la caseta ve AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).isVisible());
  await caseta.waitForTimeout(3000);
  ok(await voz(caseta, "hablando")(), "misma cuenta: siguen hablando");
  await boton(caseta, "Colgar").click();
  await hasta("si cuelga la caseta, la casa también termina", async () => !(await propia.locator("[data-voz]").count()));
  ok(await caseta.getByText("AUTORIZADO", { exact: true }).isVisible(), "colgar no quita la autorización");

  // Desde la pantalla de la llamada, que se actualiza al responder, y luego la casa cierra la página.
  await propia.waitForTimeout(4000);
  const otraId = await llamar(caseta, CON, "Desde Su Pantalla", "110");
  await propia.goto(`${CON}/residente/interfon/${otraId}`);
  await propia.waitForTimeout(700);
  await boton(propia, "Contestar y hablar").click();
  await hasta("en su pantalla: hablan", voz(caseta, "hablando"));
  await boton(propia, "Autorizar").click();
  await hasta("en su pantalla: la caseta ve AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).isVisible());
  await propia.waitForTimeout(6000);
  ok((await voz(caseta, "hablando")()) && (await voz(propia, "hablando")()), "en su pantalla: siguen hablando");
  await propia.goto("about:blank");
  await hasta("si la casa cierra la página, la caseta termina", voz(caseta, "fin"), 20);

  // La app 0.3.0 cuelga sola en cuanto autoriza: la caseta no se queda esperándola.
  await propia.goto(CON + "/residente");
  await propia.waitForTimeout(4000);
  const vieja = await llamar(caseta, CON, "App Anterior", "110");
  await hasta("app anterior: suena", () => boton(propia, "Contestar y hablar").isVisible(), 12);
  await propia.waitForTimeout(700);
  await boton(propia, "Contestar y hablar").click();
  await hasta("app anterior: hablan", voz(caseta, "hablando"));
  ok((await propia.evaluate(async (llamada) => (await fetch("/api/interfon/responder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ llamada, autoriza: true }) })).json(), vieja)).estado === "autorizada", "app anterior: autoriza");
  await propia.goto("about:blank");
  await hasta("app anterior: la caseta ve AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).isVisible());
  await hasta("app anterior: y su voz termina", voz(caseta, "fin"), 20);

  // No autorizar sigue cortando la voz.
  await propia.goto(CON + "/residente");
  await propia.waitForTimeout(4000);
  const negada = await llamar(caseta, CON, "Sin Permiso", "110");
  await hasta("no autorizar: suena", () => boton(propia, "Contestar y hablar").isVisible(), 12);
  await propia.waitForTimeout(700);
  await boton(propia, "Contestar y hablar").click();
  await hasta("no autorizar: hablan", voz(caseta, "hablando"));
  await boton(propia, "No autorizar").click();
  await hasta("no autorizar: la caseta lo ve y la voz se corta", async () => (await caseta.getByText("NO AUTORIZADO", { exact: true }).isVisible()) && !(await caseta.locator("[data-voz]").count()) && !(await propia.locator("[data-voz]").count()));
  await hasta("no autorizar: también en el servicio de voz", async () => !(await salas.listRooms([`interfon-${negada}`])).length);

  // Hablan, nadie decide y se acaba el tiempo. La regla de esta casa deja registrar si «nadie contesta»: aquí no debe aplicar.
  const base = (sql) => execFileSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-c", sql]);
  base("insert into public.interfon_reglas_casa (condominio_id, unidad, motivo, regla, puesta_por) values ('a0000000-0000-0000-0000-000000000001', '104', 'visita', 'vigilante', '00000000-0000-0000-0000-000000000002')");
  await ana.waitForTimeout(4000);
  const cuatro = await llamar(caseta, CON, "Cuarta Persona");
  await hasta("hablar sin decidir: suena", () => boton(ana, "Contestar y hablar").isVisible(), 12);
  await ana.waitForTimeout(700);
  await boton(ana, "Contestar y hablar").click();
  await hasta("hablar sin decidir: hablan", voz(caseta, "hablando"));
  base(`update public.interfon_llamadas set expira_en = now() - interval '1 second' where id = '${cuatro}'`);
  await hasta("la caseta lee que contestó sin decidir", () => caseta.getByText("Contestó sin decidir", { exact: true }).isVisible());
  ok(await caseta.getByText("No dejes pasar, aunque te lo hayan dicho al hablar.").isVisible(), "y que no deje pasar");
  ok(!(await caseta.getByText("Nadie contestó").count()) && !(await caseta.getByText("Dejar pasar y registrar").count()), "sin «Nadie contestó» ni la regla de la casa");
  await caseta.screenshot({ path: `${FOTOS}/5-caseta-sin-decidir.png` });
  await ana.goto(`${CON}/residente/interfon/${cuatro}`);
  await hasta("la casa todavía puede decidir unos minutos", () => boton(ana, "Autorizar").isVisible());
  base(`update public.interfon_llamadas set expira_en = now() - interval '6 minutes' where id = '${cuatro}'`);
  await ana.reload();
  await hasta("después, la casa ve que faltó decidir", () => ana.getByText("Nadie tocó Autorizar ni No autorizar", { exact: true }).isVisible());
  ok(!(await ana.getByText("Llamada perdida").count()), "y no «Llamada perdida»");
  await caseta.goto(`${CON}/vigilante/sin-qr?sin_respuesta=${cuatro}`);
  ok(!(await caseta.getByText("no contestó").count()), "el registro no abre con esa llamada");
  await caseta.goto(`${CON}/vigilante/interfon/llamada/${cuatro}`);
  await boton(caseta, "Volver a llamar").click();
  await ana.goto(CON + "/residente");
  await hasta("volver a llamar suena otra vez", () => boton(ana, "Contestar y hablar").isVisible(), 20);
  await ana.waitForTimeout(700);
  await boton(ana, "No autorizar").click();
  await hasta("y la casa ya puede decidir", () => caseta.getByText("NO AUTORIZADO", { exact: true }).isVisible());

  // Nadie contesta: eso sí es una llamada perdida.
  await ana.goto(CON + "/residente");
  await ana.waitForTimeout(4000);
  const cinco = await llamar(caseta, CON, "Quinta Persona");
  base(`update public.interfon_llamadas set expira_en = now() - interval '6 minutes' where id = '${cinco}'`);
  await ana.goto(`${CON}/residente/interfon/${cinco}`);
  await hasta("si nadie contestó, la casa sigue viendo «Llamada perdida»", () => ana.getByText("Llamada perdida", { exact: true }).isVisible());

  // Con las llaves puestas, pero con la voz apagada en ese condominio: solo botones.
  base("update public.condominios set modulos = modulos - 'interfon_voz' where id = 'a0000000-0000-0000-0000-000000000001'");
  await ana.goto(CON + "/residente");
  await ana.waitForTimeout(4000);
  const seis = await llamar(caseta, CON, "Sexta Persona");
  await hasta("voz apagada en el condominio: la llamada llega con botones", () => boton(ana, "Autorizar").isVisible(), 12);
  ok(!(await boton(ana, "Contestar y hablar").count()), "voz apagada en el condominio: no aparece el botón de voz");
  ok((await pedir("02", { llamada: seis, contestar: true })).c === 404 && (await pedir("01", { llamada: seis })).c === 404, "voz apagada en el condominio: la ruta no da pase a nadie");
  await ana.waitForTimeout(700);
  await boton(ana, "Autorizar").click();
  await hasta("voz apagada en el condominio: los botones funcionan igual", () => caseta.getByText("AUTORIZADO", { exact: true }).isVisible());
  base("update public.condominios set modulos = modulos || '{\"interfon_voz\":true}' where id = 'a0000000-0000-0000-0000-000000000001'");

  // La app para celular: la misma página, con lo que la app le ofrece (CasetaPlugin.java). Esta cuenta tiene además dos navegadores
  // con avisos: uno en el mismo celular que la app y otro en otro equipo.
  const leer = (sql) => execFileSync("psql", ["-X", "-q", "-A", "-t", "-c", sql], { encoding: "utf8" }).trim();
  const quien = "00000000-0000-0000-0000-000000000005", registros = () => leer(`select string_agg(registro, ',' order by registro) from public.celulares_app where user_id = '${quien}'`);
  const huella = createHash("sha256").update(`${quien}|Modelo X`).digest("base64url");
  base(`insert into public.suscripciones_push (user_id, endpoint, p256dh, auth, aparato) values ('${quien}', 'https://127.0.0.1:9/mismo', 'x', 'x', '${huella}'), ('${quien}', 'https://127.0.0.1:9/otro', 'x', 'x', null)`);
  // Uno donde ya la desinstalaron y otro con una clave que no sirve para cifrar.
  base(`insert into public.celulares_app (user_id, registro, p256dh, auth) values ('${quien}', 'registro-desinstalado', '${llaves.p256dh}', '${llaves.auth}'), ('${quien}', 'registro-sin-clave-buena', 'BA${"x".repeat(85)}', '${llaves.auth}')`);
  const app = await persona("05");
  await app.context().addInitScript((llaves) => {
    window.calladas = [];
    window.Capacitor = { Plugins: { Caseta: {
      estado: async () => ({ avisos: true, timbre: false }),
      registrar: async () => (sessionStorage.setItem("registros", 1 + Number(sessionStorage.getItem("registros"))), { registro: "registro-de-la-app", modelo: "Modelo X", ...llaves }),
      olvidar: async () => sessionStorage.setItem("olvidado", "1"),
      callar: async ({ llamada }) => void window.calladas.push(llamada),
      ajustes: async () => void (window.ajustes = true),
    } } };
  }, llaves);
  await app.goto(CON + "/residente");
  await hasta("app: pide los permisos que faltan", () => boton(app, "Dar permisos").isVisible());
  ok(await app.getByText("Tus avisos pasan cifrados por Google, que no puede leerlos.").isVisible(), "app: la tarjeta dice por dónde pasan los avisos");
  ok((await app.getByRole("region").getByRole("link", { name: "Aviso de privacidad" }).getAttribute("href")) === "/privacidad", "app: y lleva al Aviso de privacidad");
  // En las demás páginas tampoco se registra solo, ni al volver a la app.
  await app.goto(CON + "/residente/interfon");
  await hasta("app: el chat de la caseta avisa que faltan los avisos", () => app.getByRole("link", { name: /Activa los avisos de llamadas/ }).isVisible());
  await app.goto(CON + "/residente/interfon/llamadas");
  await hasta("app: donde se prueba el aviso, primero hay que activarlos", () => boton(app, "Activar avisos en este celular").isVisible());
  ok(!(await boton(app, "Probar el aviso de la caseta").count()), "app: sin activarlos no hay nada que probar");
  await app.goto(CON + "/residente");
  await boton(app, "Dar permisos").waitFor();
  await app.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await app.waitForTimeout(1500);
  ok((await app.evaluate(() => sessionStorage.getItem("registros"))) === null && !registros().includes("registro-de-la-app"), "app: antes de tocar la tarjeta, Firebase no sabe del celular");
  ok(!(await app.getByText("Instala Condomia").count()), "app: no invita a instalar lo que ya está instalado");
  await app.screenshot({ path: `${FOTOS}/6-app-permisos.png` });
  await boton(app, "Dar permisos").click();
  await hasta("app: y abre los ajustes del timbre", () => app.evaluate(() => window.ajustes === true));
  await hasta("app: al tocarla, el celular queda registrado con la cuenta", async () => registros().includes("registro-de-la-app"));
  ok(leer("select aparato from public.celulares_app where registro = 'registro-de-la-app'") === huella, "app: sin guardar el modelo, solo su huella");
  await caseta.goto(CON + "/vigilante/interfon");
  const siete = await llamar(caseta, CON, "Llega a la App", "107");
  await hasta("app: la llamada sale hacia el celular", async () => avisos.some((m) => m.message.fid === "registro-de-la-app" && m.message.data.llamada === siete));
  const { message: aviso } = avisos.find((m) => m.message.fid === "registro-de-la-app" && m.message.data.llamada === siete) ?? { message: { data: {}, android: {} } };
  const segundos = Number(aviso.data.segundos);
  ok(aviso.android.priority === "HIGH" && aviso.android.ttl === `${segundos}s` && segundos > 20 && segundos <= 60, "app: urgente, y caduca con la llamada", JSON.stringify(aviso));
  ok(aviso.data.voz === "1" && aviso.data.intento === "1" && Object.values(aviso.data).every((v) => typeof v === "string"), "app: con los datos que espera", JSON.stringify(aviso));
  await hasta("app: con Condomia abierta también sale la hoja", () => boton(app, "No autorizar").isVisible(), 12);
  await app.waitForTimeout(700);
  ok((await app.evaluate(() => window.timbres)) === 0, "app: la página no pone otro timbre encima");
  await hasta("app: se borra el registro de donde ya la desinstalaron", async () => !registros().includes("registro-desinstalado"));
  ok(!avisos.some((m) => m.message.fid === "registro-sin-clave-buena") && readFileSync("resultados/condomia.txt", "utf8").includes("no se pudo cifrar un aviso y no se mandó"), "app: si no se puede cifrar, no se manda nada a Google");
  base("delete from public.celulares_app where registro = 'registro-sin-clave-buena'");
  await hasta("app: al navegador del mismo celular no se le avisa, al otro equipo sí", async () => {
    const linea = readFileSync("resultados/condomia.txt", "utf8").split("\n").find((l) => l.includes("avisos de llamada") && l.includes("app aceptado"));
    return !!linea && linea.includes('"127.0.0.1:9 sin respuesta":1');
  });
  await boton(app, "No autorizar").click();
  await hasta("app: al responder en la página se calla el celular", () => app.evaluate((id) => window.calladas.includes(id), siete));
  await hasta("app: y la caseta ve la respuesta", () => caseta.getByText("NO AUTORIZADO", { exact: true }).isVisible());
  base("update public.condominios set modulos = modulos - 'interfon_voz' where id = 'a0000000-0000-0000-0000-000000000001'");
  const ocho = await llamar(caseta, CON, "Llega sin Voz", "107");
  await hasta("app: con la voz apagada en el condominio, la app no la ofrece", async () => avisos.some((m) => m.message.data.llamada === ocho && m.message.data.voz === "0"));
  await boton(caseta, "Cancelar la llamada").click();
  base("update public.condominios set modulos = modulos || '{\"interfon_voz\":true}' where id = 'a0000000-0000-0000-0000-000000000001'");

  base(`insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url) values ('${quien}', 'a0000000-0000-0000-0000-000000000001', 'Llegó un paquete', 'Está en la caseta', '/residente/visitas')`);
  await fetch(CON + "/api/push/despachar", { method: "POST" });
  await hasta("app: los demás avisos también llegan, sin ser llamadas", async () => avisos.some((m) => m.message.data.titulo === "Llegó un paquete" && m.message.data.url === "/residente/visitas" && !m.message.data.llamada));
  await app.goto(CON + "/residente/interfon/llamadas");
  await boton(app, "Probar el aviso de la caseta").click();
  await hasta("app: la prueba primero revisa el registro sin sonar", async () => avisos.some((m) => m.validate_only && m.message.data.prueba === "1"));
  await hasta("app: y dice que cierres la app", () => app.getByText("va a sonar en unos 15 segundos").isVisible());
  await app.screenshot({ path: `${FOTOS}/7-app-prueba.png` });
  await hasta("app: después suena de verdad", async () => avisos.some((m) => !m.validate_only && m.message.data.prueba === "1"), 25);
  // Un comunicado larguísimo: se recorta para que quepa cifrado; completo está en Condomia.
  base(`insert into public.notificaciones (user_id, condominio_id, titulo, cuerpo, url) values ('${quien}', 'a0000000-0000-0000-0000-000000000001', 'Tu unidad 107 tiene saldo', repeat('ñ"', 3000), '/residente/perfil')`);
  await fetch(CON + "/api/push/despachar", { method: "POST" });
  await hasta("app: un aviso muy largo llega recortado", async () => avisos.some((m) => m.message.data.titulo === "Tu unidad 107 tiene saldo" && m.message.data.cuerpo.endsWith("…")));
  const crudos = avisos.map((m) => JSON.parse(m.crudo).message);
  ok(crudos.length > 4 && crudos.every((m) => Object.keys(m).sort().join() === "android,data,fid" && Object.keys(m.data).join() === "cifrado" && Object.keys(m.android).sort().join() === "priority,ttl"), "cifrado: a Google solo le llegan el registro, el aviso cerrado, la urgencia y la caducidad", JSON.stringify(crudos.at(-1)).slice(0, 200));
  ok(new Set(crudos.map((m) => m.data.cifrado.length)).size === 1, "cifrado: todos los avisos pesan lo mismo");
  ok(new Set(crudos.map((m) => m.data.cifrado)).size === crudos.length, "cifrado: ninguno se repite");
  const textos = ["Llega a la App", "Llegó un paquete", "Está en la caseta", "Tu unidad 107", siete];
  const bitacora = readFileSync("resultados/condomia.txt", "utf8");
  ok(!avisos.some((m) => textos.some((t) => m.crudo.includes(t))), "cifrado: ningún texto viaja legible");
  ok(!textos.some((t) => bitacora.includes(t)) && !bitacora.includes(llaves.auth), "cifrado: ni queda en los registros del servidor");
  await app.goto(CON + "/seleccionar-condominio?cambiar=1");
  await boton(app, "Cerrar sesión").click();
  await hasta("app: al cerrar la sesión deja de recibir avisos", async () => registros() === "");
  await hasta("app: y le pide a la app que borre su identificador en Firebase", () => app.evaluate(() => sessionStorage.getItem("olvidado") === "1" && localStorage.getItem("app:avisos-por-google") === null));
  // Lo que la app no pudo borrar lo termina la tarea diaria. Quien elimina su cuenta no tiene que traer el celular.
  const porOlvidar = () => leer("select coalesce(string_agg(registro, ',' order by registro), '') from public.celulares_app_por_olvidar");
  ok(porOlvidar() === "registro-de-la-app", "olvidar: al cerrar la sesión queda apuntado", porOlvidar());
  base(`insert into auth.users (id) values ('00000000-0000-0000-0000-000000000077');
    insert into public.celulares_app (user_id, registro, p256dh, auth) values ('00000000-0000-0000-0000-000000000077', 'registro-de-quien-se-fue', '${llaves.p256dh}', '${llaves.auth}');
    delete from auth.users where id = '00000000-0000-0000-0000-000000000077';
    insert into public.celulares_app_por_olvidar (registro) values ('registro-que-falla'), ('registro-ya-borrado')`);
  const retencion = (secreto) => fetch(CON + "/api/cron/retencion", { headers: { authorization: `Bearer ${secreto}` } });
  ok((await retencion("otro")).status === 401 && !borrados.length, "olvidar: sin el secreto no se borra nada");
  const hecho = await (await retencion(process.env.CRON_SECRET)).json();
  ok(hecho.celulares === 3 && borrados.slice().sort().join() === "registro-de-la-app,registro-de-quien-se-fue,registro-que-falla,registro-ya-borrado", "olvidar: la tarea diaria los borra en Firebase, también el de una cuenta eliminada", JSON.stringify([hecho, borrados]));
  ok(porOlvidar() === "registro-que-falla", "olvidar: el que falla se queda para el día siguiente", porOlvidar());
  ok(!/registro-(de|que|ya)/.test(readFileSync("resultados/condomia.txt", "utf8")), "olvidar: ningún identificador queda en los registros del servidor");

  const [caseta2, ana2] = await Promise.all([persona("01", SIN), persona("02", SIN)]);
  await ana2.goto(SIN + "/residente");
  const tres = await llamar(caseta2, SIN, "Tercera Persona");
  await hasta("sin las llaves de voz: la llamada llega como siempre", () => boton(ana2, "Autorizar").isVisible(), 12);
  ok(!(await boton(ana2, "Contestar y hablar").count()), "sin las llaves no aparece el botón de voz");
  ok((await pedir("02", { llamada: tres, contestar: true }, { base: SIN })).c === 404, "ni responde la ruta de voz");
  await ana2.waitForTimeout(700);
  await boton(ana2, "No autorizar").click();
  await hasta("y los botones funcionan igual", () => caseta2.getByText("NO AUTORIZADO", { exact: true }).isVisible());
} catch (e) {
  mal++;
  console.log("FALLA", e);
} finally {
  await Promise.all(navegadores.map((n) => n.close().catch(() => null)));
  google.close();
}
console.log(`${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
