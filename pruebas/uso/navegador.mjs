// Qué sale del navegador hacia PostHog, con capturas en ./resultados. Usa Chrome (o el que diga la variable CHROMIUM).
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { conApp, CONDOMINIO, galletas, LLAVES, SITIO, supabase } from "./comun.mjs";

let fallas = 0;
const revisa = (nombre, bien, extra = "") => { console.log(`${bien ? "ok  " : "FALLA"} ${nombre}${bien ? "" : ` ${extra}`}`); if (!bien) fallas++; };
const FOTOS = process.env.FOTOS ?? "resultados";
mkdirSync(FOTOS, { recursive: true });
// Alto de sobra para que la captura salga entera, sin las barras fijas a la mitad.
const PC = { viewport: { width: 1366, height: 1300 } }, CEL = { viewport: { width: 390, height: 1720 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const base = await supabase();
const nav = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ["--no-sandbox", "--headless=new"] } : { channel: "chrome" });

async function abrir(persona, opciones, antes) {
  const ctx = await nav.newContext(opciones);
  await ctx.addCookies(Object.entries(galletas(persona)).map(([name, value]) => ({ name, value, url: SITIO })));
  if (antes) await ctx.addInitScript(antes);
  const salidas = [], ajenas = [];
  await ctx.route((u) => u.hostname !== "127.0.0.1", (r) => {
    const q = r.request();
    if (!q.url().includes("posthog.com")) { ajenas.push(q.url()); return r.abort(); }
    if (q.method() === "POST") salidas.push({ url: q.url(), cabeceras: q.headers(), cuerpo: q.postDataJSON() });
    return r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: "{}" });
  });
  return { ctx, pag: await ctx.newPage(), salidas };
}
const espera = (ms) => new Promise((s) => setTimeout(s, ms));

await conApp(LLAVES, async () => {
  const r = await abrir("residente", CEL);
  await r.pag.goto(`${SITIO}/residente`); await espera(800);
  await r.pag.locator('nav a[href="/residente/visitas"]').first().click(); await r.pag.waitForURL("**/residente/visitas"); await espera(800);
  await r.pag.goto(`${SITIO}/residente/recibo/R-2026-00053?casa=53`); await espera(800);
  const [uno] = r.salidas;
  revisa("un aviso por pantalla abierta", r.salidas.length === 3, `${r.salidas.length}`);
  revisa("solo salen estos datos", JSON.stringify(uno?.cuerpo) === JSON.stringify({ api_key: "phc_publica", event: "pantalla_vista", distinct_id: uno?.cuerpo.distinct_id, properties: { $process_person_profile: false, $geoip_disable: true, condominio: CONDOMINIO, grupo: "residentes", pantalla: "/residente", medio: "celular" } }), JSON.stringify(uno?.cuerpo));
  revisa("el folio y la casa de la dirección no salen", r.salidas[2]?.cuerpo.properties.pantalla === "/residente/recibo/:x" && !JSON.stringify(r.salidas).match(/00053|casa=/));
  revisa("sin cookies ni dirección de origen", r.salidas.every((x) => !x.cabeceras.cookie && !x.cabeceras.referer));
  revisa("mismo número al azar para el aparato", new Set(r.salidas.map((x) => x.cuerpo.distinct_id)).size === 1 && /^[0-9a-f-]{36}$/.test(uno?.cuerpo.distinct_id));
  await r.ctx.close();

  const no = await abrir("residente", CEL, () => Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true }));
  await no.pag.goto(`${SITIO}/residente`); await espera(800);
  revisa("quien pide no ser rastreado no se registra", no.salidas.length === 0);
  await no.ctx.close();

  for (const [nombre, op] of [["pc", PC], ["celular", CEL], ["celular-oscuro", { ...CEL, colorScheme: "dark" }]]) {
    const p = await abrir("presidente", op);
    await p.pag.goto(`${SITIO}/admin/uso`); await espera(600);
    await p.pag.screenshot({ path: `${FOTOS}/uso-${nombre}.png` });
    await p.pag.getByText("Residentes", { exact: true }).locator("visible=true").last().click();
    await p.pag.getByText("Qué se registra y qué no").click(); await espera(300);
    revisa(`${nombre}: el grupo se despliega`, await p.pag.getByText("Avisar un pago").isVisible());
    revisa(`${nombre}: no se sale de la pantalla`, await p.pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.pag.screenshot({ path: `${FOTOS}/uso-${nombre}-abierto.png` });
    await p.ctx.close();
  }
});
await nav.close();
base.close();
process.exit(fallas ? 1 : 0);
