// Corre la tarea programada y la pantalla sobre la aplicación compilada, con datos inventados.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
const base = "http://localhost:3100", bit = process.env.RESEND_BITACORA;
const sql = (q) => execFileSync("psql", ["-qXAt", "-d", "prueba_fondo", "-c", q]).toString().trim();
let malas = 0; const di = (n, ok, x) => { console.log(`${ok ? "ok  " : "FALLA "}${n}${ok || x === undefined ? "" : " → " + JSON.stringify(x)}`); if (!ok) malas++; };
const cron = (s = "secreto") => fetch(base + "/api/cron/recordatorio-fondo", { headers: { authorization: `Bearer ${s}` } });
const C = "10000000-0000-0000-0000-000000000001";
const correos = () => (existsSync(bit) ? readFileSync(bit, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
rmSync(bit, { force: true });

di("sin la clave no corre", (await cron("otra")).status === 401);
di("sin la clave no manda nada", correos().length === 0);
const dos = await Promise.all([cron(), cron()]); const res = await Promise.all(dos.map((r) => r.json()));
di("dos corridas a la vez responden bien", dos.every((r) => r.status === 200), res);
di("solo una envía", res.map((r) => r.condominios).sort().join() === "0,1", res);
const ms = correos(), casas = ms.filter((m) => !m.subject.startsWith("Aviso de la aplicación")), adm = ms.filter((m) => m.subject.startsWith("Aviso de la aplicación"));
di("un correo por dirección, solo a quien debe", casas.map((m) => m.to.join()).sort().join() === "casa10@ejemplo.test,casa1@ejemplo.test,casa2@ejemplo.test,casa7@ejemplo.test,casa9@ejemplo.test,inquilino2@ejemplo.test", casas.map((m) => m.to));
const de = (x) => casas.find((m) => m.to[0] === x) ?? { html: "", subject: "" };
const lim = new Date(sql("select private.hoy_mx() + 4") + "T12:00:00").toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
di("casa 1: saldo y fecha límite", de("casa1@ejemplo.test").html.includes("$1,000.00") && de("casa1@ejemplo.test").html.includes(`a más tardar el ${lim}`), de("casa1@ejemplo.test").html);
di("casa 10: descuenta lo pagado", de("casa10@ejemplo.test").html.includes("$600.00"));
di("casa 2: dice que está suspendida", de("casa2@ejemplo.test").html.includes("están suspendidos") && de("casa2@ejemplo.test").html.includes("$2,000.00"));
di("solo menciona el fondo", casas.every((m) => m.html.includes("Fondo de reserva") && !m.html.includes("ordinaria")));
di("aviso en la aplicación a las 2 cuentas de la casa 1 y a la de la 2", sql("select string_agg(right(user_id::text,2),',' order by user_id) from notificaciones where url='/residente/perfil'") === "a2,a3,a5");
di("queda registro de 6 casas", sql("select string_agg(unidad||':'||correos||':'||notificados, ' ' order by unidad::int) from envios_recordatorio_fondo where creado_en > now() - interval '1 hour'") === "1:1:2 2:2:1 6:0:0 7:0:0 9:1:0 10:1:0", sql("select string_agg(unidad||':'||correos||':'||notificados, ' ' order by unidad::int) from envios_recordatorio_fondo where creado_en > now() - interval '1 hour'"));
di("la administración recibe un resumen con la casa sin medio y el correo fallido", adm.length === 1 && adm[0].to[0] === "a1@ejemplo.test" && adm[0].html.includes("Correos enviados: 5") && adm[0].html.includes("Correos fallidos: 1") && adm[0].html.includes("avísales en papel: 6") && adm[0].html.includes("Casas avisadas: 5"), adm);
di("se borra la fecha y no toca los otros condominios", sql("select string_agg(coalesce((recordatorio_fondo_el-private.hoy_mx())::text,'-'),',' order by condominio_id) from cobranza_reglas") === "-,-,1");
const n = correos().length; const otra = await (await cron()).json();
di("al otro día no se repite", otra.condominios === 0 && correos().length === n, otra);
sql(`update cobranza_reglas set recordatorio_fondo_el = private.hoy_mx() where condominio_id='${C}'`); await cron();
di("si se vuelve a programar, respeta los 7 días", correos().filter((m) => !m.subject.startsWith("Aviso de la")).length === casas.length);

// Pantalla: sin JavaScript, con el formulario tal como lo entrega el servidor
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const ses = (u) => { const id = `00000000-0000-0000-0000-0000000000${u}`, exp = Math.floor(Date.now() / 1000) + 7200; return { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: id, exp, role: "authenticated" })}.x`, refresh_token: "r", expires_at: exp, expires_in: 7200, token_type: "bearer", user: { id } }; };
const cookie = `sb-127-auth-token=base64-${b64(ses("a1"))}; sb-localhost-auth-token=base64-${b64(ses("a1"))}; inscripcion_activa=20000000-0000-0000-0000-000000000001`;
const ruta = "/admin/cobranza/bloqueadas";
const pag = async () => { const r = await fetch(base + ruta, { headers: { cookie }, redirect: "manual" }); return [r.status, (await r.text()).replace(/<!-- -->/g, "")]; };
const enviar = async (html, marca, datos) => {
  const f = [...html.matchAll(/<form[^>]*>([^]*?)<\/form>/g)].map((m) => m[1]).find((x) => x.includes(marca)); if (!f) return "sin formulario";
  const d = new FormData(); for (const m of f.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) { const a = (k) => (new RegExp(`${k}="([^"]*)"`).exec(m[0]) ?? [, ""])[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"); d.append(a("name"), a("value")); }
  for (const [k, v] of Object.entries(datos)) d.append(k, v);
  const r = await fetch(base + ruta, { method: "POST", headers: { cookie, origin: base }, body: d, redirect: "manual" }); return decodeURIComponent(r.headers.get("location") ?? String(r.status));
};
const leer = () => sql(`select coalesce((recordatorio_fondo_el - private.hoy_mx())::text,'-') from cobranza_reglas where condominio_id='${C}'`);
let [st, h] = await pag(); di("la pantalla abre", st === 200 && h.includes("Programar solo el del fondo de reserva"), st);
const hoy = sql("select private.hoy_mx()"), man = sql("select private.hoy_mx()+1");
di("no acepta hoy", (await enviar(h, "Programar envío", { dia: hoy })).includes("error=Elige una fecha a partir de mañana") && leer() === "-");
di("programa para mañana", (await enviar(h, "Programar envío", { dia: man })).includes("ok=Recordatorio del fondo programado") && leer() === "1", leer());
[st, h] = await pag(); di("la pantalla dice que está programado", h.includes("Recordatorio del fondo programado para el"));
di("se puede cancelar", (await enviar(h, "Cancelar envío programado", {})).includes("Envío programado cancelado") && leer() === "-", leer());
[st, h] = await pag(); const antes = correos().length; sql(`delete from envios_recordatorio_fondo where condominio_id='${C}' and unidad in ('1','10')`);
const loc = await enviar(h, "Confirmo el envío", { fondo: "on", confirmo: "on" });
di("el botón de siempre sigue enviando", loc.includes("Recordatorio enviado a 2 unidades: 2 correos y 2 avisos en la app") && correos().length === antes + 2, loc);
console.log(malas ? `${malas} fallas` : "Todo bien"); process.exit(malas ? 1 : 0);
