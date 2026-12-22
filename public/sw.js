// Service worker de SAC Condomia: muestra las notificaciones push y abre la pantalla correspondiente.
// Sin caché: la aplicación siempre carga de la red. El manejador de «fetch» existe para que el navegador permita instalarla.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {}
  const opciones = {
    body: d.cuerpo || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: d.url || "/residente", llamada: d.llamada },
  };
  if (d.llamada) {
    // Llamada de la caseta: se queda en pantalla, y cada repetición vuelve a sonar sobre el mismo aviso.
    // Los botones solo salen donde el navegador los admite (Android); en iPhone se toca el aviso y se responde en la app.
    Object.assign(opciones, {
      tag: `interfon-${d.llamada}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [400, 200, 400, 200, 400],
      actions: [
        { action: "autorizar", title: "Autorizar" },
        { action: "no_autorizar", title: "No autorizar" },
      ],
    });
  }
  // La prueba suena igual que una llamada, sin botones: no hay nada que autorizar.
  if (d.prueba) Object.assign(opciones, { tag: "interfon-prueba", renotify: true, vibrate: [400, 200, 400, 200, 400] });
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(d.titulo || "SAC Condomia", opciones),
      // Si Condomia está abierta, la pantalla de la llamada aparece sin esperar a la siguiente consulta.
      d.llamada && self.clients.matchAll({ type: "window" }).then((ws) => ws.forEach((w) => w.postMessage({ tipo: "interfon" }))),
    ]),
  );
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
