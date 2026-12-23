"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Phone } from "lucide-react";
import { buttonVariants } from "@/components/tge";
import { MOTIVOS, type EstadoLlamada } from "@/lib/interfon";
import { Conversacion } from "@/app/interfon/voz";
import { responderLlamada } from "./acciones";

/** Lo que ve la casa cuando la llamada ya terminó, la haya respondido esta persona u otra de la misma casa. */
const FINAL: Record<Exclude<EstadoLlamada, "llamando">, { titulo: string; texto: string; clase: string }> = {
  autorizada: { titulo: "Entrada autorizada", texto: "La caseta ya lo sabe.", clase: "bg-green-soft" },
  no_autorizada: { titulo: "Entrada no autorizada", texto: "La caseta ya lo sabe.", clase: "bg-red-soft" },
  sin_respuesta: { titulo: "Llamada perdida", texto: "Ya pasó el tiempo para responder. Si esperabas a alguien, escribe a la caseta.", clase: "bg-amber-soft" },
  cancelada: { titulo: "La caseta canceló la llamada", texto: "Ya no hace falta responder.", clase: "bg-track" },
};

/** La casa habló y nadie tocó un botón: no se le perdió la llamada, faltó decidir. */
const SIN_DECIDIR = { titulo: "Faltó autorizar o no", texto: "Tu casa contestó, pero nadie tocó un botón, así que la caseta no deja pasar. Si esperabas a alguien, escribe a la caseta.", clase: "bg-amber-soft" };

/** Nadie contestó a tiempo y la caseta siguió la regla que dejó la casa. */
const POR_REGLA = { titulo: "Entró por la regla de tu casa", texto: "Nadie contestó, y la caseta hizo lo que tu casa eligió en «Si nadie contesta». Si no estás de acuerdo, escribe a la caseta.", clase: "bg-amber-soft" };

/** Quién llega y los dos botones de respuesta. `abierta`: todavía se puede responder. Con `voz`, además puede contestar y hablar
 *  antes de decidir; `contestada`: alguien de la casa ya contestó. Hablar no autoriza: eso solo lo hacen los botones. */
export function ResponderLlamada({ id, visitante, motivo, estado, abierta, voz = false, contestada = false, porRegla = false, alResponder, alEnviar }: { id: string; visitante: string; motivo: string; estado: EstadoLlamada; abierta: boolean; voz?: boolean; contestada?: boolean; porRegla?: boolean; alResponder?: () => void; alEnviar?: (enviando: boolean) => void }) {
  const router = useRouter();
  const [final, setFinal] = useState<Exclude<EstadoLlamada, "llamando"> | null>(null);
  const [yaEstaba, setYaEstaba] = useState(false);
  const [ocupado, setOcupado] = useState<boolean | null>(null);
  const [fallo, setFallo] = useState("");
  const [habla, setHabla] = useState(false);
  const [avisoVoz, setAvisoVoz] = useState("");

  // La hoja puede aparecer justo donde ya se iba a tocar otra cosa, o cambiar de visitante: los botones esperan un instante.
  const [listo, setListo] = useState(false);
  useEffect(() => {
    const reloj = setTimeout(() => setListo(true), 600);
    return () => clearTimeout(reloj);
  }, []);

  async function responder(autoriza: boolean) {
    setOcupado(autoriza);
    alEnviar?.(true);
    setFallo("");
    const r = await responderLlamada(id, autoriza).catch(() => ({ error: "No se pudo enviar tu respuesta. Revisa tu conexión e intenta de nuevo." }));
    setOcupado(null);
    alEnviar?.(false);
    if ("error" in r) return setFallo(r.error);
    setFinal(r.estado === "llamando" ? "sin_respuesta" : r.estado);
    setYaEstaba(r.resultado === "ya_respondida");
    setHabla(false);
    alResponder?.();
    router.refresh(); // la campana y las llamadas recientes
  }

  const mostrado = final ?? (abierta ? null : estado === "llamando" ? "sin_respuesta" : estado);
  if (mostrado) {
    const f = mostrado === "sin_respuesta" && porRegla ? POR_REGLA : mostrado === "sin_respuesta" && contestada ? SIN_DECIDIR : FINAL[mostrado];
    return (
      <div role="status" className={`rounded-xl border-2 border-navy p-4 ${f.clase}`}>
        <p className="text-xl font-extrabold">{f.titulo}</p>
        <p className="text-sm">{yaEstaba ? "Otra persona de tu casa respondió antes. " : ""}{f.texto}</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div>
        <p className="text-2xl font-extrabold [overflow-wrap:anywhere]">{visitante}</p>
        <p className="font-semibold text-mute">{MOTIVOS[motivo] ?? motivo} · espera en la caseta</p>
      </div>
      {voz && habla && (
        <Conversacion
          id={id}
          lado="casa"
          alColgar={(motivo) => {
            setHabla(false);
            setAvisoVoz(motivo ?? "La conversación terminó.");
            alEnviar?.(false);
          }}
        />
      )}
      {voz && !habla && (
        <>
          {(avisoVoz || contestada) && <p role="status" className="rounded-lg bg-track p-3 text-sm font-semibold">{avisoVoz || "Tu casa ya contestó esta llamada."} Falta autorizar o no.</p>}
          <button
            type="button"
            disabled={!listo || ocupado !== null}
            onClick={() => {
              alEnviar?.(true); // el timbre se calla al contestar
              setAvisoVoz("");
              setHabla(true);
            }}
            className={`${buttonVariants({ size: "lg" })} min-h-16 w-full text-lg`}
          >
            <Phone aria-hidden size={22} />
            {avisoVoz ? "Volver a hablar" : contestada ? "Hablar con la caseta" : "Contestar y hablar"}
          </button>
        </>
      )}
      <button type="button" disabled={!listo || ocupado !== null} aria-busy={ocupado === true} onClick={() => void responder(true)} className={`${buttonVariants({ variant: "accent", size: "lg" })} min-h-16 w-full text-lg`}>
        {ocupado === true ? "Enviando…" : "Autorizar"}
      </button>
      <button type="button" disabled={!listo || ocupado !== null} aria-busy={ocupado === false} onClick={() => void responder(false)} className={`${buttonVariants({ variant: "danger", size: "lg" })} min-h-16 w-full text-lg`}>
        {ocupado === false ? "Enviando…" : "No autorizar"}
      </button>
      {fallo && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{fallo}</p>}
    </div>
  );
}
