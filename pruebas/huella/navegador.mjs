// La huella en Chrome, con un lector simulado: activar, volver a entrar al vencer la sesión, cancelar, quitar, cambiar la contraseña y roles.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const base = "http://localhost:3100", fotos = process.env.CAPTURAS, todos = process.env.PARA === "todos", CLAVE = "Inventada1234";
if (fotos) mkdirSync(fotos, { recursive: true });
let malas = 0; const di = (n, ok, x) => { console.log(`${ok ? "ok  " : "FALLA "}${n}${ok || x === undefined ? "" : " → " + JSON.stringify(x)}`); if (!ok) malas++; };
const sql = (q) => execFileSync("psql", ["-qXAt", "-c", q]).toString().trim();
const nueva = async (nombre, roles, superadmin = false) => {
  const email = `${nombre}-${Date.now()}@ejemplo.test`;
  const r = await (await fetch("http://127.0.0.1:9999/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: CLAVE }) })).json();
  sql(`insert into perfiles values ('${r.user.id}', 'Persona Inventada', ${superadmin}); insert into inscripciones (user_id, condominio_id, rol, unidad) select '${r.user.id}', '10000000-0000-0000-0000-000000000001', x::rol_tge, '1' from unnest('{${roles}}'::text[]) x`);
  return { email, id: r.user.id };
};
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--no-sandbox"] });
const aparato = async (app) => {
  const cx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es-MX" }), p = await cx.newPage();
  if (app) await p.addInitScript((e) => { window.Capacitor = { Plugins: { Caseta: { estado: async () => e, registrar: async () => ({ registro: "" }) } } }; }, app);
  const s = await cx.newCDPSession(p); await s.send("WebAuthn.enable");
  const { authenticatorId } = await s.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  return { cx, p, dedo: (isUserVerified) => s.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified }), llaves: async () => (await s.send("WebAuthn.getCredentials", { authenticatorId })).credentials.length };
};
const foto = async (p, n) => { if (fotos) { await p.waitForTimeout(400); await p.screenshot({ path: `${fotos}/${n}.png` }); } };
const entrar = async (p, email, clave = CLAVE) => { await p.goto(base + "/login"); await p.fill('input[type="email"]', email); await p.fill("#contrasena", clave); await p.click('button:text-is("Entrar")'); await p.waitForURL((u) => u.pathname !== "/login", { timeout: 15000 }); };
const vencer = (id) => sql(`update auth.users set last_sign_in_at = now() - interval '25 hours' where id = '${id}'`);
const boton = (p) => p.getByRole("button", { name: "Entrar con huella" });
const seVe = async (l, ms = 6000) => l.waitFor({ state: "visible", timeout: ms }).then(() => true, () => false);
const noSale = async (p, l) => { await p.waitForLoadState("networkidle"); return !(await l.isVisible()); };
const cuantas = (id) => Number(sql(`select count(*) from auth.webauthn_credentials where user_id = '${id}'`));
const activar = async (p, clave = CLAVE) => { await p.goto(base + "/huella"); await p.click("text=Activar en este aparato"); await p.fill('input[type="password"]', clave); await p.click("text=Continuar"); };

const r = await fetch(base + "/.well-known/assetlinks.json", { redirect: "manual" });
di("Google puede leer qué app es de Condomia, sin iniciar sesión", r.status === 200 && /application\/json/.test(r.headers.get("content-type")) && (await r.json())[0].target.package_name === "mx.condomia.app", r.status);

const jefe = await nueva("super", "administrador,vigilante", true), a = await aparato(), { p } = a;
await p.goto(base + "/login"); di("sin activarla, el inicio de sesión queda como siempre", await noSale(p, boton(p))); await foto(p, "1-inicio-sin-huella");
await entrar(p, jefe.email);
await activar(p, "Equivocada99"); di("con otra contraseña no se activa", (await seVe(p.getByText("La contraseña no es correcta."))) && cuantas(jefe.id) === 0);
await p.goto(base + "/huella"); await seVe(p.getByText("Activar en este aparato")); await foto(p, "2-activar");
await p.click("text=Activar en este aparato"); await foto(p, "3-confirmar");
await a.dedo(false); await p.fill('input[type="password"]', CLAVE); await p.click("text=Continuar");
di("si el celular no reconoce la huella, no se activa", (await seVe(p.getByText("no se leyó tu huella"))) && cuantas(jefe.id) === 0);
await a.dedo(true); await p.fill('input[type="password"]', CLAVE); await p.click("text=Continuar");
di("con la contraseña y la huella se activa", (await seVe(p.getByText("La huella está activa en este aparato."))) && cuantas(jefe.id) === 1 && (await a.llaves()) === 1); await foto(p, "4-activa");
const galletas = await a.cx.cookies();
di("  el navegador no guarda la contraseña ni datos de la huella", !JSON.stringify(galletas).includes(CLAVE) && !(await p.evaluate(() => JSON.stringify(localStorage))).includes(CLAVE) && /^[0-9a-f-]{36}$/.test(galletas.find((g) => g.name === "huella").value));
vencer(jefe.id); await p.goto(base + "/huella"); await p.waitForURL(/login\?expirada/);
di("a las 25 horas la sesión se cierra igual que antes", true);
di("  y sale el botón, con la contraseña abajo", (await seVe(boton(p))) && (await p.locator("#contrasena").isVisible())); await foto(p, "5-entrar-con-huella");
await a.dedo(false); await boton(p).click(); di("sin huella no entra y lo dice", (await seVe(p.getByText("No se leyó tu huella."))) && p.url().includes("/login")); await foto(p, "6-no-se-leyo");
await a.dedo(true); await boton(p).click(); await p.waitForURL(/seleccionar-condominio/, { timeout: 15000 });
di("con la huella entra", true); await foto(p, "7-dentro");
di("  la sesión empieza de nuevo: 24 horas más, no más", Number(sql(`select extract(epoch from now() - last_sign_in_at) from auth.users where id = '${jefe.id}'`)) < 60);
await p.goto(base + "/huella"); di("  y no lo saca al abrir otra pantalla", p.url().endsWith("/huella") && (await seVe(p.getByText("La huella está activa en este aparato."))));
vencer(jefe.id); await p.goto(base + "/huella"); di("  esa sesión también se cierra a las 24 horas", /login\?expirada/.test(p.url()));
await entrar(p, jefe.email); di("la contraseña sigue sirviendo", true);
const b = await aparato(); await b.p.goto(base + "/login"); di("en otro celular no sale el botón", await noSale(b.p, boton(b.p)));
await b.cx.addCookies([{ name: "huella", value: "00000000-0000-0000-0000-000000000000", url: base }]); await b.p.goto(base + "/login"); await boton(b.p).click();
di("  y sin la llave no entra aunque alguien ponga la marca", await seVe(b.p.getByText("No se leyó tu huella.")));
const m = (await a.cx.cookies()).find((g) => g.name === "huella");
await p.goto(base + "/recuperar"); await p.fill("#contrasena-nueva", "OtraInventada55"); await p.click("text=Guardar contraseña");
di("al cambiar la contraseña se quitan las huellas y se avisa", (await seVe(p.getByText("activa de nuevo tu huella"))) && cuantas(jefe.id) === 0);
await a.cx.addCookies([{ name: "huella", value: m.value, url: base }]); vencer(jefe.id); await p.goto(base + "/huella"); await p.waitForURL(/login/); await boton(p).click();
di("  la llave que quedó en otro celular ya no abre", (await seVe(p.getByText("Tu huella ya no está activa en Condomia."))) && (await noSale(p, boton(p)))); await foto(p, "8-ya-no-activa");
await entrar(p, jefe.email, "OtraInventada55"); await activar(p, "OtraInventada55"); await seVe(p.getByText("La huella está activa en este aparato."));
di("se vuelve a activar", cuantas(jefe.id) === 1);
await p.getByRole("button", { name: /Quitar la huella/ }).click();
di("se puede quitar", (await seVe(p.getByText("Esa huella ya no abre tu cuenta"))) && cuantas(jefe.id) === 0 && !(await a.cx.cookies()).some((g) => g.name === "huella"));
for (const [n, estado, sale] of [["la app de Android anterior no la ofrece", { avisos: true, timbre: true, casa: true, version: 12 }, false], ["la app nueva sí", { avisos: true, timbre: true, casa: true, version: 13, huella: true }, true]]) {
  const x = await aparato(estado); await entrar(x.p, jefe.email, "OtraInventada55"); await x.p.goto(base + "/huella");
  di(n, sale ? await seVe(x.p.getByText("Activar en este aparato")) : await seVe(x.p.getByText("Este aparato todavía no puede.")));
}
const vecino = await nueva("vecino", "residente"), v = await aparato(); await entrar(v.p, vecino.email); await v.p.waitForURL(/\/residente$/); await v.p.goto(base + "/huella");
if (todos) {
  await v.p.click("text=Activar en este aparato"); await v.p.fill('input[type="password"]', CLAVE); await v.p.click("text=Continuar");
  di("un vecino la activa", (await seVe(v.p.getByText("La huella está activa en este aparato."))) && cuantas(vecino.id) === 1);
  await v.p.goto(base + "/residente/perfil"); di("  está en su pantalla de cuenta", await seVe(v.p.locator("#huella").getByText("La huella está activa en este aparato."))); await v.p.locator("#huella").scrollIntoViewIfNeeded().catch(() => {}); await foto(v.p, "9-cuenta-del-vecino");
  vencer(vecino.id); await v.p.goto(base + "/residente/perfil"); di("  su sesión de 30 días sigue igual", v.p.url().endsWith("/residente/perfil"));
  sql(`update inscripciones set estado = 'revocado' where user_id = '${vecino.id}'`); await v.cx.clearCookies({ name: /^sb-/ }); await v.p.goto(base + "/login"); await boton(v.p).click();
  di("  si le quitan el acceso, su huella deja de abrir", (await seVe(v.p.getByText("Tu huella ya no está activa en Condomia."))) && cuantas(vecino.id) === 0);
} else di("mientras se prueba, a un vecino no se le ofrece", (await seVe(v.p.getByText("Aquí se entra con contraseña."))));
const caseta = await nueva("caseta", "vigilante"), k = await aparato(); await entrar(k.p, caseta.email); await k.p.waitForURL(/\/vigilante$/); await k.p.goto(base + "/huella");
di("a la caseta no se le ofrece", (await seVe(k.p.getByText("lo comparten varias personas"))) && !(await k.p.getByText("Activar en este aparato").isVisible()));
await k.p.goto(base + "/vigilante/cuenta"); di("  ni en su pantalla de cuenta", await noSale(k.p, k.p.locator("#huella")));
await k.cx.clearCookies({ name: /^(sb-|inscripcion)/ }); await entrar(k.p, jefe.email, "OtraInventada55"); await k.p.goto(base + "/huella");
di("  ni a otra cuenta que entre en ese mismo celular", await seVe(k.p.getByText("Aquí se entra con contraseña.")));
await nav.close(); console.log(malas ? `${malas} fallas` : "Todo bien"); process.exit(malas ? 1 : 0);
