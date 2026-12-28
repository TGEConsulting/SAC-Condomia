// El aviso de una casa que llama a la caseta, con la app cerrada: public/sw.js en un navegador de mentira y con el reloj acelerado.
import { readFileSync } from "node:fs";
import vm from "node:vm";

let mal = 0;
const ok = (b, que, detalle) => (b || mal++, console.log(b ? "ok " : "FALLA", que, b ? "" : (detalle ?? "")));

/** `estados`: lo que contesta el servidor cada vez que el equipo pregunta si la llamada sigue. */
function equipo(estados, abiertas = []) {
  const oyentes = {}, salidas = [], preguntas = [], abiertos = [];
  let ahora = 0, visible = [];
  class Reloj extends Date { static now() { return ahora; } }
  function Notification() {}
  Notification.prototype.renotify = false;
  const ctx = {
    Date: Reloj, Notification, URL, AbortController, console,
    setTimeout: (f, ms) => (ms === 1500 ? 0 : setImmediate(() => ((ahora += ms), f()))), clearTimeout() {},
    fetch: async (u) => (preguntas.push(u), { ok: true, json: async () => estados[Math.min(preguntas.length, estados.length) - 1] }),
    self: {
      addEventListener: (t, f) => (oyentes[t] = f), skipWaiting() {},
      clients: { claim() {}, matchAll: async () => abiertas, openWindow: async (u) => abiertos.push(u) },
      registration: {
        showNotification: async (titulo, o) => { salidas.push({ titulo, ...o }); visible = [{ titulo, ...o, close() { visible = []; } }]; },
        getNotifications: async ({ tag }) => visible.filter((n) => n.tag === tag),
      },
    },
  };
  vm.runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), ctx);
  const evento = async (t, e) => { let p; oyentes[t]({ ...e, waitUntil: (x) => (p = x) }); await p; };
  return { evento, salidas, preguntas, abiertos, visible: () => visible };
}
const CASA = "11111111-1111-1111-1111-111111111111", url = `/vigilante/interfon/llamada/22222222-2222-2222-2222-222222222222?casa=${CASA}`;
const datos = { titulo: "La casa 104 te llama", cuerpo: "Persona Ejemplo (visita). Toca para contestar.", url, casa: CASA, segundos: 40 };
const push = (d) => ({ data: { json: () => d } });

const nadie = equipo([{ suena: true }]);
await nadie.evento("push", push(datos));
const suenan = nadie.salidas.filter((s) => s.renotify);
ok(suenan.length >= 18 && suenan.length <= 20, "suena cada 2 segundos durante los 40", suenan.length);
ok(suenan.every((s) => s.requireInteraction && !s.actions && s.titulo === datos.titulo), "se queda en pantalla y sin botones de autorizar");
ok(nadie.preguntas.every((p) => p === `/api/interfon/suena?casa=${CASA}`), "antes de cada sonido pregunta si sigue");
ok(nadie.visible()[0].silent && nadie.visible()[0].titulo === "Llamada perdida de una casa", "si nadie contesta queda «Llamada perdida», sin sonido", nadie.visible()[0]?.titulo);

const otro = equipo([{ suena: true }, { suena: true }, { suena: false, perdida: false }]);
await otro.evento("push", push(datos));
ok(otro.salidas.filter((s) => s.renotify).length === 3 && otro.visible()[0].titulo === "Terminó la llamada de una casa", "si contestan en otro equipo, se calla", otro.salidas.length);

const abierta = equipo([{ suena: true }], [{ visibilityState: "visible", url: "https://ejemplo.test/vigilante", postMessage() {} }]);
await abierta.evento("push", push(datos));
ok(abierta.salidas.filter((s) => s.renotify).length === 1, "con la caseta abierta suena la pantalla, no el aviso", abierta.salidas.length);

const toca = equipo([{ suena: true }]);
await toca.evento("notificationclick", { action: "", notification: { data: { url, casa: CASA }, close() {} } });
ok(toca.abiertos[0] === url, "al tocarlo abre esa llamada");
await toca.evento("push", push(datos));
ok(toca.salidas.length === 1 && toca.salidas[0].silent, "ya tocado, no vuelve a sonar", toca.salidas.length);
process.exit(mal ? 1 : 0);
