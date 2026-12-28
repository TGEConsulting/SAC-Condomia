import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { chromium } from "playwright-core";
import { conApp, galletas, ponerModulos, SITIO, supabase, usuario } from "../uso/comun.mjs";

const BITACORA_CORREO = "/tmp/google-play-correos.jsonl";
const NODE_OPTIONS = `--import ${new URL("./resend-falso.mjs", import.meta.url)}`;
const CAPTURAS = process.env.CAPTURAS;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36";
let fallas = 0;
const revisar = (que, bien) => { console.log(`${bien ? "ok   " : "FALLA"} ${que}`); if (!bien) fallas++; };
const correos = () => (existsSync(BITACORA_CORREO) ? readFileSync(BITACORA_CORREO, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

const servidor = await supabase();
ponerModulos({ interfon: true });
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--no-sandbox", "--headless=new"] });

async function abrir({ persona, app = false, ruta }, ver) {
  const c = await nav.newContext({ userAgent: ANDROID + (app ? " CondomiaApp/1" : ""), viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-MX" });
  if (persona) await c.addCookies(Object.entries(galletas(persona)).map(([name, value]) => ({ name, value, url: SITIO })));
  const p = await c.newPage();
  await p.goto(SITIO + ruta, { waitUntil: "networkidle" });
  try { await ver(p); } finally { await c.close(); }
}
const donde = (p) => new URL(p.url()).pathname;
const foto = async (p, n) => CAPTURAS && p.screenshot({ path: `${CAPTURAS}/${n}.png`, fullPage: true });
const aEliminar = (p) => p.getByRole("link", { name: "Eliminar mi cuenta" });
const boton = (p) => p.getByRole("button", { name: "Pedir que eliminen mi cuenta" });

rmSync(BITACORA_CORREO, { force: true });
await conApp({ NODE_OPTIONS, BITACORA_CORREO, RESEND_API_KEY: "inventada" }, async () => {
  for (const ruta of ["/", "/plataforma", "/prueba", "/administracion-condominios/queretaro"]) {
    await abrir({ app: true, ruta }, async (p) => revisar(`en la app, sin sesión, ${ruta} lleva a entrar`, donde(p) === "/login"));
  }
  await abrir({ app: true, persona: "residente", ruta: "/plataforma" }, async (p) => revisar("en la app, con sesión, regresa a su pantalla", donde(p) === "/residente"));
  await abrir({ ruta: "/plataforma" }, async (p) => revisar("en el navegador los planes siguen igual", donde(p) === "/plataforma"));
  await abrir({ app: true, ruta: "/registro" }, async (p) => revisar("en la app, crear cuenta no ofrece la prueba gratis", !(await p.getByText("Pruébalo gratis").count()) && (await p.getByText("Código de invitación").count()) === 1));
  await abrir({ ruta: "/registro" }, async (p) => revisar("en el navegador sí la ofrece", (await p.getByText("Pruébalo gratis").count()) === 1));

  await abrir({ ruta: "/eliminar-cuenta" }, async (p) => {
    revisar("la página abre sin sesión y dice de qué app es", donde(p) === "/eliminar-cuenta" && (await p.getByText("la app Condomia de TGE Consulting").count()) === 1);
    revisar("sin sesión dice cómo pedirlo y no manda nada", (await p.locator('a[href^="mailto:tge.consulting@outlook.com"]').count()) === 1 && !(await boton(p).count()));
    revisar("dice qué se elimina y qué se conserva", (await p.getByRole("heading", { name: /Qué se (elimina|conserva)/ }).count()) === 2);
    await foto(p, "eliminar-sin-sesion");
  });
  for (const [persona, ruta] of [["residente", "/residente/perfil"], ["vigilante", "/vigilante/cuenta"], ["proveedor", "/proveedor/cuenta"], ["administrador", "/seleccionar-condominio?cambiar=1"], ["contador", "/seleccionar-condominio?cambiar=1"]]) {
    await abrir({ persona, app: true, ruta }, async (p) => {
      revisar(`${persona}: encuentra «Eliminar mi cuenta» en ${ruta}`, (await aEliminar(p).count()) === 1);
      if (persona === "residente") {
        await aEliminar(p).scrollIntoViewIfNeeded();
        if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/cuenta.png` });
        await aEliminar(p).click();
        await boton(p).waitFor();
        await foto(p, "eliminar-con-sesion");
        await boton(p).click();
        revisar("sin marcar la casilla no se manda", !correos().length);
        await p.getByRole("checkbox").check();
        await boton(p).click();
        await p.getByText("Recibimos tu solicitud").waitFor();
        await foto(p, "eliminar-enviada");
        await p.reload({ waitUntil: "networkidle" });
        revisar("al volver ya no ofrece pedirlo otra vez", !(await boton(p).count()));
      }
    });
  }
  const [aTge, aPersona, ...otros] = correos();
  revisar("salen dos correos: a TGE y a la persona", !otros.length && aTge?.to[0] === "tge.consulting@outlook.com" && aPersona?.to[0] === "persona@ejemplo.test");
  revisar("el de TGE dice de qué cuenta es y se contesta a la persona", aTge.html.includes(usuario("residente")) && aTge.html.includes("Condominio Demo") && aTge.reply_to[0] === "persona@ejemplo.test");
});
rmSync(BITACORA_CORREO, { force: true });
await conApp({ NODE_OPTIONS, BITACORA_CORREO, RESEND_API_KEY: "inventada", CORREO_FALLA: "1" }, () =>
  abrir({ persona: "residente", ruta: "/eliminar-cuenta" }, async (p) => {
    await p.getByRole("checkbox").check();
    await boton(p).click();
    await p.getByRole("alert").filter({ hasText: "No se pudo enviar tu solicitud" }).waitFor();
    revisar("si el correo falla lo dice y deja intentar otra vez", (await boton(p).count()) === 1);
  }));
await nav.close();
servidor.close();
if (fallas) process.exit(1);
