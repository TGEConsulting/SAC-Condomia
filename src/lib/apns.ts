import "server-only";
import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { connect, type ClientHttp2Session } from "node:http2";
import { cifrar, type DatosDeAviso, type Entrega } from "@/lib/firebase";

/**
 * Avisos a la app de Condomia para iPhone (movil/ios), directo por Apple: Google no participa. Se activan solo si existen las tres
 * variables de la cuenta de desarrollador de Apple: APNS_LLAVE (el archivo .p8 completo), APNS_LLAVE_ID y APNS_EQUIPO.
 * Usa la misma tabla que la app de Android, celulares_app, sin cambios en la base.
 */
const APP = "mx.condomia.app";

type Cuenta = { llave: KeyObject; id: string; equipo: string };

function cuenta(): Cuenta | null {
  const { APNS_LLAVE: texto, APNS_LLAVE_ID: id, APNS_EQUIPO: equipo } = process.env;
  if (!texto || !id || !equipo) return null;
  try {
    return { llave: createPrivateKey(texto.replace(/\\n/g, "\n")), id, equipo };
  } catch {
    console.error("apple: APNS_LLAVE no es el archivo .p8 completo");
    return null;
  }
}
export const iphoneConfigurado = () => cuenta() !== null;

/** `ios:llamadas:avisos`: las dos direcciones que Apple le dio a ese iPhone (movil/ios, Registro.swift). `ios-prueba`: instalada desde Xcode. */
const REGISTRO = /^(ios|ios-prueba):([A-Za-z0-9_-]{20,}):([A-Za-z0-9_-]{20,})$/;
export const esIphone = (registro: string) => REGISTRO.test(registro);

/** Apple puede cambiar una de las dos direcciones y dejar la otra: los registros anteriores de ese mismo iPhone, para quitarlos. */
export function anterioresDelIphone(registro: string): string[] {
  const [, tipo, llamadas, avisos] = REGISTRO.exec(registro) ?? [];
  return tipo ? [`${tipo}:${llamadas}:%`, `${tipo}:%:${avisos}`].map((p) => p.replace(/_/g, "\\_")) : [];
}

let permiso: { valor: string; de: string; hecho: number } | null = null;

/** Apple pide renovarlo cada 20 a 60 minutos, no en cada aviso. */
function pedirPermiso(c: Cuenta): string {
  const ahora = Math.floor(Date.now() / 1000);
  if (permiso?.de === c.id && ahora - permiso.hecho < 40 * 60) return permiso.valor;
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const texto = `${parte({ alg: "ES256", kid: c.id })}.${parte({ iss: c.equipo, iat: ahora })}`;
  const firma = sign("sha256", Buffer.from(texto), { key: c.llave, dsaEncoding: "ieee-p1363" }).toString("base64url");
  permiso = { valor: `${texto}.${firma}`, de: c.id, hecho: ahora };
  return permiso.valor;
}

const sesiones = new Map<string, ClientHttp2Session>();

/** Apple pide reutilizar la conexión mientras el servidor siga encendido. */
function sesion(direccion: string): ClientHttp2Session {
  const ya = sesiones.get(direccion);
  if (ya && !ya.closed && !ya.destroyed) return ya;
  const s = connect(direccion);
  const quitar = () => sesiones.get(direccion) === s && sesiones.delete(direccion);
  s.on("error", quitar).on("close", quitar).on("goaway", quitar);
  s.setTimeout(60_000, () => s.close());
  s.unref(); // no detiene al servidor cuando ya no hay nada que mandar
  sesiones.set(direccion, s);
  return s;
}

function mandar(direccion: string, encabezados: Record<string, string>, cuerpo: string): Promise<{ codigo: number; motivo: string }> {
  return new Promise((listo, fallo) => {
    const p = sesion(direccion).request({ ":method": "POST", ...encabezados });
    let codigo = 0;
    let texto = "";
    p.setEncoding("utf8");
    p.setTimeout(5000, () => {
      p.close();
      sesiones.get(direccion)?.destroy(); // una conexión que dejó de contestar no se reutiliza
      fallo(new Error("sin respuesta"));
    });
    p.on("response", (h) => (codigo = Number(h[":status"])));
    p.on("data", (d: string) => (texto += d));
    p.on("error", fallo);
    p.on("end", () => {
      let motivo = "";
      try {
        motivo = texto ? String((JSON.parse(texto) as { reason?: unknown }).reason ?? "") : "";
      } catch {
        /* sin motivo legible */
      }
      listo({ codigo, motivo });
    });
    p.end(cuerpo);
  });
}

/** Con estos motivos esa dirección ya no sirve: desinstalaron la app, o es de otra versión. */
const YA_NO_ES = new Set(["BadDeviceToken", "DeviceTokenNotForTopic", "Unregistered", "ExpiredToken"]);

/**
 * Manda un aviso a un iPhone, cifrado con sus claves igual que los de Android: Apple lo entrega sin poder leerlo. Una llamada con voz
 * usa la dirección de llamadas y suena como llamada; lo demás, también una llamada sin voz, sale como un aviso común, porque Apple solo
 * deja sonar así a las llamadas en las que se habla. `segundos` es cuánto espera Apple si no hay señal.
 */
export async function mandarAIphone(celular: { registro: string; p256dh: string; auth: string }, datos: DatosDeAviso, segundos: number): Promise<Entrega> {
  const c = cuenta();
  const [, tipo, llamadas, avisos] = REGISTRO.exec(celular.registro) ?? [];
  if (!c || !tipo) return "error";
  let cifrado: string;
  try {
    cifrado = cifrar(datos, celular);
  } catch {
    console.error("apple: no se pudo cifrar un aviso y no se mandó"); // sin el error: podría citar el texto
    return "error";
  }
  const suena = datos.prueba === "1" || (!!datos.llamada && datos.voz === "1");
  // Lo único legible del aviso es este texto general: la app lo cambia por el suyo al abrirlo (movil/ios, Avisos/Servicio.swift).
  const cuerpo = suena
    ? { aps: {}, cifrado }
    : { aps: { alert: { title: "Condomia", body: "Tienes un aviso de Condomia. Ábrelo para verlo." }, sound: "default", "mutable-content": 1, ...(datos.llamada ? { "interruption-level": "time-sensitive" } : {}) }, cifrado };
  try {
    // APNS_URL solo se usa en las pruebas (pruebas/iphone).
    const { codigo, motivo } = await mandar(
      process.env.APNS_URL ?? `https://api.${tipo === "ios-prueba" ? "sandbox." : ""}push.apple.com`,
      {
        ":path": `/3/device/${Buffer.from(suena ? llamadas : avisos, "base64url").toString("hex")}`,
        authorization: `bearer ${pedirPermiso(c)}`,
        "apns-topic": suena ? `${APP}.voip` : APP,
        "apns-push-type": suena ? "voip" : "alert",
        "apns-priority": "10",
        "apns-expiration": String(Math.floor(Date.now() / 1000) + segundos),
      },
      JSON.stringify(cuerpo),
    );
    if (codigo === 200) return "aceptado";
    if (codigo === 410 || YA_NO_ES.has(motivo)) return "sin_registro";
    if (motivo === "ExpiredProviderToken") permiso = null;
    console.error("apple: aviso rechazado", codigo, motivo);
  } catch (e) {
    console.error("apple: no se pudo mandar", e instanceof Error ? e.message : "");
  }
  return "error";
}
