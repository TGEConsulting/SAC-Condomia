// Lo que ven la administración y los propietarios, sin JavaScript: el HTML del servidor y sus formularios.
import { execFileSync } from "node:child_process";
const base = "http://localhost:3100", ANUAL = "/admin/cobranza/anual?anio=2027", CUENTA = "/residente/perfil";
const sql = (q) => execFileSync("psql", ["-qXAt", "-c", q]).toString().trim();
let malas = 0; const di = (n, ok, x) => { console.log(`${ok ? "ok  " : "FALLA "}${n}${ok || x === undefined ? "" : " → " + JSON.stringify(x)}`); if (!ok) malas++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const cookieDe = (u) => { const id = `00000000-0000-0000-0000-00000000000${u}`, exp = Math.floor(Date.now() / 1000) + 7200, s = `base64-${b64({ access_token: `${b64({ alg: "HS256" })}.${b64({ sub: id, exp, role: "authenticated" })}.x`, refresh_token: "r", expires_at: exp, expires_in: 7200, token_type: "bearer", user: { id } })}`; return `sb-127-auth-token=${s}; inscripcion_activa=20000000-0000-0000-0000-00000000000${u}`; };
const abrir = async (u, ruta) => { const r = await fetch(base + ruta, { headers: { cookie: cookieDe(u) }, redirect: "manual" }); const h = await r.text(); return { st: r.status, h, t: h.replace(/<script[^]*?<\/script>/g, "").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,:])/g, "$1") }; };
const enviar = async (html, marca, datos = {}) => {
  const f = [...html.matchAll(/<form[^>]*>([^]*?)<\/form>/g)].map((m) => m[1]).find((x) => x.includes(marca)); if (!f) return "sin formulario";
  const d = new FormData(); for (const m of f.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) { const a = (k) => (new RegExp(`${k}="([^"]*)"`).exec(m[0]) ?? [, ""])[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"); d.append(a("name"), a("value")); }
  for (const [k, v] of Object.entries(datos)) d.append(k, v);
  const r = await fetch(base + ANUAL, { method: "POST", headers: { cookie: cookieDe(1), origin: base }, body: d, redirect: "manual" }); return decodeURIComponent(r.headers.get("location") ?? String(r.status));
};
const dia = (d) => sql(`update private.reloj set hoy='${d}'; select private.automatizar_condominio(r) from cobranza_reglas r`);

let p = await abrir(1, ANUAL);
di("la pantalla abre apagada", p.st === 200 && p.t.includes("La regla está apagada") && p.t.includes("Enciende la regla para ver las casas"), p.t.slice(0, 600));
di("con la regla apagada, el propietario no ve opciones", !(await abrir(2, CUENTA)).t.includes("Cómo puedes pagar"));
di("no acepta 80 %", (await enviar(p.h, "Guardar regla", { enero: "80", febrero: "5" })).includes("error=Escribe descuentos entre 0 y 50"));
di("guarda 10 y 5", (await enviar(p.h, "Guardar regla", { enero: "10", febrero: "5" })).includes("ok=Regla de pago anual guardada") && sql("select anual_desc_enero||' '||anual_desc_febrero from cobranza_reglas") === "10 5");
p = await abrir(1, ANUAL);
di("sale la casa que ya cubre el año", p.t.includes("Registrar año pagado") && p.t.includes("$13,583.35"), p.t);
di("«Les falta algo»: la 4, faltan 500 hasta el 31 de enero", p.t.includes("Les falta algo") && p.t.includes("Falta dinero") && p.t.includes("$500.00") && p.t.includes("Puede depositar lo que falta hasta el"), p.t);
let c = await abrir(2, CUENTA);
di("el propietario ve las tres formas", c.st === 200 && ["Cómo puedes pagar 2027", "Cada mes", "$1,250.00", "Todo el año en enero", "$13,500.00", "10 % menos", "Todo el año en febrero", "$14,250.00", "5 % menos"].every((x) => c.t.includes(x)), c.t);
di("  febrero le separa enero y el resto", c.t.includes("Son $1,250.00 de enero y $13,000.00 del resto del año. Enero debe quedar pagado antes."), c.t);
console.log("     " + c.t.slice(c.t.indexOf("Cómo puedes pagar 2027"), c.t.indexOf("Cómo puedes pagar 2027") + 900));
di("quien ya tiene el dinero ve otro aviso", (await abrir(3, CUENTA)).t.includes("Tu saldo a favor alcanza para pagar todo 2027 con 10 % de descuento ($13,500.00)"));
di("quien tiene parte ve lo que le falta", (await abrir(4, CUENTA)).t.includes("Te falta depositar $500.00."));
di("el inquilino no ve nada de esto", !(await abrir(9, CUENTA)).t.includes("Cómo puedes pagar"));
di("registra la casa 3", (await enviar(p.h, "Registrar año pagado")).includes("ok=Año 2027 registrado como pagado para la casa 3"), sql("select count(*) from pagos_anuales"));
c = await abrir(3, CUENTA);
di("  ve su año pagado y ya no las opciones", c.t.includes("Año 2027 pagado, con 10 % de descuento") && c.t.includes("Falta aplicar $12,375.00") && !c.t.includes("Cómo puedes pagar"), c.t);
p = await abrir(1, ANUAL);
di("  la administración la ve registrada", p.t.includes("Con 2027 registrado") && p.t.includes("$1,125.00") && p.t.includes("$12,375.00"), p.t);
di("cancelar pide y guarda el motivo", (await enviar(p.h, "Cancelar pago anual", { motivo: "Prueba" })).includes("$12,375.00 regresaron a saldo a favor de la casa") && sql("select estado||' '||motivo from pagos_anuales") === "cancelado Prueba");
dia("2027-02-10");
sql("insert into saldos_favor(condominio_id, unidad, monto, creado_en, ingreso_registrado) values ('00000000-0000-0000-0000-0000000000c1','5',14250,'2027-02-09 18:00Z',true)");
c = await abrir(2, CUENTA);
di("en febrero solo queda el 5 %, con el recargo de enero", !c.t.includes("Todo el año en enero") && c.t.includes("Deposita $14,450.00.") && c.t.includes("Son $1,450.00 de enero, con su recargo, y $13,000.00 del resto del año."), c.t);
p = await abrir(1, ANUAL);
di("la administración ve «Falta pagar enero» y lo que falta", p.t.includes("Falta pagar enero: $1,450.00, y luego $13,000.00 del resto del año.") && p.t.includes("Faltan $200.00") && p.h.includes("/admin/cobranza/" + sql("select id from cuotas where unidad='5' and periodo='2027-01-01'")), p.t);
dia("2027-03-05");
di("en marzo ya no hay opciones", !(await abrir(2, CUENTA)).t.includes("Cómo puedes pagar"));
console.log(malas ? `${malas} fallas` : "Todo bien"); process.exit(malas ? 1 : 0);
