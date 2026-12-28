"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Mic, Pause, Play, RotateCcw, SendHorizontal, Trash2, Type, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/components/tge";

const MAX_SEG = 120;
/** Desde aquí se avisa que la grabación está por terminar sola. */
const AVISO_SEG = 105;
const BUCKET = "interfon_audios";
/** Texto que guarda la base en un mensaje de voz sin transcripción (interfon_enviar_audio). */
export const ETIQUETA_VOZ = "🎤 Mensaje de voz";
const enfoque = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ------------------------------------------------------------------ Emojis */

const EMOJIS = [
  "👍", "🙏", "👌", "👋", "😊", "😂", "😅", "😉", "🙂", "😁", "🤔", "😮",
  "😢", "😡", "❤️", "🎉", "👏", "✅", "❌", "⚠️", "⏰", "🚗", "🚚", "📦",
  "🍕", "🛵", "🔑", "🏠", "🚪", "🐶", "👮", "🔧", "💡", "💧", "🗑️", "📞",
];

/** Panel de emojis que se abre sobre la barra de escribir. Al tocar uno se agrega al texto. */
export function PanelEmojis({ alElegir, alCerrar }: { alElegir: (e: string) => void; alCerrar: () => void }) {
  return (
    <div role="group" aria-label="Emojis" className="border-t border-line bg-surface px-2 pb-1 pt-1">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-semibold text-mute">Toca para agregar</span>
        <button type="button" onClick={alCerrar} aria-label="Cerrar emojis" className={cn("flex size-11 items-center justify-center rounded-full active:bg-track", enfoque)}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="grid max-h-44 grid-cols-8 gap-1 overflow-y-auto">
        {EMOJIS.map((e) => (
          <button key={e} type="button" onClick={() => alElegir(e)} className={cn("flex h-11 touch-manipulation items-center justify-center rounded-lg text-2xl active:bg-track", enfoque)}>
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Reproducir */

/**
 * Globo de un mensaje de voz: pide un enlace temporal al tocar Reproducir. Solo lo obtiene quien puede leer el mensaje.
 * Si al grabar se reconoció lo que se dijo, se puede leer con «Ver lo que dijo».
 */
export function AudioMensaje({ ruta, segundos, mio, transcripcion = "" }: { ruta: string; segundos: number | null | undefined; mio: boolean; transcripcion?: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [estado, setEstado] = useState<"listo" | "cargando" | "sonando" | "sin_red" | "formato">("listo");
  const [avance, setAvance] = useState(0);
  const [verTexto, setVerTexto] = useState(false);
  const total = segundos ?? 0;

  useEffect(() => () => audio.current?.pause(), []);

  async function alternar() {
    if (estado === "sonando") return audio.current?.pause();
    if (!audio.current) {
      setEstado("cargando");
      const { data, error } = await createClient().storage.from(BUCKET).createSignedUrl(ruta, 600);
      if (error || !data) return setEstado("sin_red");
      const a = new Audio(data.signedUrl);
      a.ontimeupdate = () => setAvance(a.currentTime);
      a.onpause = () => setEstado((e) => (e === "sonando" ? "listo" : e));
      a.onended = () => {
        setEstado("listo");
        setAvance(0);
      };
      a.onplaying = () => setEstado("sonando");
      a.onerror = () => setEstado(a.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? "formato" : "sin_red");
      audio.current = a;
    }
    await audio.current.play().catch((e: unknown) => setEstado(e instanceof DOMException && e.name === "NotSupportedError" ? "formato" : "sin_red"));
  }

  const pct = total ? Math.min(100, (avance / total) * 100) : 0;
  const leyenda =
    estado === "formato"
      ? "Este teléfono no puede reproducir este audio"
      : estado === "sin_red"
        ? "No se pudo cargar. Toca para reintentar"
        : `Mensaje de voz · ${mmss(estado === "listo" && !avance ? total : avance)}`;
  return (
    <div className="min-w-52 py-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (estado === "sin_red") audio.current = null;
            void alternar();
          }}
          disabled={estado === "formato"}
          aria-label={estado === "sonando" ? "Pausar mensaje de voz" : "Reproducir mensaje de voz"}
          aria-busy={estado === "cargando"}
          className={cn("flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-full disabled:opacity-50", mio ? "bg-white text-marca-fija" : "bg-marca-fija text-white", enfoque)}
        >
          {estado === "sonando" ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden className="translate-x-px" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className={cn("h-1.5 overflow-hidden rounded-full", mio ? "bg-white/30" : "bg-track")}>
            <div className={cn("h-full rounded-full", mio ? "bg-white" : "bg-marca-fija")} style={{ width: `${pct}%` }} />
          </div>
          <p className={cn("mt-1 text-xs", mio ? "text-white/85" : "text-mute")}>{leyenda}</p>
        </div>
      </div>
      {transcripcion && (
        <>
          <button
            type="button"
            onClick={() => setVerTexto((v) => !v)}
            aria-expanded={verTexto}
            className={cn("mt-1 flex min-h-9 items-center gap-1 text-xs font-semibold underline", mio ? "text-white" : "text-navy", enfoque)}
          >
            {verTexto ? "Ocultar texto" : "Ver lo que dijo"}
            <ChevronDown size={14} aria-hidden className={verTexto ? "rotate-180" : ""} />
          </button>
          {verTexto && <p className="whitespace-pre-wrap pb-1 italic [overflow-wrap:anywhere]">«{transcripcion}»</p>}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Grabar o dictar */

type Reconocedor = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
function crearReconocedor(): Reconocedor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!C) return null;
  const r = new C();
  r.lang = "es-MX";
  r.interimResults = true;
  r.continuous = true;
  return r;
}
// mp4 primero: es el que se oye en iPhone y en Android. webm solo si el teléfono no graba mp4.
const tipoAudio = () =>
  typeof MediaRecorder === "undefined" ? "" : (["audio/mp4", "audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "");
const extension = (tipo: string) => (tipo.includes("mp4") ? "m4a" : tipo.includes("ogg") ? "ogg" : "webm");
const SIN_PERMISO = "Condomia no tiene permiso de usar el micrófono. Actívalo en los permisos del navegador.";

export type ModoVoz = null | "elegir" | "grabando" | "dictando";
type Modo = ModoVoz;
type Pendiente = { blob: Blob; segundos: number; transcripcion: string };

/**
 * Botón de micrófono. Al tocarlo se elige: dejar un mensaje de voz (que además se intenta transcribir) o dictar
 * para que se escriba solo. Si el teléfono no sabe convertir voz a texto, graba el audio directamente.
 */
export function Microfono({ condominioId, unidad, ocupado, enviarAudio, alDictar, alError, alEnviado, alCambiarModo }: {
  condominioId: string;
  unidad: string;
  ocupado: boolean;
  enviarAudio: (unidad: string, ruta: string, segundos: number, transcripcion: string) => Promise<string | null>;
  /** Lo que se va reconociendo; `final` cuando terminó de dictar. */
  alDictar: (texto: string, final: boolean) => void;
  alError: (msg: string) => void;
  alEnviado: () => void;
  alCambiarModo: (modo: ModoVoz) => void;
}) {
  const [modo, setModoBase] = useState<Modo>(null);
  const [seg, setSeg] = useState(0);
  const [subiendo, setSubiendo] = useState(false);
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const grabadora = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const inicio = useRef(0);
  const reconocedor = useRef<Reconocedor | null>(null);
  const transcrito = useRef("");
  const descartar = useRef(false);
  const puedeDictar = useRef<boolean | null>(null);
  const caja = useRef<HTMLDivElement>(null);

  const setModo = (m: Modo) => {
    setModoBase(m);
    alCambiarModo(m);
  };

  useEffect(() => {
    if (modo !== "grabando") return;
    const reloj = setInterval(() => {
      const s = (Date.now() - inicio.current) / 1000;
      setSeg(s);
      if (s >= MAX_SEG) grabadora.current?.stop();
    }, 250);
    return () => clearInterval(reloj);
  }, [modo]);

  // El menú se cierra con Escape o al tocar fuera.
  useEffect(() => {
    if (modo !== "elegir") return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setModo(null);
    const fuera = (e: PointerEvent) => !caja.current?.contains(e.target as Node) && setModo(null);
    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", fuera);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", fuera);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo]);

  useEffect(
    () => () => {
      descartar.current = true;
      if (grabadora.current?.state === "recording") grabadora.current.stop();
      reconocedor.current?.abort();
    },
    [],
  );

  function tocar() {
    if (puedeDictar.current === null) puedeDictar.current = !!crearReconocedor();
    if (puedeDictar.current) setModo(modo === "elegir" ? null : "elegir");
    else void grabar();
  }

  /** Mientras se graba, también se intenta reconocer lo que se dice. Si el teléfono no deja usar las dos cosas, solo queda el audio. */
  function transcribirEnParalelo() {
    transcrito.current = "";
    const r = crearReconocedor();
    if (!r) return;
    let fijo = "";
    r.onresult = (e) => {
      let provisional = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) fijo += e.results[i][0].transcript + " ";
        else provisional += e.results[i][0].transcript;
      }
      transcrito.current = (fijo + provisional).trim();
    };
    r.onerror = () => null;
    r.onend = () => {
      reconocedor.current = null;
    };
    reconocedor.current = r;
    try {
      r.start();
    } catch {
      reconocedor.current = null;
    }
  }

  async function grabar() {
    const tipo = tipoAudio();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setModo(null);
      return alError("Este teléfono no permite grabar audio aquí. Escribe tu mensaje.");
    }
    let flujo: MediaStream;
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setModo(null);
      return alError(SIN_PERMISO);
    }
    const r = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : undefined);
    trozos.current = [];
    descartar.current = false;
    r.ondataavailable = (e) => e.data.size && trozos.current.push(e.data);
    r.onstop = () => {
      flujo.getTracks().forEach((t) => t.stop());
      const segundos = Math.round((Date.now() - inicio.current) / 1000);
      const rec = reconocedor.current;
      setModo(null);
      setSeg(0);
      if (descartar.current) return rec?.abort();
      if (segundos < 1) {
        rec?.abort();
        return alError("El audio quedó muy corto. Mantén la grabación al menos un segundo.");
      }
      const blob = new Blob(trozos.current, { type: r.mimeType || tipo || "audio/mp4" });
      // Se da un momento al reconocedor para entregar lo último que oyó.
      rec?.stop();
      setTimeout(() => void subir({ blob, segundos: Math.min(MAX_SEG, segundos), transcripcion: transcrito.current.slice(0, 280) }), rec ? 900 : 0);
    };
    grabadora.current = r;
    inicio.current = Date.now();
    r.start(500);
    setSeg(0);
    setModo("grabando");
    transcribirEnParalelo();
  }

  async function subir(p: Pendiente) {
    setSubiendo(true);
    setPendiente(null);
    const tipo = p.blob.type.split(";")[0];
    const ruta = `${condominioId}/${unidad}/${crypto.randomUUID()}.${extension(tipo)}`;
    const { error } = await createClient().storage.from(BUCKET).upload(ruta, p.blob, { contentType: tipo });
    const fallo = error ? "No se pudo subir el audio. Revisa tu conexión." : await enviarAudio(unidad, ruta, p.segundos, p.transcripcion).catch(() => "No se pudo enviar el audio.");
    setSubiendo(false);
    if (fallo) {
      setPendiente(p); // se conserva para reintentar: no se pierde lo que se grabó
      return alError(fallo);
    }
    alEnviado();
  }

  function dictar() {
    const r = crearReconocedor();
    if (!r) return void grabar();
    let fijo = "";
    let pasarAAudio = false;
    r.onresult = (e) => {
      let provisional = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fijo += t;
        else provisional += t;
      }
      alDictar((fijo + provisional).trim(), false);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed") alError(SIN_PERMISO);
      // En la app instalada de iPhone el dictado a veces no está disponible: se graba un audio en su lugar.
      else if (e.error === "service-not-allowed" || e.error === "language-not-supported") pasarAAudio = true;
      else if (e.error !== "no-speech" && e.error !== "aborted") alError("No se pudo reconocer la voz. Intenta de nuevo o escribe.");
    };
    r.onend = () => {
      reconocedor.current = null;
      setModo(null);
      alDictar(fijo.trim(), true);
      if (pasarAAudio) {
        alError("Este teléfono no puede dictar aquí. Graba un mensaje de voz.");
        void grabar();
      }
    };
    reconocedor.current = r;
    setModo("dictando");
    try {
      r.start();
    } catch {
      setModo(null);
    }
  }

  const redondo = cn("flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-full disabled:opacity-50", enfoque);

  if (pendiente && !subiendo) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2" role="group" aria-label="Audio sin enviar">
        <button type="button" aria-label="Descartar audio" onClick={() => setPendiente(null)} className={cn(redondo, "text-red active:bg-track")}>
          <Trash2 size={20} aria-hidden />
        </button>
        <p className="min-w-0 flex-1 text-sm font-semibold text-navy">Audio de {mmss(pendiente.segundos)} sin enviar</p>
        <button type="button" onClick={() => void subir(pendiente)} className={cn("flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-orange px-4 font-extrabold text-tinta-fija", enfoque)}>
          <RotateCcw size={18} aria-hidden /> Reintentar
        </button>
      </div>
    );
  }

  if (modo === "grabando") {
    const porTerminar = seg >= AVISO_SEG;
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2" role="group" aria-label="Grabando mensaje de voz">
        <span role="status" className="sr-only">
          Grabando mensaje de voz. Toca Enviar para terminar.
        </span>
        <button
          type="button"
          aria-label="Borrar grabación"
          onClick={() => {
            descartar.current = true;
            grabadora.current?.stop();
          }}
          className={cn(redondo, "text-red active:bg-track")}
        >
          <Trash2 size={20} aria-hidden />
        </button>
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 font-semibold text-navy">
          <span aria-hidden className="size-3 animate-pulse rounded-full bg-red" />
          {mmss(seg)}
          <span className={cn("text-xs", porTerminar ? "font-extrabold text-red" : "font-normal text-mute")}>
            {porTerminar ? `Se envía sola en ${Math.max(0, Math.ceil(MAX_SEG - seg))} s` : "máx. 2:00"}
          </span>
        </p>
        <button type="button" aria-label="Enviar mensaje de voz" onClick={() => grabadora.current?.stop()} className={cn(redondo, "bg-orange text-tinta-fija")}>
          <SendHorizontal size={20} aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={caja}>
      {modo === "elegir" && (
        <div role="menu" aria-label="Usar la voz" className="absolute bottom-13 right-0 z-10 w-64 overflow-hidden rounded-2xl border border-line bg-surface text-navy shadow-[0_8px_24px_rgb(19_44_75/0.2)]">
          <button role="menuitem" type="button" onClick={() => void grabar()} className={cn("flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-track", enfoque)}>
            <Mic size={20} aria-hidden className="shrink-0 text-orange" />
            <span>
              <span className="block font-extrabold">Mensaje de voz</span>
              <span className="block text-xs text-mute">Se envía el audio para escucharlo</span>
            </span>
          </button>
          <button role="menuitem" type="button" onClick={dictar} className={cn("flex min-h-14 w-full items-center gap-3 border-t border-line px-4 text-left active:bg-track", enfoque)}>
            <Type size={20} aria-hidden className="shrink-0 text-success" />
            <span>
              <span className="block font-extrabold">Dictar mensaje</span>
              <span className="block text-xs text-mute">Hablas y se escribe solo</span>
            </span>
          </button>
        </div>
      )}
      <button
        type="button"
        disabled={ocupado || subiendo}
        aria-busy={subiendo}
        aria-haspopup="menu"
        aria-expanded={modo === "elegir"}
        aria-label={modo === "dictando" ? "Terminar de dictar" : subiendo ? "Enviando audio" : "Grabar o dictar con la voz"}
        onClick={() => (modo === "dictando" ? reconocedor.current?.stop() : tocar())}
        className={cn(redondo, modo === "dictando" ? "animate-pulse bg-red text-white" : "bg-orange text-tinta-fija")}
      >
        <Mic size={20} aria-hidden />
      </button>
    </div>
  );
}
