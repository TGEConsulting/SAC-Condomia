import "server-only";
import { AccessToken, RoomConfiguration, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import type { Lado } from "@/lib/interfon";
import { moduloActivo } from "@/lib/modulos";

/**
 * Voz del interfón (LiveKit). Se activa solo si existen LIVEKIT_URL (wss://…), LIVEKIT_API_KEY y LIVEKIT_API_SECRET, y solo en
 * los condominios que tienen encendidos «Interfón de caseta» y «Voz del interfón» en el Panel maestro. Donde falte algo, el
 * interfón funciona como siempre, con botones. Va con supabase/migrations/interfon_voz.sql.
 */
export function servicio() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: llave, LIVEKIT_API_SECRET: secreto } = process.env;
  return url && llave && secreto ? { url, llave, secreto } : null;
}
export const vozConfigurada = () => servicio() !== null;
/** ¿Se puede hablar en este condominio? */
export const vozActiva = (modulos: Record<string, boolean> | null | undefined) => vozConfigurada() && moduloActivo(modulos, "interfon") && moduloActivo(modulos, "interfon_voz");

const sala = (llamada: string) => `interfon-${llamada}`;

/**
 * El pase para entrar a una sola conversación: solo micrófono, sin video ni datos, y caduca con la llamada.
 * No lleva casa, nombre ni cuenta: del otro lado solo hay «caseta» y «casa». Quien ya estaba con ese mismo lado sale al
 * entrar otro equipo, así que nunca escuchan más de dos.
 */
export async function paseDeVoz(llamada: string, lado: Lado, segundos: number) {
  const s = servicio();
  if (!s) return null;
  const pase = new AccessToken(s.llave, s.secreto, { identity: lado, ttl: Math.max(5, segundos) });
  pase.addGrant({ roomJoin: true, room: sala(llamada), canSubscribe: true, canPublish: true, canPublishSources: [TrackSource.MICROPHONE], canPublishData: false });
  // En cuanto salen los dos, la sala se cierra sola.
  pase.roomConfig = new RoomConfiguration({ maxParticipants: 2, emptyTimeout: 30, departureTimeout: 5 });
  return { url: s.url, pase: await pase.toJwt(), segundos };
}

/** Saca a los dos lados: no autorizaron o la caseta canceló. Si falla no importa, cada pantalla cuelga por su cuenta. */
export async function terminarVoz(llamada: string) {
  const s = servicio();
  if (!s) return;
  await new RoomServiceClient(s.url.replace(/^ws/, "http"), s.llave, s.secreto, { requestTimeout: 5 }).deleteRoom(sala(llamada)).catch(() => null);
}
