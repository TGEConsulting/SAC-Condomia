// Hace de condomia.mx y de la caseta para las pruebas de la app de iPhone, en la misma Mac que las corre. Nada sale a internet.
// Necesita «livekit-server --dev» en :7880 y las librerías que instala .github/workflows/movil-iphone.yml.
import http from "node:http";
import { AudioFrame, AudioSource, AudioStream, LocalAudioTrack, Room, RoomEvent, TrackKind, TrackPublishOptions, TrackSource } from "@livekit/rtc-node";
import { AccessToken } from "livekit-server-sdk";
import webpush from "web-push";

const VOZ = "ws://127.0.0.1:7880";
/** Por llamada: qué debe contestar Condomia, qué pidió la app y la caseta que está en la conversación. */
const llamadas = new Map();
const de = (id) => llamadas.get(id) ?? llamadas.set(id, { pedidos: [] }).get(id);

async function pase(id, lado, segundos) {
  const t = new AccessToken("devkey", "secret", { identity: lado, ttl: Math.max(60, segundos) });
  t.addGrant({ roomJoin: true, room: `interfon-${id}`, canSubscribe: true, canPublish: true });
  return t.toJwt();
}

/** La caseta entra y manda una «voz» de sílabas graves: a un tono fijo lo trataría como ruido. */
async function entra(id) {
  const c = de(id), sala = new Room();
  c.oye = { muestras: 0, mayor: 0 };
  sala.on(RoomEvent.TrackSubscribed, async (pista) => {
    if (pista.kind !== TrackKind.KIND_AUDIO) return;
    for await (const f of new AudioStream(pista)) {
      c.oye.muestras += f.data.length;
      for (const v of f.data) c.oye.mayor = Math.max(c.oye.mayor, Math.abs(v));
    }
  });
  // La Mac de las pruebas a veces va tan lenta que la primera conexión se vence.
  for (let i = 0; ; i++) {
    try {
      await sala.connect(VOZ, await pase(id, "caseta", 120), { autoSubscribe: true, dynacast: false });
      break;
    } catch (e) {
      if (i === 2) throw e;
    }
  }
  const hz = 48000, fuente = new AudioSource(hz, 1);
  await sala.localParticipant.publishTrack(LocalAudioTrack.createAudioTrack("voz", fuente), new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE }));
  c.sala = sala;
  void (async () => {
    for (let i = 0, fase = 0; c.sala === sala; ) {
      const d = new Int16Array(hz / 100);
      for (let j = 0; j < d.length; j++, i++) {
        const t = i / hz, silaba = (t * 4) % 1;
        fase += (2 * Math.PI * (130 + 40 * Math.sin(t * 2.3))) / hz;
        let v = 0;
        for (let k = 1; k <= 18; k++) v += Math.sin(k * fase) / k;
        d[j] = Math.max(-1, Math.min(1, v * 0.35 * (silaba < 0.77 ? Math.sin(Math.PI * Math.min(1, silaba * 1.3)) ** 0.7 : 0))) * 26000;
      }
      await fuente.captureFrame(new AudioFrame(d, hz, 1, d.length));
    }
  })().catch((e) => console.log("la caseta dejó de hablar", String(e)));
}

const ordenes = {
  control: ({ llamada, ...d }) => void Object.assign(de(llamada), { suena: true, voz: 404, resultado: "ok", estado: "autorizada", responder: 200, segundos: 120, url: VOZ }, d),
  pidieron: ({ llamada }) => ({ pedidos: de(llamada).pedidos }),
  cifrar: ({ p256dh, auth, datos }) => ({ cifrado: webpush.encrypt(p256dh, auth, Buffer.from(JSON.stringify(datos).padEnd(2048)), "aes128gcm").cipherText.toString("base64url") }),
  entra: ({ llamada }) => entra(llamada),
  oye: ({ llamada }) => de(llamada).oye ?? {},
  sale: async ({ llamada }) => {
    const c = de(llamada), s = c.sala;
    c.sala = null;
    await s?.disconnect();
  },
};

http
  .createServer(async (q, r) => {
    let cuerpo = "";
    for await (const c of q) cuerpo += c;
    const fin = (codigo, d, mas = {}) => (r.writeHead(codigo, { "content-type": "application/json", ...mas }), r.end(JSON.stringify(d ?? {})));
    const url = new URL(q.url, "http://127.0.0.1"), ruta = url.pathname;
    try {
      if (q.method === "GET" && ruta === "/api/interfon/suena") {
        const c = de(url.searchParams.get("id"));
        return fin(200, { suena: !!c.suena, perdida: !!c.perdida });
      }
      if (q.method === "GET") {
        r.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return r.end(`<!doctype html><html lang="es"><meta name="viewport" content="width=device-width, viewport-fit=cover"><title>Condomia</title><body style="font:20px system-ui;padding:80px 20px"><h1>Condomia de prueba</h1><p>${ruta.replace(/[^\w/-]/g, "")}</p>`);
      }
      const d = cuerpo ? JSON.parse(cuerpo) : {};
      const orden = ordenes[ruta.slice(1)];
      if (orden) return fin(200, await orden(d));
      const c = de(d.llamada);
      c.pedidos.push({ ruta, ...d, origen: q.headers.origin, galletas: q.headers.cookie ?? "" });
      if (ruta === "/api/interfon/responder") {
        return fin(c.responder, { resultado: "ok", estado: c.estado }, { "set-cookie": "sb-prueba-auth-token=renovada; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax" });
      }
      if (ruta === "/api/interfon/voz") {
        if (c.voz === 307) return fin(307, {}, { location: "/login" });
        if (c.voz !== 200) return fin(c.voz, { resultado: c.resultado });
        c.suena = false;
        return fin(200, { resultado: "ok", url: c.url, pase: await pase(d.llamada, "casa", c.segundos), segundos: c.segundos });
      }
      fin(404);
    } catch (e) {
      console.log(ruta, String(e?.stack ?? e));
      fin(500, { error: String(e) });
    }
  })
  .listen(8787, "127.0.0.1", () => console.log("Condomia de prueba en :8787"));
