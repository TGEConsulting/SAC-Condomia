// Quién puede ver el uso: pide la pantalla con cada rol contra la aplicación compilada. La corre correr.sh.
import { readFileSync } from "node:fs";
import { BITACORA, conApp, CONDOMINIO, galletas, LLAVES, PERSONAS, ponerModulos, SITIO, supabase } from "./comun.mjs";

let fallas = 0;
const revisa = (nombre, bien, extra = "") => { console.log(`${bien ? "ok  " : "FALLA"} ${nombre}${bien ? "" : ` ${extra}`}`); if (!bien) fallas++; };
const consultas = () => readFileSync(BITACORA, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const pedir = (p, ruta = "/admin/uso", h = {}) => fetch(SITIO + ruta, { redirect: "manual", headers: { cookie: Object.entries(galletas(p)).map(([k, v]) => `${k}=${v}`).join("; "), accept: "text/html", ...h } }).then(async (r) => ({ r, t: await r.text() }));
const CIFRA = /Aparatos de residentes/;


const base = await supabase();
await conApp(LLAVES, async () => {
  for (const p of Object.keys(PERSONAS)) {
    if (p === "presidente") continue;
    for (const [como, h] of [["la pantalla", {}], ["solo los datos", { rsc: "1" }]]) {
      const { r, t } = await pedir(p, "/admin/uso", h);
      revisa(`${p}: no ve ${como}`, !CIFRA.test(t) && !t.includes("1,240"), `${r.status}`);
    }
    const inicio = { administrador: "/admin", superadministrador: "/admin" }[p];
    if (inicio) revisa(`${p}: no le sale en el menú`, !(await pedir(p, inicio)).t.includes("/admin/uso"));
  }
  const anonimo = await fetch(`${SITIO}/admin/uso`, { redirect: "manual" });
  revisa("sin sesión: manda a entrar", anonimo.status === 307 && anonimo.headers.get("location").endsWith("/login"));
  revisa("ninguno de ellos provocó una consulta a PostHog", consultas().length === 0);

  const { t } = await pedir("presidente");
  revisa("presidente: ve las cifras", CIFRA.test(t) && t.includes("2,297"));
  revisa("presidente: le sale en el menú", (await pedir("presidente", "/admin")).t.includes("/admin/uso"));
  revisa("lo que no es de la lista no se muestra", !t.includes("INVENTADA") && !t.includes("intruso"));
  revisa("la llave secreta no llega al navegador", !t.includes("phx_secreta"));
  const c = consultas();
  revisa("todas las consultas son solo de su condominio, a la Unión Europea", c.length === 3 && c.every((x) => x.sql.includes(`properties.condominio = '${CONDOMINIO}'`) && x.u === "https://eu.posthog.com/api/projects/123/query/" && x.llave === "Bearer phx_secreta"));
  await pedir("presidente", "/admin/uso?mes=2020-01'%20or%201=1&condominio=22222222-2222-4222-8222-222222222222");
  revisa("lo que se escriba en la dirección no cambia la consulta", consultas().slice(3).every((x, i) => x.sql === c[i].sql));

  ponerModulos({});
  revisa("módulo apagado: ni el presidente entra", !CIFRA.test((await pedir("presidente")).t));
  revisa("módulo apagado: no se registra nada", !(await pedir("residente", "/residente")).t.includes("phc_publica"));
  ponerModulos({ uso: true });
  revisa("módulo encendido: el residente sí registra", (await pedir("residente", "/residente")).t.includes("phc_publica"));
});
await conApp({ POSTHOG_TOKEN: "", POSTHOG_API_KEY: "", POSTHOG_PROJECT_ID: "" }, async () => {
  const { r, t } = await pedir("presidente");
  revisa("sin llaves: la pantalla abre y lo explica", r.status === 200 && t.includes("Falta conectar PostHog"));
  const res = await pedir("residente", "/residente");
  revisa("sin llaves: el residente entra igual y no se registra nada", res.r.status === 200 && !res.t.includes("i.posthog.com"));
  revisa("sin llaves: no se consulta PostHog", consultas().length === 0);
});
await conApp({ ...LLAVES, POSTHOG_API_KEY: "phx_mala" }, async () => {
  const { r, t } = await pedir("presidente");
  revisa("llave equivocada: la pantalla abre y lo explica", r.status === 200 && t.includes("PostHog no aceptó las llaves"));
});
base.close();
process.exit(fallas ? 1 : 0);
