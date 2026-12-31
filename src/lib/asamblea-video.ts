import "server-only";
import { createHash } from "node:crypto";
import { AccessToken, RoomConfiguration, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { moduloActivo } from "@/lib/modulos";
import { servicio, vozConfigurada } from "@/lib/voz";

/**
 * Videoconferencia en Asambleas. Usa el mismo servicio que la voz del interfón (LiveKit) y se enciende por condominio en el Panel
 * maestro. Aquí solo se firman los pases y se manda en la sala; quién puede entrar lo decide la base (asamblea_video.sql).
 * El video no se graba ni pasa por la base. Ver docs/ASAMBLEA_VIDEO.md.
 */
export const videoActivo = (modulos: Record<string, boolean> | null | undefined) =>
  vozConfigurada() && moduloActivo(modulos, "asambleas") && moduloActivo(modulos, "asamblea_video");

/** Lo más que dura una sala abierta, igual que en la base. */
export const HORAS_SALA = 8;
/** Casas que caben a la vez. Deja libres conexiones para el interfón en el plan gratis (100 en total). */
const cupo = () => Math.max(1, Number(process.env.ASAMBLEA_MAX_CONEXIONES) || 90);
const sala = (asamblea: string) => `asamblea-${asamblea}`;
const PUBLICAR = [TrackSource.CAMERA, TrackSource.MICROPHONE];

const cliente = () => {
  const s = servicio();
  return s && new RoomServiceClient(s.url.replace(/^ws/, "http"), s.llave, s.secreto, { requestTimeout: 5 });
};

/** Identidad dentro de la sala: el número de casa y una marca que no dice quién es la cuenta. */
export function identidadDe(asamblea: string, usuario: string, casa: string | null) {
  const marca = createHash("sha256").update(`${asamblea}:${usuario}`).digest("hex").slice(0, 8);
  return casa ? `casa-${casa}-${marca}` : `mesa-${marca}`;
}

/** ¿Cabe una casa más? Si el servicio no contesta se deja intentar. */
export async function hayLugar(asamblea: string, identidad: string) {
  const personas = await cliente()?.listParticipants(sala(asamblea)).catch(() => []);
  return !personas || personas.length < cupo() || personas.some((p) => p.identity === identidad);
}

/** El pase para entrar. La administración entra con voz, cámara y pantalla; una casa, solo a ver y oír hasta que le den la palabra. */
export async function paseDeSala(asamblea: string, identidad: string, segundos: number) {
  const s = servicio();
  if (!s) return null;
  const mesa = identidad.startsWith("mesa-");
  const pase = new AccessToken(s.llave, s.secreto, { identity: identidad, ttl: Math.max(60, segundos) });
  pase.addGrant({
    roomJoin: true,
    room: sala(asamblea),
    canSubscribe: true,
    canPublish: mesa,
    canPublishSources: mesa ? [...PUBLICAR, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO] : PUBLICAR,
    canPublishData: false,
  });
  // Cinco lugares más que el cupo de las casas, para que la administración siempre pueda entrar.
  pase.roomConfig = new RoomConfiguration({ maxParticipants: cupo() + 5, emptyTimeout: 600, departureTimeout: 120 });
  return { url: s.url, pase: await pase.toJwt(), segundos };
}

export const pedirPalabra = (asamblea: string, identidad: string, pide: boolean) =>
  cliente()?.updateParticipant(sala(asamblea), identidad, { attributes: { mano: pide ? String(Date.now()) : "" } });

/** Da o quita la palabra. Al quitarla, el servicio corta la voz y la cámara de esa casa aunque su pantalla no haga caso. */
export const darPalabra = (asamblea: string, identidad: string, dar: boolean) =>
  cliente()?.updateParticipant(sala(asamblea), identidad, {
    attributes: { mano: "", palabra: dar ? "1" : "" },
    permission: { canSubscribe: true, canPublish: dar, canPublishData: false, canPublishSources: PUBLICAR },
  });

/** Avisa a las pantallas de la sala que algo cambió (se abrió o cerró una votación) y que lo vuelvan a pedir. */
export async function avisarSala(asamblea: string) {
  await cliente()?.updateRoomMetadata(sala(asamblea), String(Date.now())).catch(() => null);
}

/** Saca a todos y deja de gastar minutos. Si no hay sala, no pasa nada. */
export async function cerrarSala(asamblea: string) {
  await cliente()?.deleteRoom(sala(asamblea)).catch(() => null);
}
