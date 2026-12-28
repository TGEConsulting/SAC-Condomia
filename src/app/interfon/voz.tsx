"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import type { Room } from "livekit-client";
import { buttonVariants } from "@/components/tge";
import type { Lado } from "@/lib/interfon";
import { useOcuparVoz } from "./en-voz";

/** Se baja aparte y solo en las pantallas que hablan: el resto de Condomia no carga con ella. */
const libreria = () => import("livekit-client");
/** Lo que se espera a que el otro lado termine de entrar si la casa autoriza apenas contesta. */
const ENTRA_MS = 8000;
const OTRO: Record<Lado, string> = { caseta: "la casa", casa: "la caseta" };

type Fase = "conectando" | "esperando" | "hablando" | "solo" | "fin";
/** Contestaron cuando la llamada ya no sonaba. */
export const YA_PASO = "Ya pasó el tiempo para hablar.";
const SIN_PASE: Record<string, string> = {
  ya_contestada: "Otra persona de tu casa ya está hablando con la caseta.",
  ya_respondida: "Otra persona de tu casa ya respondió.",
  cancelada: "La caseta canceló la llamada.",
  tarde: YA_PASO,
  terminada: "La conversación ya terminó.",
};

/** Mientras la casa contesta, la caseta deja listo el micrófono: así no se pierde el principio de la conversación. */
export function usePrepararVoz(activo: boolean) {
  const [sinMicrofono, setSinMicrofono] = useState(false);
  useOcuparVoz(activo);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    void libreria().catch(() => null);
    Promise.resolve(navigator.mediaDevices?.getUserMedia({ audio: true }) ?? Promise.reject())
      .then((m) => m.getTracks().forEach((t) => t.stop()))
      .catch(() => vivo && setSinMicrofono(true));
    return () => {
      vivo = false;
    };
  }, [activo]);
  return sinMicrofono;
}

/**
 * La conversación de una llamada: entra al aparecer y cuelga al quitarse. En la casa, aparecer es contestar.
 * No autoriza nada ni se graba. Si la voz falla, los botones y los mensajes siguen sirviendo.
 * `casaLlama`: la conversación es de una llamada que hizo la casa, y `id` es el de esa llamada.
 * `autorizada`: la casa ya autorizó y siguen hablando hasta que alguien cuelgue o se acabe el tiempo. Si la casa se va, ya no se le espera.
 */
export function Conversacion({ id, lado, autorizada = false, casaLlama = false, alColgar }: { id: string; lado: Lado; autorizada?: boolean; casaLlama?: boolean; alColgar?: (motivo: string | null) => void }) {
  const [fase, setFase] = useState<Fase>("conectando");
  useOcuparVoz(fase !== "fin");
  const [aviso, setAviso] = useState("");
  const [seOye, setSeOye] = useState(false);
  const [sinSonido, setSinSonido] = useState(false);
  const [mudo, setMudo] = useState(false);
  const sala = useRef<Room | null>(null);
  const bocina = useRef<HTMLDivElement>(null);
  const colgar = useRef(alColgar);
  /** Cuelga en cualquier momento, también mientras conecta: si la conexión se traba, siempre hay salida. */
  const cortar = useRef<(() => void) | null>(null);
  const decidida = useRef(autorizada);
  useEffect(() => {
    colgar.current = alColgar;
    decidida.current = autorizada;
  }, [alColgar, autorizada]);
  // Autorizaron con la casa ya fuera, o sin que llegara a entrar: no hay a quién esperar.
  useEffect(() => {
    if (!autorizada || fase === "hablando" || fase === "fin") return;
    const reloj = setTimeout(() => cortar.current?.(), fase === "solo" ? 0 : ENTRA_MS);
    return () => clearTimeout(reloj);
  }, [autorizada, fase]);

  useEffect(() => {
    const bocinas = bocina.current;
    let vivo = true;
    let limite: ReturnType<typeof setTimeout> | undefined;
    let propia: Room | null = null;
    const terminar = (motivo: string | null) => {
      if (!vivo) return;
      vivo = false;
      clearTimeout(limite);
      setFase("fin");
      setSeOye(false);
      void propia?.disconnect();
      colgar.current?.(motivo);
    };

    cortar.current = () => terminar(null);

    async function entrar() {
      const [{ Room, RoomEvent }, r] = await Promise.all([
        libreria(),
        fetch("/api/interfon/voz", { method: "POST", headers: { "Content-Type": "application/json" }, redirect: "manual", body: JSON.stringify(casaLlama ? { casaLlama: id } : { llamada: id, contestar: lado === "casa" }) }),
      ]);
      const pase = (await r.json().catch(() => ({}))) as { resultado?: string; url?: string; pase?: string; segundos?: number };
      if (!vivo) return;
      if (!r.ok || !pase.url || !pase.pase) return terminar(SIN_PASE[pase.resultado ?? ""] ?? "No se pudo conectar la voz.");

      const room = (propia = sala.current = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }));
      const contar = () => vivo && setFase((f) => (room.remoteParticipants.size ? "hablando" : f === "hablando" || f === "solo" ? "solo" : "esperando"));
      room
        // Solo hay una persona del otro lado: si vuelve a entrar, su audio reemplaza al anterior.
        .on(RoomEvent.TrackSubscribed, (pista) => bocinas?.replaceChildren(pista.attach()))
        .on(RoomEvent.ParticipantConnected, contar)
        // La caseta espera por si la casa vuelve a entrar; si se va la caseta, ya no hay con quién hablar.
        .on(RoomEvent.ParticipantDisconnected, () => (lado === "casa" ? terminar("La caseta colgó.") : decidida.current ? terminar("La casa colgó.") : contar()))
        .on(RoomEvent.ActiveSpeakersChanged, (hablan) => vivo && setSeOye(hablan.some((p) => !p.isLocal)))
        .on(RoomEvent.AudioPlaybackStatusChanged, () => vivo && setSinSonido(!room.canPlaybackAudio))
        .on(RoomEvent.Disconnected, () => terminar(null));
      limite = setTimeout(() => terminar("Se acabó el tiempo para hablar."), (pase.segundos ?? 0) * 1000);
      await room.connect(pase.url, pase.pase);
      if (!vivo) return void room.disconnect();
      contar();
      setSinSonido(!room.canPlaybackAudio);
      await room.localParticipant.setMicrophoneEnabled(true).catch(() => {
        if (!vivo) return;
        setMudo(true);
        setAviso("Tu micrófono no tiene permiso: escuchas, pero no te oyen. Permítelo en los ajustes del navegador o del celular.");
      });
    }
    entrar().catch(() => terminar("No se pudo conectar la voz."));
    return () => {
      cortar.current = null;
      vivo = false;
      clearTimeout(limite);
      sala.current = null;
      void propia?.disconnect();
      bocinas?.replaceChildren();
    };
  }, [id, lado, casaLlama]);

  async function silenciar() {
    const quedaMudo = !mudo;
    const bien = await sala.current?.localParticipant.setMicrophoneEnabled(!quedaMudo).then(() => true, () => false);
    if (!bien) return;
    setMudo(quedaMudo);
    setAviso("");
  }

  const texto: Record<Fase, string> = {
    conectando: "Conectando la voz…",
    esperando: `Esperando a ${OTRO[lado]}…`,
    hablando: `Ya puedes hablar con ${OTRO[lado]}`,
    solo: "La casa colgó. Falta que autorice o no.",
    fin: "La conversación terminó.",
  };
  return (
    <div data-voz={fase} data-se-oye={seOye || undefined} className="space-y-3 rounded-xl border-2 border-navy bg-blue-soft p-3">
      {/* Quién habla cambia a cada momento: se ve, pero el lector de pantalla solo anuncia los cambios de fase. */}
      <p aria-hidden className="flex items-center gap-2 font-extrabold">
        <Volume2 size={22} className={`shrink-0 ${seOye ? "text-accent" : "text-mute"}`} />
        {seOye ? `Habla ${OTRO[lado]}` : texto[fase]}
      </p>
      <p role="status" className="sr-only">{texto[fase]}</p>
      <div ref={bocina} hidden />
      {aviso && <p role="alert" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">{aviso}</p>}
      {sinSonido && fase !== "fin" && (
        <button type="button" onClick={() => void sala.current?.startAudio()} className={`${buttonVariants({ size: "lg" })} w-full`}>
          Toca para oír a {OTRO[lado]}
        </button>
      )}
      {fase !== "fin" && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={mudo} disabled={fase === "conectando"} onClick={() => void silenciar()} className={buttonVariants({ variant: "secondary" })}>
            {mudo ? <MicOff aria-hidden size={18} /> : <Mic aria-hidden size={18} />}
            {mudo ? "Activar micrófono" : "Silenciarme"}
          </button>
          <button type="button" onClick={() => cortar.current?.()} className={buttonVariants({ variant: "secondary" })}>
            <PhoneOff aria-hidden size={18} />
            Colgar
          </button>
        </div>
      )}
    </div>
  );
}
