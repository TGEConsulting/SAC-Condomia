"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Hand, Mic, MicOff, MonitorUp, PhoneOff, Users, Video, VideoOff } from "lucide-react";
import type { Participant, RemoteTrack, Room, Track } from "livekit-client";
import { Button, buttonVariants } from "@/components/tge";
import { Enlace } from "@/app/enlace";
import { useOcuparVoz } from "@/app/interfon/en-voz";
import { etiquetaDe } from "@/lib/asambleas";

/** Se baja aparte y solo al entrar a la sala: el resto de Condomia no carga con ella. */
const libreria = () => import("livekit-client");
type Fase = "antes" | "conectando" | "dentro" | "fuera";

const pedir = (asamblea: string, datos: Record<string, unknown>) =>
  fetch("/api/asamblea/video", { method: "POST", headers: { "Content-Type": "application/json" }, redirect: "manual", body: JSON.stringify({ asamblea, ...datos }) })
    .then(async (r) => ({ bien: r.ok, ...((await r.json().catch(() => ({}))) as { error?: string; url?: string; pase?: string; segundos?: number }) }))
    .catch(() => ({ bien: false, error: "No hay conexión. Intenta otra vez.", url: undefined, pase: undefined, segundos: undefined }));

/** Lo que muestra o dice una persona ahora. */
const pista = (p: Participant, fuente: Track.Source) => {
  const t = p.getTrackPublication(fuente);
  return t?.track && !t.isMuted ? t.track : undefined;
};

/** Un cuadro de video. Sin cámara encendida muestra quién habla. */
function Cuadro({ persona, fuente, propio, grande }: { persona: Participant; fuente: "camera" | "screen_share"; propio?: boolean; grande?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const imagen = pista(persona, fuente as Track.Source);
  const conVoz = !!pista(persona, "microphone" as Track.Source);
  const nombre = etiquetaDe(persona.identity);
  useEffect(() => {
    const v = video.current;
    if (!v || !imagen) return;
    imagen.attach(v);
    return () => void imagen.detach(v);
  }, [imagen]);
  return (
    <figure
      data-cuadro={persona.identity}
      data-imagen={imagen ? "si" : "no"}
      className={`relative min-h-0 min-w-0 overflow-hidden rounded-lg bg-black outline-2 -outline-offset-2 ${persona.isSpeaking ? "outline-[#8cc56f]" : "outline-transparent"} ${grande ? "col-span-full row-span-2" : ""}`}
    >
      {imagen ? (
        // La propia cámara se ve como en un espejo; la pantalla compartida se ve completa.
        <video ref={video} autoPlay playsInline muted className={`size-full ${fuente === "camera" ? "object-cover" : "object-contain"} ${propio && fuente === "camera" ? "-scale-x-100" : ""}`} />
      ) : (
        <div className="flex size-full items-center justify-center p-2 text-center text-lg font-extrabold text-white">{nombre}</div>
      )}
      <figcaption className="absolute bottom-1 left-1 flex max-w-[calc(100%-0.5rem)] items-center gap-1 rounded bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
        {fuente === "camera" && (conVoz ? <Mic aria-hidden size={12} /> : <MicOff aria-label="Micrófono apagado" size={12} />)}
        <span className="truncate">{fuente === "screen_share" ? `Pantalla de ${nombre}` : propio ? `${nombre} (tú)` : nombre}</span>
      </figcaption>
    </figure>
  );
}

/**
 * La Asamblea en una sola pantalla: el video arriba (o a la izquierda en computadora) y la votación siempre a la vista.
 * `children` es la votación, que arma el servidor: se vuelve a pedir cuando la administración abre o cierra un punto, sin salir de la llamada.
 * Una casa entra a ver y oír; habla cuando la administración le da la palabra.
 */
export function Sala({ asamblea, titulo, mesa, abierta, casa, volver, cadaSegundos, children }: {
  asamblea: string;
  titulo: string;
  /** Entra como administración: modera, comparte pantalla y tiene la palabra. */
  mesa: boolean;
  /** La videoconferencia está abierta ahora. */
  abierta: boolean;
  casa?: string;
  volver: string;
  /** Cada cuánto se vuelve a pedir la votación aunque nadie avise de un cambio. */
  cadaSegundos: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>("antes");
  const [aviso, setAviso] = useState("");
  const [sinSonido, setSinSonido] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [room, setRoom] = useState<Room | null>(null);
  const [, repintar] = useReducer((n: number) => n + 1, 0);
  const bocinas = useRef<HTMLDivElement>(null);
  const actual = useRef<Room | null>(null);
  const limite = useRef<ReturnType<typeof setTimeout>>(undefined);
  useOcuparVoz(fase === "dentro");

  // La votación se mantiene al día también antes de entrar al video o si se corta.
  useEffect(() => {
    const reloj = setInterval(() => !document.hidden && router.refresh(), cadaSegundos * 1000);
    const alVolver = () => !document.hidden && router.refresh();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [router, cadaSegundos]);

  // La pantalla del celular no se apaga mientras dura la videoconferencia, donde el navegador lo permite.
  useEffect(() => {
    if (fase !== "dentro") return;
    let candado: WakeLockSentinel | undefined;
    const poner = () => document.visibilityState === "visible" && void navigator.wakeLock?.request("screen").then((c) => (candado = c), () => null);
    poner();
    document.addEventListener("visibilitychange", poner);
    return () => {
      document.removeEventListener("visibilitychange", poner);
      void candado?.release();
    };
  }, [fase]);

  const salir = useCallback((motivo: string) => {
    clearTimeout(limite.current);
    const r = actual.current;
    actual.current = null;
    void r?.disconnect();
    setRoom(null);
    setAviso(motivo);
    setFase("fuera");
  }, []);
  // Al dejar la pantalla se cuelga y se sueltan cámara y micrófono.
  useEffect(() => () => {
    clearTimeout(limite.current);
    void actual.current?.disconnect();
    actual.current = null;
  }, []);

  async function entrar() {
    setFase("conectando");
    setAviso("");
    const [lk, r] = await Promise.all([libreria().catch(() => null), pedir(asamblea, { accion: "entrar" })]);
    if (!lk || !r.bien || !r.url || !r.pase) return salir(r.error ?? "No se pudo entrar. Intenta otra vez.");
    const { Room, RoomEvent, DisconnectReason, VideoPresets, ScreenSharePresets, AudioPresets } = lk;
    const sala = new Room({
      // Cada quien baja solo lo que ve y al tamaño en que lo ve. 360p basta para un cuadro y cuida los datos del celular y el costo.
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: { resolution: VideoPresets.h360.resolution, facingMode: "user" },
      publishDefaults: { videoEncoding: VideoPresets.h360.encoding, videoSimulcastLayers: [VideoPresets.h180], screenShareEncoding: ScreenSharePresets.h720fps5.encoding, audioPreset: AudioPresets.speech },
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    actual.current = sala;
    const mia = () => actual.current === sala;
    const pintar = () => mia() && repintar();
    sala
      .on(RoomEvent.TrackSubscribed, (t: RemoteTrack) => {
        if (t.kind === "audio") bocinas.current?.append(t.attach());
        pintar();
      })
      .on(RoomEvent.TrackUnsubscribed, (t: RemoteTrack) => {
        if (t.kind === "audio") t.detach().forEach((x) => x.remove());
        pintar();
      })
      .on(RoomEvent.ParticipantConnected, pintar)
      .on(RoomEvent.ParticipantDisconnected, pintar)
      .on(RoomEvent.TrackMuted, pintar)
      .on(RoomEvent.TrackUnmuted, pintar)
      .on(RoomEvent.LocalTrackPublished, pintar)
      .on(RoomEvent.LocalTrackUnpublished, pintar)
      .on(RoomEvent.ActiveSpeakersChanged, pintar)
      .on(RoomEvent.ParticipantAttributesChanged, pintar)
      .on(RoomEvent.ParticipantPermissionsChanged, () => {
        // Le quitaron la palabra: se sueltan cámara y micrófono, no solo se dejan de mandar.
        const yo = sala.localParticipant;
        if (!yo.permissions?.canPublish) yo.trackPublications.forEach((t) => t.track && void yo.unpublishTrack(t.track, true));
        pintar();
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => mia() && setSinSonido(!sala.canPlaybackAudio))
      // Se abrió o cerró una votación, o cambió el estado de la Asamblea.
      .on(RoomEvent.RoomMetadataChanged, () => mia() && router.refresh())
      .on(RoomEvent.Reconnected, () => mia() && router.refresh())
      .on(RoomEvent.Disconnected, (motivo) => {
        if (!mia()) return;
        salir(motivo === DisconnectReason.ROOM_DELETED ? "La administración terminó la videoconferencia." : motivo === DisconnectReason.DUPLICATE_IDENTITY ? "Entraste con esta misma cuenta en otro equipo." : "Se cortó la videoconferencia. Puedes volver a entrar.");
        router.refresh();
      });
    try {
      await sala.connect(r.url, r.pase);
    } catch {
      if (mia()) salir("No se pudo conectar la videoconferencia. Revisa tu internet e intenta otra vez.");
      return;
    }
    if (!mia()) return void sala.disconnect();
    limite.current = setTimeout(() => salir("Se acabó el tiempo de la videoconferencia."), Math.min((r.segundos ?? 0) * 1000, 2 ** 31 - 1));
    setSinSonido(!sala.canPlaybackAudio);
    setRoom(sala);
    setFase("dentro");
    router.refresh(); // ya quedó la asistencia de la casa
  }

  /** Cámara, micrófono o pantalla. Si el celular no da permiso, se dice cómo darlo. */
  async function mover(que: "mic" | "camara" | "pantalla") {
    const yo = room?.localParticipant;
    if (!yo || ocupado) return;
    setOcupado(true);
    setAviso("");
    try {
      if (que === "mic") await yo.setMicrophoneEnabled(!yo.isMicrophoneEnabled);
      else if (que === "camara") await yo.setCameraEnabled(!yo.isCameraEnabled);
      else await yo.setScreenShareEnabled(!yo.isScreenShareEnabled, { contentHint: "detail" });
    } catch (e) {
      // Cerrar la ventana de elegir pantalla no es una falla.
      if (que !== "pantalla") setAviso(e instanceof Error && e.name === "NotFoundError" ? "Este equipo no tiene cámara o micrófono." : `Falta el permiso ${que === "mic" ? "del micrófono" : "de la cámara"}. Permítelo en los ajustes del navegador o del celular.`);
    }
    setOcupado(false);
    repintar();
  }
  async function mandar(datos: Record<string, unknown>) {
    setAviso("");
    const r = await pedir(asamblea, datos);
    if (!r.bien) setAviso(r.error ?? "No se pudo. Intenta otra vez.");
  }

  const yo = room?.localParticipant;
  const otros = room ? [...room.remoteParticipants.values()] : [];
  const todos = yo ? [yo as Participant, ...otros] : [];
  const pantalla = todos.find((p) => pista(p, "screen_share" as Track.Source));
  const conCamara = (p: Participant) => !!pista(p, "camera" as Track.Source);
  const conVoz = (p: Participant) => !!pista(p, "microphone" as Track.Source);
  // Al frente, quien tiene cámara o voz encendida. Primero la administración, después quien habla.
  const alFrente = todos.filter((p) => conCamara(p) || conVoz(p)).sort((a, b) => Number(b.identity.startsWith("mesa-")) - Number(a.identity.startsWith("mesa-")) || Number(b.isSpeaking) - Number(a.isSpeaking)).slice(0, pantalla ? 3 : 6);
  const manos = otros.filter((p) => p.attributes.mano).sort((a, b) => Number(a.attributes.mano) - Number(b.attributes.mano));
  const conPalabra = otros.filter((p) => p.attributes.palabra);
  const casas = [...new Set(todos.filter((p) => p.identity.startsWith("casa-")).map((p) => etiquetaDe(p.identity)))].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  const puedoHablar = mesa || !!yo?.permissions?.canPublish;
  const miMano = !!yo?.attributes.mano;
  const boton = (activo: boolean) => `${buttonVariants({ variant: activo ? "primary" : "secondary" })} flex-1 px-2 sm:flex-none sm:px-4`;

  return (
    <div data-no-swipe data-sala={fase} className="fixed inset-0 z-[45] flex flex-col bg-bg pt-[env(safe-area-inset-top)] lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_minmax(0,1fr)]">
      {/* A la derecha queda libre el lugar del botón claro/oscuro, que va encima de todas las pantallas. */}
      <header className="flex min-h-[4.75rem] items-center justify-between gap-3 border-b border-borde-barra bg-barra py-2 pl-4 pr-[4.75rem] text-sobre-barra lg:col-span-2">
        <h1 className="min-w-0 truncate text-base font-extrabold">{titulo}</h1>
        <div className="flex shrink-0 items-center gap-3 text-sm font-semibold">
          {room && (
            <span className="flex items-center gap-1" title={casas.join(", ")}>
              <Users aria-hidden size={16} /> {todos.length} <span className="sr-only">personas conectadas</span>
            </span>
          )}
          <Enlace href={volver} className="inline-flex min-h-11 items-center underline">
            Salir
          </Enlace>
        </div>
      </header>

      <section aria-label="Videoconferencia" className="flex shrink-0 flex-col gap-2 border-b border-line p-2 lg:min-h-0 lg:border-b-0 lg:border-r lg:p-4">
        {fase !== "dentro" ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg bg-black/90 p-5 text-center text-white lg:flex-1">
            {aviso && <p role="alert" className="font-semibold">{aviso}</p>}
            {abierta ? (
              <>
                <p className="max-w-md text-sm">
                  {mesa ? "Entras con cámara y micrófono apagados." : `Entras a ver y oír, con cámara y micrófono apagados. Al entrar queda registrada la asistencia de la casa ${casa}.`} No se graba.
                </p>
                <Button size="lg" variant="accent" disabled={fase === "conectando"} onClick={() => void entrar()}>
                  <Video aria-hidden /> {fase === "conectando" ? "Conectando…" : fase === "fuera" ? "Volver a entrar" : "Entrar a la videoconferencia"}
                </Button>
              </>
            ) : (
              !aviso && <p className="text-sm">La videoconferencia no está abierta. Cuando la administración la abra, aquí aparece el botón para entrar.</p>
            )}
          </div>
        ) : (
          <div className={`grid aspect-video max-h-[38dvh] gap-1 rounded-lg bg-black p-1 lg:aspect-auto lg:max-h-none lg:min-h-0 lg:flex-1 ${pantalla ? "grid-cols-3 grid-rows-3" : alFrente.length > 4 ? "grid-cols-3 grid-rows-2" : alFrente.length > 2 ? "grid-cols-2 grid-rows-2" : alFrente.length === 2 ? "grid-cols-2" : ""}`}>
            {pantalla && <Cuadro persona={pantalla} fuente="screen_share" grande />}
            {alFrente.map((p) => <Cuadro key={p.identity} persona={p} fuente="camera" propio={p === yo} />)}
            {!pantalla && alFrente.length === 0 && <p className="flex items-center justify-center p-4 text-center text-sm font-semibold text-white">Estás dentro. Todavía nadie tiene la cámara ni el micrófono encendidos.</p>}
          </div>
        )}
        <div ref={bocinas} hidden />

        {fase === "dentro" && (
          <>
            {aviso && <p role="alert" className="rounded-lg bg-amber-soft p-2 text-sm font-semibold">{aviso}</p>}
            {sinSonido && (
              <Button size="lg" onClick={() => void room?.startAudio()}>
                Toca para oír la Asamblea
              </Button>
            )}
            {!mesa && puedoHablar && <p role="status" className="text-sm font-extrabold text-accent">Tienes la palabra. {yo?.isMicrophoneEnabled ? "Ya te oyen." : "Enciende tu micrófono para que te oigan."}</p>}
            <div className="flex flex-wrap gap-2 lg:justify-center">
              {puedoHablar ? (
                <>
                  <button type="button" aria-pressed={yo?.isMicrophoneEnabled} disabled={ocupado} onClick={() => void mover("mic")} className={boton(!!yo?.isMicrophoneEnabled)}>
                    {yo?.isMicrophoneEnabled ? <Mic aria-hidden /> : <MicOff aria-hidden />} Micrófono
                  </button>
                  <button type="button" aria-pressed={yo?.isCameraEnabled} disabled={ocupado} onClick={() => void mover("camara")} className={boton(!!yo?.isCameraEnabled)}>
                    {yo?.isCameraEnabled ? <Video aria-hidden /> : <VideoOff aria-hidden />} Cámara
                  </button>
                  {mesa && typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia && (
                    <button type="button" aria-pressed={yo?.isScreenShareEnabled} disabled={ocupado} onClick={() => void mover("pantalla")} className={`${boton(!!yo?.isScreenShareEnabled)} max-lg:hidden`}>
                      <MonitorUp aria-hidden /> {yo?.isScreenShareEnabled ? "Dejar de compartir" : "Compartir pantalla"}
                    </button>
                  )}
                </>
              ) : (
                <button type="button" aria-pressed={miMano} onClick={() => void mandar({ accion: "mano", valor: !miMano })} className={boton(miMano)}>
                  <Hand aria-hidden /> {miMano ? "Retirar mi mano" : "Pedir la palabra"}
                </button>
              )}
              <button type="button" onClick={() => salir("Saliste de la videoconferencia. Puedes seguir votando aquí.")} className={boton(false)}>
                <PhoneOff aria-hidden /> Colgar
              </button>
            </div>
          </>
        )}
      </section>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {mesa && room && (manos.length > 0 || conPalabra.length > 0) && (
          <section aria-label="Uso de la palabra" className="space-y-2 rounded-lg border-2 border-navy bg-surface p-3">
            <h2 className="font-extrabold">Uso de la palabra</h2>
            <ul className="space-y-1">
              {conPalabra.map((p) => (
                <li key={p.identity} className="flex items-center justify-between gap-2 text-sm">
                  <span><strong>{etiquetaDe(p.identity)}</strong> tiene la palabra</span>
                  <Button variant="secondary" onClick={() => void mandar({ accion: "palabra", identidad: p.identity, valor: false })}>Quitar</Button>
                </li>
              ))}
              {manos.map((p, i) => (
                <li key={p.identity} className="flex items-center justify-between gap-2 text-sm">
                  <span>{i + 1}. <strong>{etiquetaDe(p.identity)}</strong> pide la palabra</span>
                  <Button onClick={() => void mandar({ accion: "palabra", identidad: p.identity, valor: true })}>Dar la palabra</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {children}
        {mesa && room && <p className="text-sm text-mute">En la videoconferencia: {casas.join(", ") || "todavía ninguna casa"}.</p>}
      </div>
    </div>
  );
}
