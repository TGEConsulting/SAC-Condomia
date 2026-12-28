import { guardarSuscripcion } from "./push-acciones";

export const LLAVE = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function aBytes(base64: string) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const bin = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export const admiteAvisos = () => !!LLAVE && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** ¿El registro se hizo con la llave actual? Con otra, el servicio de avisos rechaza todo y el teléfono no se entera. */
function conLlaveActual(sub: PushSubscription) {
  const usada = sub.options?.applicationServerKey;
  if (!usada) return true; // el navegador no lo dice
  const actual = aBytes(LLAVE);
  const previa = new Uint8Array(usada);
  return previa.length === actual.length && previa.every((b, i) => b === actual[i]);
}

type Pistas = { getHighEntropyValues?: (p: string[]) => Promise<{ model?: string }> };
/** El modelo del celular, si el navegador lo dice (Chrome en Android). Sirve para no avisar dos veces donde también está la app. */
export const modeloDelCelular = async () => (navigator as Navigator & { userAgentData?: Pistas }).userAgentData?.getHighEntropyValues?.(["model"]).then((p) => p.model).catch(() => undefined);

const guardar = async (sub: PushSubscription) => guardarSuscripcion(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, await modeloDelCelular());

let confirmada: string | null = null;

/**
 * ¿Este teléfono recibe avisos de la cuenta que está abierta? No basta con que el navegador diga que sí: el registro también
 * debe existir en la base. Si falta, se repone solo; si no se puede (es de otra cuenta o de otra llave), hay que activarlo de nuevo.
 */
export async function avisosActivos(): Promise<boolean> {
  const reg = await navigator.serviceWorker.register("/sw.js");
  const sub = await reg.pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted" || !conLlaveActual(sub)) return false;
  if (confirmada === sub.endpoint) return true;
  // Sin red no se sabe: se deja como estaba, sin pedirle a la persona que lo active otra vez.
  const ok = await guardar(sub).catch(() => null);
  if (ok) confirmada = sub.endpoint;
  return ok !== false;
}

/** Registra el teléfono desde cero: un registro viejo puede seguir en el navegador y ya no recibir nada. */
export async function registrarAvisos(): Promise<boolean> {
  await quitarRegistroLocal();
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(LLAVE) });
  const ok = await guardar(sub);
  if (ok) confirmada = sub.endpoint;
  return ok;
}

/** Borra el registro en el navegador y devuelve su dirección, para quitarla también de la base. */
export async function quitarRegistroLocal(): Promise<string | null> {
  confirmada = null;
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!sub) return null;
  await sub.unsubscribe();
  return sub.endpoint;
}
