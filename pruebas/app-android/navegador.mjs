import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { conApp, galletas, ponerCelulares, PERSONAS, ponerModulos, SITIO, supabase, usuario } from "../uso/comun.mjs";

const { PARA, HUELLA, CAPTURAS, CHROMIUM } = process.env;
const MODELO = "Pixel 8";
const EQUIPOS = {
  android: { ua: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36", ancho: 390 },
  iphone: { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1", ancho: 390 },
  computadora: { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", ancho: 1100 },
};
let fallas = 0;
const revisar = (que, bien) => { console.log(`${bien ? "ok  " : "FALLA"} [${PARA}] ${que}`); if (!bien) fallas++; };

PERSONAS["residente superadministrador"] = { ...PERSONAS.residente, superadmin: true };
const servidor = await supabase();
ponerModulos({ interfon: true });
const nav = await chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=new"] });

/** `app`: versión de la app que contiene la página; `icono`: abierta desde la pantalla de inicio. */
async function abrir({ persona = "residente", equipo = "android", ruta = "/residente", app, icono, modelo = MODELO } = {}, ver) {
  const { ua, ancho } = EQUIPOS[equipo];
  const c = await nav.newContext({ userAgent: ua, viewport: { width: ancho, height: 844 }, deviceScaleFactor: 2, isMobile: equipo !== "computadora", hasTouch: equipo !== "computadora", acceptDownloads: true, locale: "es-MX" });
  await c.addCookies(Object.entries(galletas(persona)).map(([name, value]) => ({ name, value, url: SITIO })));
  await c.addInitScript(({ app, icono, modelo }) => {
    window.__abierto = 0;
    Object.defineProperty(navigator, "userAgentData", { get: () => (modelo ? { getHighEntropyValues: async () => ({ model: modelo }) } : undefined) });
    if (app !== undefined) window.Capacitor = { Plugins: { Caseta: { estado: async () => ({ avisos: true, timbre: true, ...(app ? { version: app } : {}) }), registrar: async () => ({}), actualizar: async () => { window.__abierto++; } } } };
    if (icono) { const real = window.matchMedia.bind(window); window.matchMedia = (q) => (q.includes("standalone") ? { ...real("all"), matches: true } : real(q)); }
  }, { app, icono, modelo });
  const p = await c.newPage();
  const paginas = [];
  c.on("page", (x) => paginas.push(x));
  await p.goto(SITIO + ruta, { waitUntil: "networkidle" });
  await p.waitForTimeout(700);
  try { await ver(p, paginas); } finally { await c.close(); }
}
const aviso = (p) => p.getByRole("heading", { name: "Descarga la app de Condomia para Android" });
const foto = async (p, nombre) => PARA === "todos" && p.screenshot({ path: `${CAPTURAS}/${nombre}.png` });

await conApp({}, async () => {
  if (PARA === "nadie") {
    await abrir({}, async (p) => revisar("no sale el aviso", !(await aviso(p).count())));
    await abrir({ ruta: "/residente/app" }, async (p) => revisar("la pantalla regresa al inicio", new URL(p.url()).pathname === "/residente"));
    return;
  }
  if (PARA === "prueba") {
    await abrir({}, async (p) => revisar("a un residente no le sale", !(await aviso(p).count())));
    await abrir({ ruta: "/residente/app" }, async (p) => revisar("un residente no abre la pantalla", new URL(p.url()).pathname === "/residente"));
    ponerCelulares([{ aparato: null }]);
    await abrir({ persona: "residente superadministrador" }, async (p) => revisar("al superadministrador sí, aunque ya tenga otra versión", (await aviso(p).count()) === 1));
    ponerCelulares([]);
    return;
  }

  for (const icono of [false, true]) {
    await abrir({ icono }, async (p, paginas) => {
      const donde = icono ? "desde el ícono" : "en Chrome";
      revisar(`Android ${donde}: sale el aviso`, (await aviso(p).count()) === 1);
      revisar(`Android ${donde}: no compite con el de instalar desde el navegador`, !(await p.getByText("Instala Condomia en tu teléfono").isVisible().catch(() => false)));
      if (!icono) await foto(p, "1-aviso");
      const antes = p.url();
      const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Descargar", exact: true }).click()]);
      const datos = readFileSync(await d.path());
      revisar(`Android ${donde}: descarga el archivo completo con su nombre`, createHash("sha256").update(datos).digest("hex") === HUELLA && d.suggestedFilename() === "Condomia.apk");
      await p.getByRole("heading", { name: "Ya se está descargando. Sigue instalarla" }).waitFor();
      revisar(`Android ${donde}: no cambia de página ni abre otra`, p.url() === antes && !paginas.length);
      if (!icono) {
        await foto(p, "2-pasos");
        await p.getByText("¿Tienes un Samsung y no te deja?").click();
        await p.getByText("vuelve a encenderlo").scrollIntoViewIfNeeded();
        await foto(p, "3-samsung");
      }
      await p.getByRole("button", { name: "Listo" }).click();
      revisar(`Android ${donde}: se cierra`, !(await p.getByText("Sigue instalarla").count()));
      await p.reload({ waitUntil: "networkidle" });
      await p.waitForTimeout(700);
      revisar(`Android ${donde}: no vuelve a salir al recargar`, !(await aviso(p).count()));
    });
  }
  const huella = (m) => createHash("sha256").update(`${usuario("residente")}|${m}`).digest("base64url");
  ponerCelulares([{ aparato: huella(MODELO) }]);
  await abrir({}, async (p) => revisar("no sale a quien ya usa la app en ese celular", !(await aviso(p).count())));
  ponerCelulares([{ aparato: huella("Galaxy A15") }]);
  await abrir({}, async (p) => revisar("sale si la app está en otro de sus celulares", (await aviso(p).count()) === 1));
  await abrir({ modelo: null }, async (p) => revisar("sin modelo, no insiste a quien ya la tiene", !(await aviso(p).count())));
  ponerCelulares([]);
  for (const equipo of ["iphone", "computadora"]) {
    await abrir({ equipo }, async (p) => revisar(`${equipo}: no sale el aviso`, !(await aviso(p).count())));
    await abrir({ equipo, ruta: "/residente/app" }, async (p) => {
      revisar(`${equipo}: la pantalla explica y no ofrece descargar`, !(await p.locator("a[download]").count()) && (await p.getByText(equipo === "iphone" ? "Esta app es solo para Android." : "Abre esta pantalla en tu celular Android.").count()) === 1);
      await foto(p, equipo === "iphone" ? "5-iphone" : "6-computadora");
    });
  }
  await abrir({ ruta: "/residente/app" }, async (p) => {
    revisar("la pantalla tiene el botón y los pasos", (await p.locator("a[download]").count()) === 1 && (await p.getByText("Permitir de esta fuente").count()) > 0);
    if (PARA === "todos") await p.screenshot({ path: `${CAPTURAS}/4-pantalla.png`, fullPage: true });
  });
  await abrir({ ruta: "/residente/notificaciones" }, async (p) => revisar("Notificaciones lleva a la pantalla", (await p.getByRole("link", { name: "Descargar la app para Android" }).count()) === 1));
  await abrir({ app: 5 }, async (p) => {
    revisar("en la app atrasada sale actualizar", (await p.getByRole("heading", { name: "Hay una versión nueva de la app" }).count()) === 1);
    await p.getByRole("button", { name: "Actualizar" }).click();
    revisar("actualizar se lo pide a la app", (await p.evaluate(() => window.__abierto)) === 1);
    await foto(p, "7-actualizar");
  });
  for (const app of [999, 0]) await abrir({ app }, async (p) => revisar(app ? "en la app al día no sale nada" : "en la app de prueba no sale nada", !(await p.locator("#titulo-descarga").count())));
  for (const persona of ["vigilante", "administrador"]) await abrir({ persona, ruta: `/${persona === "vigilante" ? persona : "admin"}` }, async (p) => revisar(`${persona}: no sale`, !(await aviso(p).count())));
  ponerModulos({ interfon: false });
  await abrir({}, async (p) => revisar("sin interfón en el condominio no sale", !(await aviso(p).count())));
  const fijo = await fetch(`${SITIO}/app/condomia.apk`, { redirect: "manual" });
  const r = await fetch(`${SITIO}/app/condomia.apk`);
  revisar("el enlace fijo da la última versión, sin sesión", fijo.status === 307 && fijo.headers.get("location") === "/app/Condomia-9.9.9.apk" && createHash("sha256").update(Buffer.from(await r.arrayBuffer())).digest("hex") === HUELLA);
  revisar("se entrega como instalador de Android", r.headers.get("content-type") === "application/vnd.android.package-archive" && r.headers.get("content-disposition")?.includes("Condomia.apk"));
});
await nav.close();
servidor.close();
if (fallas) process.exit(1);
