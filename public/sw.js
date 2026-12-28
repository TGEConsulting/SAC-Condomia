// Service worker de SAC Condomia: muestra las notificaciones push y abre la pantalla correspondiente.
// Sin caché: la aplicación siempre carga de la red. El manejador de «fetch» existe para que el navegador permita instalarla.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

const CADA_MS = 2000;
/** Más de esto sin sonar es que el celular durmió la repetición: el siguiente aviso del servidor la retoma. */
const DORMIDA_MS = 3500;
/** Llamadas que suenan en este celular, por intento: hasta cuándo y cuándo sonó por última vez. */
const sonando = new Map();
/** Intentos que la persona ya tocó o quitó de la pantalla: no vuelven a sonar. */
const atendidas = new Set();
const claveDe = (d) => d && (d.llamada ? `${d.llamada}/${d.intento || 1}` : d.casa ? `casa/${d.casa}` : d.prueba ? "prueba" : null);
const etiquetaDe = (d) => (d.llamada ? `interfon-${d.llamada}` : d.casa ? `interfon-casa-${d.casa}` : "interfon-prueba");
const dormir = (ms) => new Promise((listo) => setTimeout(listo, Math.max(0, ms)));
/** Solo Android y computadora vuelven a sonar sobre el mismo aviso. En iPhone cada sonido es un envío del servidor. */
const puedeRepetir = () => typeof Notification !== "undefined" && "renotify" in Notification.prototype;

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {}
  event.waitUntil(d.llamada || d.casa || d.prueba ? llamar(d) : mostrar(d));
});

function mostrar(d, extra) {
  return self.registration.showNotification(d.titulo || "SAC Condomia", {
    body: d.cuerpo || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: d.url || "/residente", llamada: d.llamada, intento: d.intento, casa: d.casa, prueba: d.prueba },
    ...extra,
  });
}

// Los botones solo salen donde el navegador los admite (Android); en iPhone se toca el aviso y se responde en la app.
// La prueba suena igual que una llamada, sin botones: no hay nada que autorizar. Tampoco cuando una casa llama a la caseta (`casa`): se contesta en la app.
const conBotones = (d) => (d.llamada ? { actions: [{ action: "autorizar", title: "Autorizar" }, { action: "no_autorizar", title: "No autorizar" }] } : {});
/** Se queda en pantalla, y cada repetición vuelve a sonar sobre el mismo aviso. */
const sonar = (d) => mostrar(d, { tag: etiquetaDe(d), renotify: true, requireInteraction: !!(d.llamada || d.casa), vibrate: [400, 200, 400, 200, 400], ...conBotones(d) });
const enSilencio = (d, extra) => mostrar(d, { tag: etiquetaDe(d), silent: true, ...conBotones(d), ...extra });
const visibles = (d) => self.registration.getNotifications({ tag: etiquetaDe(d) });

/** Con Condomia a la vista en la parte de quien recibe la llamada (residente o caseta), suena el timbre de la app y no hace falta repetir el aviso. */
const appALaVista = (ws, d) => ws.some((w) => w.visibilityState === "visible" && new URL(w.url).pathname.startsWith(d.casa ? "/vigilante" : "/residente"));
const ventanas = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

async function llamar(d) {
  const clave = claveDe(d);
  if (d.prueba) atendidas.delete(clave); // cada prueba empieza de cero
  // Si Condomia está abierta, la pantalla de la llamada aparece sin esperar a la siguiente consulta.
  if (d.llamada || d.casa) ventanas().then((ws) => ws.forEach((w) => w.postMessage({ tipo: "interfon" }))).catch(() => null);
  if (atendidas.has(clave)) {
    // Ya la atendió y el servidor aún no lo sabía. Todo envío debe dejar un aviso a la vista, así que va sin sonido.
    if ((await visibles(d)).length) return;
    return enSilencio(d);
  }
  const fin = Date.now() + Math.min(d.segundos || 0, 60) * 1000;
  const activa = sonando.get(clave);
  if (activa) {
    activa.fin = Math.max(activa.fin, fin);
    if (Date.now() - activa.ultimo < DORMIDA_MS) return;
    activa.ultimo = Date.now();
    return sonar(d);
  }
  await sonar(d);
  if (!d.segundos || !puedeRepetir()) return;
  const estado = { fin, ultimo: Date.now() };
  sonando.set(clave, estado);
  try {
    await repetir(d, clave, estado);
  } finally {
    sonando.delete(clave);
  }
}

/** Repite el sonido cada 2 segundos mientras el servidor confirme, cada vez, que la llamada sigue en espera. */
async function repetir(d, clave, estado) {
  let ultima = null;
  while (true) {
    await dormir(estado.ultimo + CADA_MS - Date.now());
    if (atendidas.has(clave)) return;
    if (Date.now() >= estado.fin) break;
    const inicio = Date.now();
    const respuesta = d.prueba ? { suena: true } : await preguntar(d);
    if (atendidas.has(clave)) return;
    if (respuesta && !respuesta.suena) {
      ultima = respuesta;
      break;
    }
    // Sin red no se sabe si ya contestaron: esa vez no suena, y se vuelve a preguntar.
    const suena = respuesta && Date.now() < estado.fin && !(!d.prueba && appALaVista(await ventanas(), d));
    estado.ultimo = inicio;
    if (!suena) continue;
    await sonar(d);
    // La tocó justo mientras se repetía: se quita el aviso que acaba de volver a salir.
    if (atendidas.has(clave)) return (await visibles(d)).forEach((n) => claveDe(n.data) === clave && n.close());
  }
  // Se deja un aviso sin sonido en lugar del que sonaba. Si ya no está el de este intento, no se pone nada.
  if (!(await visibles(d)).some((n) => claveDe(n.data) === clave) || atendidas.has(clave)) return;
  if (d.prueba) return enSilencio(d);
  if (d.casa) return enSilencio({ ...d, titulo: ultima && !ultima.perdida ? "Terminó la llamada de una casa" : "Llamada perdida de una casa", cuerpo: "Toca para ver cuál." });
  if (ultima && !ultima.perdida) return enSilencio({ ...d, titulo: "Terminó la llamada de la caseta", cuerpo: "Toca para ver en qué quedó." }, { actions: [] });
  return enSilencio({ ...d, titulo: "Llamada perdida de la caseta" });
}

/** null: no se pudo saber. No lleva la sesión: basta el identificador de la llamada. */
async function preguntar(d) {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), 1500);
  try {
    const r = await fetch(`/api/interfon/suena?${d.casa ? "casa" : "id"}=${d.casa || d.llamada}`, { cache: "no-store", credentials: "omit", redirect: "error", signal: corte.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

self.addEventListener("notificationclose", (event) => {
  const clave = claveDe(event.notification.data);
  if (clave) atendidas.add(clave);
});

const RESULTADO = {
  autorizada: "Autorizaste la entrada.",
  no_autorizada: "No autorizaste la entrada.",
};

/** Respuesta desde los botones del aviso. Si algo falla (sesión vencida, sin red), se abre la app para responder ahí. */
async function responder(llamada, autoriza, url) {
  try {
    const r = await fetch("/api/interfon/responder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "manual",
      body: JSON.stringify({ llamada, autoriza }),
    });
    const d = r.ok ? await r.json() : null;
    if (d && d.resultado === "ok") {
      return self.registration.showNotification("Caseta", { body: RESULTADO[d.estado], icon: "/icon-192.png", badge: "/icon-192.png", tag: `interfon-${llamada}`, data: { url } });
    }
  } catch {}
  return abrir(url);
}

self.addEventListener("notificationclick", (event) => {
  const clave = claveDe(event.notification.data);
  if (clave) atendidas.add(clave); // antes que nada: deja de sonar aunque la respuesta tarde
  event.notification.close();
  const { url = "/residente", llamada } = event.notification.data || {};
  if (llamada && (event.action === "autorizar" || event.action === "no_autorizar")) {
    event.waitUntil(responder(llamada, event.action === "autorizar", url));
    return;
  }
  event.waitUntil(abrir(url));
});

function abrir(url) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) {
      if ("focus" in w) {
        w.navigate(url);
        return w.focus();
      }
    }
    return self.clients.openWindow(url);
  });
}
