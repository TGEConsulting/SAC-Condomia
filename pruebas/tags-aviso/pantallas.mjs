// El residente pide tags, la administración pone precios y confirma: todo en un navegador, como lo haría una persona.
import http from "node:http";
import { execFileSync } from "node:child_process";
const { abrir } = await import(process.env.NAVEGADOR);
const base = "http://localhost:3100", fotos = process.env.FOTOS;
const sql = (q) => execFileSync("psql", ["-qXAt", "-c", q]).toString().trim();
let malas = 0; const di = (n, ok, x) => { console.log(`${ok ? "ok  " : "FALLA "}${n}${ok || x === undefined ? "" : " → " + JSON.stringify(x)}`); if (!ok) malas++; };
// El puente no guarda archivos: aquí se aceptan los comprobantes y lo demás sigue al puente.
http.createServer((q, r) => {
  if (q.url.startsWith("/storage/")) { q.resume(); q.on("end", () => { r.writeHead(200, { "content-type": "application/json" }); r.end(q.url.includes("/sign/") ? JSON.stringify([]) : JSON.stringify({ Key: "x", Id: "x" })); }); return; }
  const p = http.request({ host: "127.0.0.1", port: 54322, path: q.url, method: q.method, headers: q.headers }, (s) => { r.writeHead(s.statusCode, s.headers); s.pipe(r); }); p.on("error", () => { r.writeHead(502); r.end(); }); q.pipe(p);
}).listen(54321, "127.0.0.1");
for (let i = 0; i < 40; i++) { try { await fetch(base + "/login"); break; } catch { await new Promise((ok) => setTimeout(ok, 500)); } }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const nav = await abrir();
const entrar = async (u, ancho) => {
  const id = `00000000-0000-0000-0000-00000000000${u}`, exp = Math.floor(Date.now() / 1000) + 7200;
  const s = `base64-${b64({ access_token: `${b64({ alg: "HS256" })}.${b64({ sub: id, exp, role: "authenticated" })}.x`, refresh_token: "r", expires_at: exp, expires_in: 7200, token_type: "bearer", user: { id } })}`;
  const c = await nav.newContext({ viewport: { width: ancho, height: ancho < 600 ? 844 : 900 }, isMobile: ancho < 600, hasTouch: ancho < 600, locale: "es-MX", timezoneId: "America/Mexico_City" });
  await c.addCookies([{ name: "sb-127-auth-token", value: s, url: base }, { name: "inscripcion_activa", value: `20000000-0000-0000-0000-00000000000${u}`, url: base }]);
  const p = await c.newPage(); p.errores = []; p.on("pageerror", (e) => p.errores.push(e.message)); return p;
};
const texto = async (p) => (await p.locator("main").innerText()).replace(/\s+/g, " ");
// La pantalla llega por partes: se espera a que termine de cargar.
const ir = async (p, ruta) => { await p.goto(base + ruta, { waitUntil: "networkidle" }); await p.locator("main").getByText("Cargando…").waitFor({ state: "detached" }); };
const foto = async (p, n, l) => { if (fotos) await (l ? p.locator(l).first() : p).screenshot({ path: `${fotos}/${n}.png` }); };
const ancho = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const PNG = { name: "comprobante.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };

const casa = await entrar(2, 390);
await ir(casa, "/residente/perfil");
di("sin precios, el residente no ve los tags", (await texto(casa)).includes("Avisar mi pago") && !(await texto(casa)).includes("Tags nuevos") && !(await texto(casa)).includes("tag nuevo"));

const admin = await entrar(1, 1280);
await ir(admin, "/admin/tags");
di("la administración ve que aún no se ofrecen", (await texto(admin)).includes("Los residentes todavía no pueden pedirlos"));
await admin.getByText("Precio de los tags nuevos").click();
await admin.fill("input[name=peatonal]", "80"); await admin.fill("input[name=vehicular]", "120");
await admin.getByRole("button", { name: "Guardar precios" }).click(); await admin.waitForURL(/ok=|error=/);
di("guarda 80 y 120", sql("select precio_tag_peatonal||' '||precio_tag_vehicular from cobranza_reglas") === "80.00 120.00" || /^80(\.0+)? 120(\.0+)?$/.test(sql("select precio_tag_peatonal||' '||precio_tag_vehicular from cobranza_reglas")), decodeURIComponent(admin.url()));
await foto(admin, "5-precios-computadora");

await ir(casa, "/residente/perfil");
di("el residente ve los precios", (await texto(casa)).includes("Precio: peatonal $80.00 y vehicular $120.00."), await texto(casa));
await casa.locator("input[name=cuota]").first().check();
await casa.selectOption("select[name=tags_peatonales]", "1"); await casa.selectOption("select[name=tags_vehiculares]", "1");
await casa.setInputFiles("input[name=comprobante]", PNG); await casa.waitForTimeout(800);
await casa.fill("input[name=monto]", "150");
di("avisa que el monto no alcanza", (await texto(casa)).includes("El monto debe incluir tus tags: al menos $200.00."));
await casa.getByRole("button", { name: "Enviar aviso" }).click(); await casa.waitForTimeout(500);
di("  y no lo envía", sql("select count(*) from avisos_pago") === "0");
await casa.fill("input[name=monto]", "1450");
di("dice cuánto suman", (await texto(casa)).includes("Tus tags suman $200.00."));
di("cabe en el celular", (await ancho(casa)) <= 0, await ancho(casa)); await foto(casa, "1-residente-celular", "#avisar-pago");
await casa.getByRole("button", { name: "Enviar aviso" }).click(); await casa.waitForURL(/aviso_(ok|error)=/);
di("envía el aviso", sql("select monto||' '||tags_peatonales||' '||tags_vehiculares||' '||precio_tag_peatonal||' '||precio_tag_vehicular||' '||estado from avisos_pago").replace(/\.00/g, "") === "1450 1 1 80 120 pendiente", [decodeURIComponent(casa.url()), sql("select * from avisos_pago")]);

await ir(admin, "/admin/cobranza/avisos");
let t = await texto(admin);
di("la administración ve lo que pide", t.includes("Pide 1 tag peatonal y 1 tag vehicular ($200.00)"), t);
di("  y cómo se reparte", t.includes("Así se reparte el pago") && t.includes("al fondo de reserva"), t); await foto(admin, "3-administracion-computadora");
const cel = await entrar(1, 390); await ir(cel, "/admin/cobranza/avisos");
di("  también en celular, sin salirse", (await ancho(cel)) <= 0 && (await texto(cel)).includes("Así se reparte el pago")); if (fotos) await cel.screenshot({ path: `${fotos}/4-administracion-celular.png`, fullPage: true });
await admin.getByRole("button", { name: "Confirmar y registrar" }).click(); await admin.waitForURL(/ok=|error=/);
di("confirma y recuerda entregar los tags", decodeURIComponent(admin.url()).includes("Falta entregar los tags y darlos de alta"), decodeURIComponent(admin.url()));
di("  cuota y tags pagados, cada uno con su recibo", sql("select string_agg(concepto||' '||monto_pagado::int||' '||estado, ', ' order by concepto) from cuotas where unidad='2'") === "Cuota ordinaria enero de 2027 1250 pagada, Tag peatonal 80 pagada, Tag vehicular 120 pagada" && sql("select count(distinct folio) from abonos") === "3", sql("select concepto, monto_pagado, estado from cuotas where unidad='2'"));
await ir(admin, "/admin/cobranza/avisos?ver=resueltos"); await admin.locator("main details summary").first().click();
t = await texto(admin); di("en Resueltos queda lo que se registró", t.includes("Se registró: Tag peatonal y Tag vehicular.") && t.includes("Dar de alta en Tags de acceso"), t);
await ir(casa, "/residente/perfil"); await casa.locator("#avisar-pago details summary").first().click();
di("el residente lee lo que pidió", (await texto(casa)).includes("Pediste 1 tag peatonal y 1 tag vehicular."));

const otra = await entrar(3, 1280); await ir(otra, "/residente/perfil"); await foto(otra, "2-residente-computadora", "#avisar-pago");
await otra.fill("input[name=monto]", "1250"); await otra.setInputFiles("input[name=comprobante]", PNG); await otra.waitForTimeout(800);
await otra.getByRole("button", { name: "Enviar aviso" }).click(); await otra.waitForURL(/aviso_(ok|error)=/);
di("sin tags, el aviso sale como siempre", otra.url().includes("aviso_ok") && sql("select tags_peatonales+tags_vehiculares from avisos_pago where unidad='3'") === "0", decodeURIComponent(otra.url()));
di("sin errores en las pantallas", [casa, admin, cel, otra].every((p) => !p.errores.length), [casa, admin, cel, otra].flatMap((p) => p.errores));
await nav.close(); console.log(malas ? `${malas} fallas` : "Todo bien"); process.exit(malas ? 1 : 0);
