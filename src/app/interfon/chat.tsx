"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AVISO_LECTURA, NOMBRE_LADO, rapidosPara, type Lado, type Mensaje } from "@/lib/interfon";
import { campo } from "@/app/admin/ui";
import { buttonVariants, cn } from "@/components/tge";

const CADA_MS = 4000;
const MAXIMO = 60;
const hora = (iso: string) => new Date(iso).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * Hilo de mensajes entre la caseta y una casa. Consulta los nuevos cada pocos segundos mientras la pantalla está a la vista.
 * `enviar` y `leer` son acciones del servidor de cada lado; la lectura va directo a la base, con las reglas de acceso de la tabla.
 */
export function ChatCaseta({ condominioId, unidad, lado, recibeEnCaseta, iniciales, enviar, leer }: {
  condominioId: string;
  unidad: string;
  lado: Lado;
  recibeEnCaseta: boolean;
  iniciales: Mensaje[];
  enviar: (unidad: string, texto: string) => Promise<string | null>;
  leer: (unidad: string) => Promise<void>;
}) {
  const [mensajes, setMensajes] = useState(iniciales);
  const [texto, setTexto] = useState("");
  const [fallo, setFallo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const lista = useRef<HTMLUListElement>(null);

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

  return (
    <section aria-label={lado === "casa" ? "Mensajes con la caseta" : `Mensajes con la casa ${unidad}`} className="space-y-3 border-2 border-navy bg-surface p-4">
      <h2 className="text-lg">{lado === "casa" ? "Mensajes con la caseta" : `Mensajes con la casa ${unidad}`}</h2>
      <p className="text-xs text-mute">{AVISO_LECTURA}</p>
      {mensajes.length ? (
        <ul ref={lista} aria-live="polite" className="max-h-[45dvh] space-y-2 overflow-y-auto overscroll-contain">
          {mensajes.map((m) => {
            const mio = m.de === lado;
            return (
              <li key={m.id} className={cn("flex", mio ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] rounded-xl px-3 py-2", mio ? "bg-primary text-primary-foreground" : "bg-track")}>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.texto}</p>
                  <p className="text-xs opacity-80">
                    {NOMBRE_LADO[m.de]} · {hora(m.creado_en)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-mute">Aún no hay mensajes.</p>
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Mensajes rápidos">
        {rapidosPara(lado, recibeEnCaseta).map((r) => (
          <button key={r} type="button" disabled={enviando} onClick={() => void mandar(r)} className={buttonVariants({ variant: "secondary" })}>
            {r}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void mandar(texto);
        }}
        className="flex items-end gap-2"
      >
        <label className="min-w-0 flex-1 text-sm font-semibold">
          Escribe un mensaje
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} autoComplete="off" className={campo} />
        </label>
        <button disabled={enviando || !texto.trim()} aria-busy={enviando} className={buttonVariants()}>
          {enviando ? "Enviando…" : "Enviar"}
        </button>
      </form>
      {fallo && <p role="alert" className="text-sm font-semibold text-red">{fallo}</p>}
    </section>
  );
}
