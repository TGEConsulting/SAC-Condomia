// La casa llama a la caseta, en navegadores de verdad y contra un LiveKit local. Necesita lo mismo que hablar.mjs; ver correr.sh.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import http from "node:http";
import ece from "http_ece";

const CON = "http://localhost:3100", FOTOS = process.env.FOTOS ?? "resultados", C = "a0000000-0000-0000-0000-000000000001", VOZ = "/tmp/voz-simulada.wav";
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
function cookies(n, ins) {
  const sub = `00000000-0000-0000-0000-0000000000${n}`, exp = Math.floor(Date.now() / 1000) + 86400;
  const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, exp, role: "authenticated", aud: "authenticated" })}.${b64("x")}`;
  const sesion = { access_token, refresh_token: "x", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id: sub, email: "persona@ejemplo.test", aud: "authenticated", app_metadata: {}, user_metadata: {} } };
  return [{ name: "sb-localhost-auth-token", value: "base64-" + b64(sesion), url: CON }, { name: "inscripcion_activa", value: `b0000000-0000-0000-0000-0000000000${ins}`, url: CON }];
}
const navegadores = [];
async function persona(n, ins = n) {
  const args = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", ...(existsSync(VOZ) ? [`--use-file-for-fake-audio-capture=${VOZ}`] : [])];
  // CHROME: otro navegador, para correrla donde no está Google Chrome.
  const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox", ...args] } : { channel: "chrome", args });
  navegadores.push(nav);
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es-MX" });
  await ctx.addCookies(cookies(n, ins));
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
const base = (sql) => execFileSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" }).trim();
const voz = (p, fase) => () => p.locator(`[data-voz="${fase}"]`).isVisible();
const boton = (p, name) => p.getByRole("button", { name, exact: true });
const texto = (p, t) => () => p.getByText(t).first().isVisible();
const foto = (p, n) => p.screenshot({ path: `${FOTOS}/${n}.png` });
const como = (n, sql) => base(`begin; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000${n}', true); ${sql}; commit;`).split("\n").pop();
/** Una llamada de la caseta que terminó hace `min` minutos. */
function llamada(quien, { casa = "104", min = 2, motivo = "visita", estado = "sin_respuesta" } = {}) {
  const id = como("01", `select public.interfon_llamar('${C}', '${casa}', '${quien}', '${motivo}')`);
  if (estado === "no_autorizada") como("02", `select public.interfon_responder('${id}', false)`);
  base(`update public.interfon_llamadas set creado_en = now() - interval '${min} minutes 40 seconds', expira_en = now() - interval '${min} minutes', estado = '${estado}'${estado === "no_autorizada" ? `, respondida_en = now() - interval '${min} minutes'` : ""} where id = '${id}'`);
  return id;
}
const ultima = (l) => base(`select id from public.interfon_devoluciones where llamada_id = '${l}' order by creado_en desc limit 1`);
const pedir = async (n, id, ins = n) => (await fetch(CON + "/api/interfon/voz", { method: "POST", redirect: "manual", headers: { "content-type": "application/json", origin: CON, cookie: cookies(n, ins).map((c) => `${c.name}=${c.value}`).join("; ") }, body: JSON.stringify({ casaLlama: id }) })).status;
// Hace de Google, como en hablar.mjs: guarda lo que leería la app de Condomia en el celular de la caseta.
const celular = createECDH("prime256v1"), avisos = [];
const llaves = { p256dh: celular.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
const google = http.createServer(async (q, r) => {
  let cuerpo = "";
  for await (const c of q) cuerpo += c;
  if (q.url.endsWith("/messages:send")) avisos.push(JSON.parse(ece.decrypt(Buffer.from(JSON.parse(cuerpo).message.data.cifrado, "base64url"), { version: "aes128gcm", privateKey: celular, authSecret: llaves.auth }).toString()));
  r.writeHead(200, { "content-type": "application/json" });
  r.end(JSON.stringify({ access_token: "permiso", expires_in: 3600, name: "ok" }));
}).listen(54322, "127.0.0.1");
const LLAMAR = "Llamar a la caseta";

try {
  base(`insert into public.inscripciones (id, user_id, condominio_id, rol) values ('b0000000-0000-0000-0000-000000000016', '00000000-0000-0000-0000-000000000006', '${C}', 'vigilante') on conflict do nothing; delete from public.interfon_reglas_casa; update public.condominios set modulos = modulos || '{"interfon_voz":true,"visitas":true,"paqueteria":true}' where id = '${C}'`);
  const [caseta, turno2, ana, luis, admin] = await Promise.all([persona("01"), persona("06", "16"), persona("02"), persona("03"), persona("04")]);

  // Nadie contestó. El vigilante está a la mitad de otro registro.
  const uno = llamada("Marta Ejemplo");
  await Promise.all([caseta.goto(CON + "/vigilante/sin-qr"), turno2.goto(CON + "/vigilante"), ana.goto(`${CON}/residente/interfon/${uno}`)]);
  await caseta.locator('main input[name="visitante"]').fill("A medio registrar");
  await hasta("la casa ve el botón para llamar", () => boton(ana, LLAMAR).isVisible());
  ok((await boton(ana, "Autorizar").isVisible()) && !(await boton(ana, "Contestar y hablar").count()), "sigue pudiendo autorizar los primeros minutos, y ya no dice «Contestar»");
  await ana.waitForTimeout(1200); // los botones ya activos
  await foto(ana, "casa-1-boton");
  await boton(ana, LLAMAR).click();
  await hasta("la casa ve que está llamando", texto(ana, "Llamando a la caseta…"));
  await hasta("en la caseta aparece encima de lo que hacía", texto(caseta, "Te llama la casa 104"));
  await hasta("y en el otro equipo de la caseta", texto(turno2, "Te llama la casa 104"));
  await hasta("y suena", () => caseta.evaluate(() => window.timbres > 0));
  ok(await caseta.getByText("Marta Ejemplo · Visita").isVisible(), "dice por quién");
  await caseta.waitForTimeout(700);
  await Promise.all([foto(caseta, "caseta-1-suena"), foto(ana, "casa-2-llamando")]);
  await boton(caseta, "Contestar").click();
  await Promise.all([hasta("la caseta habla", voz(caseta, "hablando"), 25), hasta("la casa habla", voz(ana, "hablando"), 25)]);
  await hasta("el otro equipo deja de sonar", async () => !(await turno2.getByText("Te llama la casa 104").count()));
  ok(await caseta.getByText("No dejes pasar hasta que aquí diga AUTORIZADO").isVisible(), "hablar no autoriza");
  await Promise.all([foto(caseta, "caseta-2-habla"), foto(ana, "casa-3-habla")]);
  const du = ultima(uno);
  for (const [n, q, i] of [["03", "otra persona de la casa"], ["04", "la administración"], ["05", "otra casa"], ["06", "otro equipo de la caseta", "16"]]) ok((await pedir(n, du, i)) === 409, `${q} no entra a la conversación`);
  await boton(ana, "Autorizar").click();
  await hasta("la caseta ve AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).isVisible());
  await ana.waitForTimeout(2500);
  ok((await voz(caseta, "hablando")()) && (await voz(ana, "hablando")()), "y siguen hablando");
  ok(await caseta.getByRole("link", { name: "Registrar la entrada" }).isVisible(), "la caseta puede registrar la entrada");
  await Promise.all([foto(caseta, "caseta-3-autorizado"), foto(ana, "casa-4-autorizo")]);
  await boton(caseta, "Terminar la llamada").click();
  await hasta("al colgar la caseta, la casa deja de estar en línea", async () => !(await ana.locator("[data-voz]").count()));
  ok((await caseta.locator('main input[name="visitante"]').inputValue()) === "A medio registrar", "lo que el vigilante escribía sigue ahí");

  // La casa había dicho que no. Luis llama desde «Llamadas y avisos».
  const dos = llamada("Pedro Ejemplo", { min: 12, estado: "no_autorizada" });
  await Promise.all([luis.goto(CON + "/residente/interfon/llamadas"), ana.goto(CON + "/residente/interfon"), caseta.goto(`${CON}/vigilante/interfon/llamada/${dos}`)]);
  await hasta("el chat también ofrece llamar", () => boton(ana, LLAMAR).isVisible());
  await foto(ana, "casa-5-chat");
  await boton(luis, LLAMAR).click();
  await luis.waitForURL(/\/residente\/interfon\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await hasta("un no: la caseta lee que había dicho que no", texto(caseta, "Dijo que no."));
  await caseta.waitForTimeout(700);
  await boton(caseta, "Contestar").click();
  await hasta("un no: la casa habla", voz(luis, "hablando"), 25);
  ok((await luis.getByText("Tu casa había dicho que no.").isVisible()) && (await boton(luis, "Dejar en no").isVisible()), "un no: puede dejarlo así o cambiarlo");
  await foto(luis, "casa-6-cambiar-no");
  await boton(luis, "Autorizar").click();
  await hasta("un no: ahora está AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).first().isVisible());
  ok(await caseta.getByText("Antes había dicho que no.").isVisible(), "un no: y se ve que antes era no");
  await boton(caseta, "Terminar la llamada").click();
  await hasta("un no: la pantalla de la llamada se pone al día", texto(caseta, "había dicho que no."));
  ok(await caseta.getByRole("heading", { name: "La casa te llamó" }).isVisible(), "un no: con las veces que llamó la casa");
  await admin.goto(CON + "/admin/interfon");
  ok((await admin.getByText(/Antes dijo que no .* Ana Ejemplo/).count()) > 0 && (await admin.getByText(/La casa llamó a la caseta .*\(Luis Ejemplo\): contestada por Vigilante Uno/).count()) > 0, "la administración ve quién dijo que no, quién llamó y quién contestó");

  // La casa cuelga antes de decidir y después decide.
  const tres = llamada("Tercera Ejemplo", { min: 8 });
  await ana.goto(`${CON}/residente/interfon/${tres}`);
  await boton(ana, LLAMAR).click();
  await hasta("colgar antes: suena", () => boton(caseta, "Contestar").isEnabled());
  await caseta.waitForTimeout(700);
  await boton(caseta, "Contestar").click();
  await hasta("colgar antes: hablan", voz(ana, "hablando"), 25);
  await boton(caseta, "Terminar la llamada").click();
  await hasta("colgar antes: a la casa le falta decidir", texto(ana, "La caseta colgó. Falta autorizar o no."));
  await boton(ana, "No autorizar").click();
  await hasta("colgar antes: y todavía puede", texto(ana, "Entrada no autorizada"));
  ok(base(`select estado from public.interfon_llamadas where id = '${tres}'`) === "no_autorizada", "colgar antes: queda guardado");

  // Nadie contesta en la caseta.
  await Promise.all([caseta.goto("about:blank"), turno2.goto("about:blank")]);
  const cuatro = llamada("Cuarta Ejemplo", { min: 6, motivo: "entrega" });
  await ana.goto(`${CON}/residente/interfon/${cuatro}`);
  await boton(ana, LLAMAR).click();
  await hasta("sin contestar: está llamando", texto(ana, "Llamando a la caseta…"));
  base(`update public.interfon_devoluciones set expira_en = now() - interval '1 second' where id = '${ultima(cuatro)}'`);
  await hasta("sin contestar: la casa sabe que nadie contestó y puede escribir", texto(ana, "La caseta no contestó. Escríbele aquí abajo"));
  ok((await boton(ana, "Volver a llamar a la caseta").isVisible()) && (await ana.getByText("2 veces más").isVisible()), "sin contestar: y cuántas veces más puede llamar");
  await foto(ana, "casa-7-no-contesto");
  await turno2.goto(CON + "/vigilante/interfon?ver=llamadas");
  await hasta("sin contestar: quien entra de turno lo ve", texto(turno2, "Te llamó y nadie contestó"));
  await foto(turno2, "caseta-4-perdida");
  await boton(ana, "Volver a llamar a la caseta").click();
  await hasta("ya se fue: suena", () => boton(turno2, "Ya se fue").isEnabled());
  await turno2.waitForTimeout(700);
  await boton(turno2, "Ya se fue").click();
  await hasta("ya se fue: la casa lo lee sin hablar", texto(ana, "La caseta avisa que el repartidor ya se fue."));

  // La caseta ya está en otra llamada: se le avisa sin sonar.
  await Promise.all([caseta.goto(CON + "/vigilante/interfon?llamar=1"), turno2.goto("about:blank"), luis.goto(CON + "/residente")]);
  const cinco = llamada("Quinta Ejemplo", { min: 6 });
  await caseta.getByLabel("Número de casa").fill("107");
  await caseta.getByLabel("Quién llega").fill("Sexta Ejemplo");
  await caseta.getByRole("button", { name: "Llamar a la casa" }).click();
  await caseta.waitForURL(/\/llamada\//, { timeout: 20000 });
  const antes = await caseta.evaluate(() => window.timbres);
  await ana.goto(`${CON}/residente/interfon/${cinco}`);
  await boton(ana, LLAMAR).click();
  await hasta("ocupada: se le avisa arriba", texto(caseta, "También te llama la casa 104."));
  ok(!(await boton(caseta, "Contestar").count()) && (await caseta.evaluate(() => window.timbres)) === antes, "ocupada: sin sonar ni tapar la llamada");
  await foto(caseta, "caseta-5-ocupada");
  await boton(caseta, "Cancelar la llamada").click();
  await hasta("ocupada: al terminar ya puede contestar", () => boton(caseta, "Contestar").isVisible());
  await caseta.waitForTimeout(700);
  await boton(caseta, "No puedo contestar").click();
  await hasta("ocupada: la casa lo sabe", texto(ana, "La caseta no puede contestar ahora."));

  // Cuándo no sale
  const seis = llamada("Sexta Ejemplo", { min: 31 });
  await ana.goto(`${CON}/residente/interfon/${seis}`);
  await hasta("a los 31 minutos se ve la llamada perdida", texto(ana, "Llamada perdida"));
  ok(!(await boton(ana, LLAMAR).count()), "pero ya no hay botón");
  base(`update public.condominios set modulos = modulos - 'interfon_voz' where id = '${C}'`);
  await ana.goto(`${CON}/residente/interfon/${cinco}`);
  await hasta("sin voz: se ve la llamada", texto(ana, "Quinta Ejemplo"));
  ok(!(await ana.getByRole("button", { name: /llamar a la caseta/i }).count()), "sin la voz encendida en el condominio, tampoco");
  base(`update public.condominios set modulos = modulos || '{"interfon_voz":true}' where id = '${C}'`);

  // La caseta cancela su propia llamada.
  base("delete from public.interfon_llamadas");
  const llamaLaCaseta = async (quien) => {
    await caseta.goto(CON + "/vigilante/interfon?llamar=1");
    await caseta.getByLabel("Número de casa").fill("104");
    await caseta.getByLabel("Quién llega").fill(quien);
    await caseta.getByRole("button", { name: "Llamar a la casa" }).click();
    await caseta.waitForURL(/\/llamada\//, { timeout: 20000 });
  };
  await ana.goto(CON + "/residente");
  await llamaLaCaseta("Septima Ejemplo");
  await hasta("cancelada: a la casa le suena", texto(ana, "Septima Ejemplo"));
  await boton(caseta, "Cancelar la llamada").click();
  await hasta("cancelada: la caseta sabe que le pueden llamar", texto(caseta, "Si la casa 104 quiere hablar contigo, te puede llamar"));
  await hasta("cancelada: la casa lee que la caseta canceló", texto(ana, "La caseta canceló la llamada"));
  await hasta("cancelada: y se le ofrece llamar", () => ana.getByRole("link", { name: LLAMAR }).isVisible());
  await foto(ana, "casa-8-cancelada");
  await ana.getByRole("link", { name: LLAMAR }).click();
  await ana.waitForURL(/\/residente\/interfon\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await hasta("cancelada: en la llamada está el botón", () => boton(ana, LLAMAR).isVisible());
  await foto(ana, "casa-9-cancelada-boton");
  await luis.goto(CON + "/residente/interfon");
  await hasta("cancelada: otra persona de la casa lo ve en Caseta", texto(luis, "La caseta canceló la llamada."));
  await boton(ana, LLAMAR).click();
  await hasta("cancelada: suena en la caseta, con lo que pasó", texto(caseta, "Cancelaste la llamada."));
  await caseta.waitForTimeout(700);
  await foto(caseta, "caseta-6-cancelada");
  await boton(caseta, "Contestar").click();
  await Promise.all([hasta("cancelada: la caseta habla", voz(caseta, "hablando"), 25), hasta("cancelada: la casa habla", voz(ana, "hablando"), 25)]);
  await boton(ana, "Autorizar").click();
  await hasta("cancelada: la caseta ve AUTORIZADO", () => caseta.getByText("AUTORIZADO", { exact: true }).first().isVisible());
  ok(await caseta.getByRole("link", { name: "Registrar la entrada" }).first().isVisible(), "cancelada: y puede registrar la entrada");
  await boton(caseta, "Terminar la llamada").click();

  // Cancela para volver a llamar: la primera ya no se ofrece.
  await ana.goto(CON + "/residente/interfon");
  await llamaLaCaseta("Octava Ejemplo");
  await boton(caseta, "Cancelar la llamada").click();
  await hasta("vuelve a llamar: la primera quedó cancelada", texto(caseta, "Cancelaste esta llamada."));
  await llamaLaCaseta("Octava Ejemplo");
  como("02", `select public.interfon_responder((select id from public.interfon_llamadas order by creado_en desc limit 1), true)`);
  await luis.goto(CON + "/residente/interfon");
  await hasta("vuelve a llamar: se ve el chat", texto(luis, "La administración del condominio también puede leer"));
  ok(!(await boton(luis, LLAMAR).count()), "vuelve a llamar: si la segunda se autorizó, ya no se ofrece la primera");

  // La caseta dentro de la app de Android: el timbre lo pone el celular, y al contestar en la página se calla.
  await Promise.all([caseta.goto("about:blank"), turno2.goto("about:blank")]);
  for (const nueva of [true, false]) {
    const que = nueva ? "app de la caseta" : "app anterior de la caseta";
    const app = await persona("06", "16");
    await app.context().addInitScript(({ llaves, nueva }) => {
      window.calladas = [];
      if (location.host) localStorage.setItem("app:avisos-por-google", "1");
      window.Capacitor = { Plugins: { Caseta: {
        estado: async () => ({ avisos: true, timbre: true, ...(nueva ? { casa: true } : {}) }),
        registrar: async () => ({ registro: "registro-de-la-caseta", modelo: "Modelo X", ...llaves }),
        callar: async ({ llamada }) => void window.calladas.push(llamada),
      } } };
    }, { llaves, nueva });
    await app.goto(CON + "/vigilante");
    await hasta(`${que}: el celular queda registrado`, async () => base("select count(*) from public.celulares_app where registro = 'registro-de-la-caseta'") === "1");
    const l = llamada(`Novena ${nueva ? "Nueva" : "Anterior"}`, { min: 3 });
    await ana.goto(`${CON}/residente/interfon/${l}`);
    await boton(ana, LLAMAR).click();
    await hasta(`${que}: la llamada sale hacia el celular`, async () => avisos.some((a) => a.casa && a.casa === ultima(l)));
    const a = avisos.find((x) => x.casa === ultima(l)) ?? {};
    ok(a.url === `/vigilante/interfon/llamada/${l}?casa=${a.casa}` && Number(a.segundos) > 5 && Number(a.segundos) <= 60 && !a.llamada, `${que}: con los datos que espera`, JSON.stringify(a));
    await hasta(`${que}: también sale en la página`, () => boton(app, "No puedo contestar").isEnabled());
    await app.waitForTimeout(1500);
    const timbres = await app.evaluate(() => window.timbres);
    ok(nueva ? timbres === 0 : timbres > 0, nueva ? `${que}: la página no pone otro timbre encima` : `${que}: como no suena sola, suena la página`, timbres);
    await boton(app, "No puedo contestar").click();
    await hasta(`${que}: al atenderla se calla el celular`, () => app.evaluate((id) => window.calladas.includes(id), a.casa));
    await app.goto("about:blank");
  }
} catch (e) {
  mal++;
  console.log("FALLA", e);
} finally {
  google.close();
  await Promise.all(navegadores.map((n) => n.close().catch(() => null)));
}
console.log(`${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
