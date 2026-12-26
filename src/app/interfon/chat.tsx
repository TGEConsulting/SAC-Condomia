"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, CheckCheck, Check, History, Phone, SendHorizontal, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AVISO_LECTURA, RAPIDOS, type Lado, type Mensaje } from "@/lib/interfon";
import { cn } from "@/components/tge";

const CADA_MS = 4000;
const MAXIMO = 60;
const ZONA = "America/Mexico_City";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });
const dia = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA });
function nombreDia(iso: string) {
  const d = dia(iso);
  const hoy = dia(new Date().toISOString());
  const ayer = dia(new Date(Date.now() - 864e5).toISOString());
  if (d === hoy) return "Hoy";
  if (d === ayer) return "Ayer";
  return new Date(iso).toLocaleDateString("es-MX", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
}

/** Barra propia del chat cuando ocupa toda la pantalla, como en WhatsApp. */
export type Pantalla = {
  volver: string;
  titulo: string;
  subtitulo: string;
  /** Botón a la derecha: llamar a la casa (caseta) o ver las llamadas (residente). */
  accion?: { href: string; etiqueta: string; tipo: "llamar" | "historial" };
};

/**
 * Hilo de mensajes entre la caseta y una casa. Consulta los nuevos cada pocos segundos mientras la pantalla está a la vista.
 * `enviar` y `leer` son acciones del servidor de cada lado; la lectura va directo a la base, con las reglas de acceso de la tabla.
 * Con `pantalla` ocupa toda la pantalla y tapa las barras de la aplicación; sin ella va dentro de la página (en una llamada).
 */
export function ChatCaseta({ condominioId, unidad, lado, iniciales, enviar, leer, pantalla, arriba }: {
  condominioId: string;
  unidad: string;
  lado: Lado;
  iniciales: Mensaje[];
  enviar: (unidad: string, texto: string) => Promise<string | null>;
  leer: (unidad: string) => Promise<void>;
  pantalla?: Pantalla;
  /** Algo que va antes de los mensajes, como el botón para encender los avisos. */
  arriba?: ReactNode;
}) {
  const [mensajes, setMensajes] = useState(iniciales);
  const [texto, setTexto] = useState("");
  const [fallo, setFallo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const lista = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const { data, error } = await createClient()
      .from("interfon_mensajes")
      .select("id, de, texto, leido_en, creado_en")
      .eq("condominio_id", condominioId)
      .eq("unidad", unidad)
      .order("creado_en", { ascending: false })
      .limit(MAXIMO);
    if (error || !data) return; // sin conexión: se conserva lo que ya se ve y se intenta en la siguiente vuelta
    setMensajes((data as Mensaje[]).reverse());
  }, [condominioId, unidad]);

  useEffect(() => {
    const reloj = setInterval(() => void cargar(), CADA_MS);
    document.addEventListener("visibilitychange", cargar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", cargar);
    };
  }, [cargar]);

  // A pantalla completa la página de abajo no se mueve mientras se desliza el chat.
  useEffect(() => {
    if (!pantalla) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, [pantalla]);

  const ultimo = mensajes.at(-1)?.id;
  const sinLeer = mensajes.some((m) => m.de !== lado && !m.leido_en);
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
    if (sinLeer) void leer(unidad).catch(() => null);
  }, [ultimo, sinLeer, leer, unidad]);

  async function mandar(t: string) {
    const limpio = t.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    setFallo("");
    const error = await enviar(unidad, limpio).catch(() => "No se pudo enviar. Revisa tu conexión.");
    setEnviando(false);
    if (error) return setFallo(error);
    setTexto((actual) => (actual.trim() === limpio ? "" : actual));
    void cargar();
  }

  const titulo = lado === "casa" ? "Mensajes con la caseta" : `Mensajes con la casa ${unidad}`;
  const enfoque = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";

  const hilo = (
    <div ref={lista} className={cn("overflow-y-auto overscroll-contain px-3 py-2", pantalla ? "min-h-0 flex-1" : "max-h-[55dvh]")}>
      {arriba}
      <p className="mx-auto my-2 w-fit max-w-[90%] rounded-lg bg-amber-soft px-3 py-1 text-center text-xs text-navy">{AVISO_LECTURA}</p>
      {mensajes.length ? (
        <ul aria-live="polite" className="space-y-1">
          {mensajes.map((m, i) => {
            const mio = m.de === lado;
            const nuevoDia = i === 0 || dia(mensajes[i - 1].creado_en) !== dia(m.creado_en);
            return (
              <li key={m.id}>
                {nuevoDia && <p className="mx-auto my-3 w-fit rounded-lg bg-track px-3 py-0.5 text-xs font-semibold first-letter:uppercase">{nombreDia(m.creado_en)}</p>}
                <div className={cn("flex", mio ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-3 pb-1 pt-2 shadow-[0_1px_1px_rgb(0_0_0/0.08)]",
                      mio ? "rounded-br-md bg-marca-fija text-white" : "rounded-bl-md border border-line bg-surface text-navy",
                    )}
                  >
                    <span className="sr-only">{mio ? "Tú" : lado === "casa" ? "Caseta" : `Casa ${unidad}`}: </span>
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.texto}</p>
                    <p className={cn("mt-0.5 flex items-center justify-end gap-1 text-[0.7rem]", mio ? "text-white/75" : "text-mute")}>
                      {hora(m.creado_en)}
                      {mio &&
                        (m.leido_en ? (
                          <CheckCheck size={15} className="text-green" aria-label="Leído" />
                        ) : (
                          <Check size={15} aria-label="Enviado" />
                        ))}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-6 text-center text-sm text-mute">Aún no hay mensajes. Escribe el primero.</p>
      )}
    </div>
  );

  const pie = (
    <div className="border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="flex gap-2 overflow-x-auto px-3 pt-2 [scrollbar-width:none]" role="group" aria-label="Mensajes rápidos">
        {RAPIDOS[lado].map((r) => (
          <button
            key={r}
            type="button"
            disabled={enviando}
            onClick={() => void mandar(r)}
            className={cn("min-h-9 shrink-0 touch-manipulation whitespace-nowrap rounded-full border border-navy bg-surface px-3 text-sm font-semibold text-navy active:bg-track disabled:opacity-60", enfoque)}
          >
            {r}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void mandar(texto);
        }}
        className="flex items-center gap-2 px-3 py-2"
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">Escribe un mensaje</span>
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={300}
            autoComplete="off"
            enterKeyHint="send"
            placeholder={lado === "casa" ? "Escribe a la caseta" : `Escribe a la casa ${unidad}`}
            className="min-h-11 w-full rounded-full border border-line bg-bg px-4 text-base text-navy placeholder:text-mute focus:border-navy focus:outline-none"
          />
        </label>
        <button
          disabled={enviando || !texto.trim()}
          aria-busy={enviando}
          aria-label={enviando ? "Enviando" : "Enviar"}
          className={cn("flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-full bg-orange text-tinta-fija disabled:opacity-50", enfoque)}
        >
          <SendHorizontal size={20} aria-hidden />
        </button>
      </form>
      {fallo && <p role="alert" className="px-4 pb-2 text-sm font-semibold text-red">{fallo}</p>}
    </div>
  );

  if (!pantalla) {
    return (
      <section aria-label={titulo} className="overflow-hidden rounded-2xl border-2 border-navy bg-bg">
        <h2 className="bg-surface px-4 py-3 text-lg">{titulo}</h2>
        {hilo}
        {pie}
      </section>
    );
  }

  const Icono = pantalla.accion?.tipo === "llamar" ? Phone : History;
  return (
    <section aria-label={titulo} className="fixed inset-0 z-[80] flex flex-col bg-bg">
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col">
        <header className="flex items-center gap-2 bg-marca-fija px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-white">
          <Link href={pantalla.volver} aria-label="Regresar" className={cn("flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-full active:bg-white/15", enfoque)}>
            <ArrowLeft size={22} aria-hidden />
          </Link>
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-marca-fija">
            {lado === "casa" ? <ShieldCheck size={22} /> : <span className="text-sm font-extrabold">{unidad.slice(0, 4)}</span>}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg leading-tight text-white">{pantalla.titulo}</h1>
            <p className="truncate text-xs text-white/80">{pantalla.subtitulo}</p>
          </div>
          {pantalla.accion && (
            <Link href={pantalla.accion.href} aria-label={pantalla.accion.etiqueta} className={cn("flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-full active:bg-white/15", enfoque)}>
              <Icono size={22} aria-hidden />
            </Link>
          )}
        </header>
        {hilo}
        {pie}
      </div>
    </section>
  );
}
