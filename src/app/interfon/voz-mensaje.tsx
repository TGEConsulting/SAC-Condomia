"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, SendHorizontal, Trash2, Type, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/components/tge";

const MAX_SEG = 120;
const BUCKET = "interfon_audios";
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
    <div role="group" aria-label="Emojis" className="border-t border-line bg-surface px-2 pb-1 pt-2">
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="text-xs font-semibold text-mute">Toca para agregar</span>
        <button type="button" onClick={alCerrar} aria-label="Cerrar emojis" className={cn("flex size-9 items-center justify-center rounded-full active:bg-track", enfoque)}>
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

/** Globo de un mensaje de voz: pide un enlace temporal al tocar Reproducir. Solo lo obtiene quien puede leer el mensaje. */
export function AudioMensaje({ ruta, segundos, mio }: { ruta: string; segundos: number | null | undefined; mio: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [estado, setEstado] = useState<"listo" | "cargando" | "sonando" | "error">("listo");
  const [avance, setAvance] = useState(0);
  const total = segundos ?? 0;

  useEffect(() => () => audio.current?.pause(), []);

  async function alternar() {
    if (estado === "sonando") return audio.current?.pause();
    if (!audio.current) {
      setEstado("cargando");
      const { data, error } = await createClient().storage.from(BUCKET).createSignedUrl(ruta, 600);
      if (error || !data) return setEstado("error");
      const a = new Audio(data.signedUrl);
      a.ontimeupdate = () => setAvance(a.currentTime);
      a.onpause = () => setEstado("listo");
      a.onended = () => {
        setEstado("listo");
        setAvance(0);
      };
      a.onplaying = () => setEstado("sonando");
      a.onerror = () => setEstado("error");
      audio.current = a;
    }
    await audio.current.play().catch(() => setEstado("error"));
  }

  const pct = total ? Math.min(100, (avance / total) * 100) : 0;
  return (
    <div className="flex min-w-48 items-center gap-2 py-1">
      <button
        type="button"
        onClick={() => void alternar()}
        aria-label={estado === "sonando" ? "Pausar mensaje de voz" : "Reproducir mensaje de voz"}
        aria-busy={estado === "cargando"}
        className={cn("flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-full", mio ? "bg-white text-marca-fija" : "bg-marca-fija text-white", enfoque)}
      >
        {estado === "sonando" ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden className="translate-x-px" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={cn("h-1.5 overflow-hidden rounded-full", mio ? "bg-white/30" : "bg-track")}>
          <div className={cn("h-full rounded-full", mio ? "bg-white" : "bg-marca-fija")} style={{ width: `${pct}%` }} />
        </div>
        <p className={cn("mt-1 text-xs", mio ? "text-white/80" : "text-mute")}>
          {estado === "error" ? "No se pudo reproducir" : `Mensaje de voz · ${mmss(estado === "listo" && !avance ? total : avance)}`}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Grabar o dictar */

type Reconocedor = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
function crearReconocedor(): Reconocedor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}
const tipoAudio = () =>
  typeof MediaRecorder === "undefined" ? "" : (["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "");
const extension = (tipo: string) => (tipo.includes("mp4") ? "m4a" : tipo.includes("ogg") ? "ogg" : "webm");

export type ModoVoz = null | "elegir" | "grabando" | "dictando";
type Modo = ModoVoz;

/**
 * Botón de micrófono. Al tocarlo se elige: dejar un mensaje de voz o decirlo para que se escriba solo.
 * Si el teléfono no sabe convertir voz a texto, graba el audio directamente.
 */
export function Microfono({ condominioId, unidad, ocupado, enviarAudio, alDictar, alError, alEnviado, alCambiarModo }: {
  condominioId: string;
  unidad: string;
  ocupado: boolean;
  enviarAudio: (unidad: string, ruta: string, segundos: number) => Promise<string | null>;
  /** Lo que se va reconociendo; `final` cuando terminó de dictar. */
  alDictar: (texto: string, final: boolean) => void;
  alError: (msg: string) => void;
  alEnviado: () => void;
  alCambiarModo: (modo: ModoVoz) => void;
}) {
  const [modo, setModoBase] = useState<Modo>(null);
  const [seg, setSeg] = useState(0);
  const [subiendo, setSubiendo] = useState(false);
  const grabadora = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const inicio = useRef(0);
  const reconocedor = useRef<Reconocedor | null>(null);
  const descartar = useRef(false);
  const puedeDictar = useRef<boolean | null>(null);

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
      return alError("Condomia no tiene permiso de usar el micrófono. Actívalo en los permisos del navegador.");
    }
    const r = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : undefined);
    trozos.current = [];
    descartar.current = false;
    r.ondataavailable = (e) => e.data.size && trozos.current.push(e.data);
    r.onstop = () => {
      flujo.getTracks().forEach((t) => t.stop());
      const segundos = Math.round((Date.now() - inicio.current) / 1000);
      setModo(null);
      setSeg(0);
      if (descartar.current) return;
      if (segundos < 1) return alError("El audio quedó muy corto. Mantén la grabación al menos un segundo.");
      void subir(new Blob(trozos.current, { type: r.mimeType || tipo || "audio/webm" }), Math.min(MAX_SEG, segundos));
    };
    grabadora.current = r;
    inicio.current = Date.now();
    r.start(500);
    setSeg(0);
    setModo("grabando");
  }

  async function subir(blob: Blob, segundos: number) {
    setSubiendo(true);
    const tipo = blob.type.split(";")[0];
    const ruta = `${condominioId}/${unidad}/${crypto.randomUUID()}.${extension(tipo)}`;
    const { error } = await createClient().storage.from(BUCKET).upload(ruta, blob, { contentType: tipo });
    const fallo = error ? "No se pudo subir el audio. Revisa tu conexión." : await enviarAudio(unidad, ruta, segundos).catch(() => "No se pudo enviar el audio.");
    setSubiendo(false);
    if (fallo) return alError(fallo);
    alEnviado();
  }

  function dictar() {
    const r = crearReconocedor();
    if (!r) return void grabar();
    r.lang = "es-MX";
    r.interimResults = true;
    r.continuous = true;
    let fijo = "";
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
      if (e.error === "not-allowed" || e.error === "service-not-allowed") alError("Condomia no tiene permiso de usar el micrófono. Actívalo en los permisos del navegador.");
      else if (e.error !== "no-speech" && e.error !== "aborted") alError("No se pudo reconocer la voz. Intenta de nuevo o escribe.");
    };
    r.onend = () => {
      reconocedor.current = null;
      setModo(null);
      alDictar(fijo.trim(), true);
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

  if (modo === "grabando") {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2" role="group" aria-label="Grabando mensaje de voz">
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
        <p className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-navy" aria-live="off">
          <span aria-hidden className="size-3 animate-pulse rounded-full bg-red" />
          Grabando {mmss(seg)}
          <span className="text-xs font-normal text-mute">máx. 2:00</span>
        </p>
        <button type="button" aria-label="Enviar mensaje de voz" onClick={() => grabadora.current?.stop()} className={cn(redondo, "bg-orange text-tinta-fija")}>
          <SendHorizontal size={20} aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      {modo === "elegir" && (
        <div role="menu" className="absolute bottom-13 right-0 z-10 w-64 overflow-hidden rounded-2xl border border-line bg-surface text-navy shadow-[0_8px_24px_rgb(19_44_75/0.2)]">
          <button role="menuitem" type="button" onClick={() => void grabar()} className={cn("flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-track", enfoque)}>
            <Mic size={20} aria-hidden className="shrink-0 text-orange" />
            <span>
              <span className="block font-extrabold">Mensaje de voz</span>
              <span className="block text-xs text-mute">Se envía el audio para escucharlo</span>
            </span>
          </button>
          <button role="menuitem" type="button" onClick={dictar} className={cn("flex min-h-14 w-full items-center gap-3 border-t border-line px-4 text-left active:bg-track", enfoque)}>
            <Type size={20} aria-hidden className="shrink-0 text-green" />
            <span>
              <span className="block font-extrabold">Escribir lo que digo</span>
              <span className="block text-xs text-mute">Habla y se convierte en texto</span>
            </span>
          </button>
        </div>
      )}
      <button
        type="button"
        disabled={ocupado || subiendo}
        aria-busy={subiendo}
        aria-expanded={modo === "elegir" ? true : undefined}
        aria-label={modo === "dictando" ? "Terminar de dictar" : subiendo ? "Enviando audio" : "Grabar o dictar con la voz"}
        onClick={() => (modo === "dictando" ? reconocedor.current?.stop() : tocar())}
        className={cn(redondo, modo === "dictando" ? "animate-pulse bg-red text-white" : "bg-orange text-tinta-fija")}
      >
        <Mic size={20} aria-hidden />
      </button>
    </div>
  );
}
