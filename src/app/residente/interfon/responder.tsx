"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Enlace as Link } from "@/app/enlace";
import { Check, Phone, Timer, X } from "lucide-react";
import { buttonVariants } from "@/components/tge";
import { MOTIVOS, type EstadoLlamada } from "@/lib/interfon";
import { Conversacion, YA_PASO } from "@/app/interfon/voz";
import { responderLlamada } from "./acciones";

/** Lo que ve la casa cuando la llamada ya terminó, la haya respondido esta persona u otra de la misma casa. */
const FINAL: Record<Exclude<EstadoLlamada, "llamando">, { titulo: string; texto: string; clase: string }> = {
  autorizada: { titulo: "Entrada autorizada", texto: "La caseta ya lo sabe.", clase: "bg-green-soft" },
  no_autorizada: { titulo: "Entrada no autorizada", texto: "La caseta ya lo sabe.", clase: "bg-red-soft" },
  sin_respuesta: { titulo: "Llamada perdida", texto: "Ya pasó el tiempo para responder. Si esperabas a alguien, escribe a la caseta.", clase: "bg-amber-soft" },
  cancelada: { titulo: "La caseta canceló la llamada", texto: "Ya no hace falta responder.", clase: "bg-track" },
};

/** La casa habló y nadie tocó un botón: no se le perdió la llamada, faltó decidir. */
const SIN_DECIDIR = { titulo: "Nadie tocó Autorizar ni No autorizar", texto: "Tu casa contestó, pero nadie tocó un botón, así que la caseta no deja pasar. Si esperabas a alguien, escribe a la caseta.", clase: "bg-amber-soft" };

/** Nadie contestó a tiempo y la caseta siguió la regla que dejó la casa. */
const POR_REGLA = { titulo: "Entró por la regla de tu casa", texto: "Nadie contestó, y la caseta hizo lo que tu casa eligió en «Si nadie contesta». Si no estás de acuerdo, escribe a la caseta.", clase: "bg-amber-soft" };

/** Quién llega y los dos botones de respuesta. `abierta`: todavía se puede responder. Con `voz`, además puede contestar y hablar
 *  antes de decidir; `contestada`: alguien de la casa ya contestó. Hablar no autoriza: eso solo lo hacen los botones.
 *  Autorizar tampoco cuelga: pueden seguir hablando hasta que alguien cuelgue. */
export function ResponderLlamada({ id, visitante, motivo, estado, abierta, voz = false, contestada = false, porRegla = false, vencida = false, llamable = false, ofreceLlamar = false, restanteMs, venceEnMs, alResponder, alEnviar, alHablar }: { id: string; visitante: string; motivo: string; estado: EstadoLlamada; abierta: boolean; voz?: boolean; contestada?: boolean; porRegla?: boolean; /** Ya no suena: todavía se puede responder, pero para hablar hay que llamar a la caseta. */ vencida?: boolean; /** Debajo está el botón para llamar a la caseta. */ llamable?: boolean; /** Si la caseta cancela, lleva a la pantalla donde se le puede llamar. */ ofreceLlamar?: boolean; /** Cuánto falta para que venza, medido en el servidor al dibujar la página. */ restanteMs?: number; /** Cuándo vence, ya en la hora de este celular. */ venceEnMs?: number; alResponder?: () => void; alEnviar?: (enviando: boolean) => void; /** Si sigue hablando, también después de autorizar. */ alHablar?: (habla: boolean) => void }) {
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

  function hablar(si: boolean) {
    setHabla(si);
    alHablar?.(si);
  }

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
    if (r.estado !== "autorizada") hablar(false);
    alResponder?.();
    router.refresh(); // la campana y las llamadas recientes
  }

  const mostrado = final ?? (abierta ? null : estado === "llamando" ? "sin_respuesta" : estado);
  const f = mostrado && (mostrado === "sin_respuesta" && porRegla ? POR_REGLA : mostrado === "sin_respuesta" && contestada ? SIN_DECIDIR : FINAL[mostrado]);
  return (
    <div className="space-y-3">
      {f ? (
        <div role="status" className={`rounded-xl border-2 border-navy p-4 ${f.clase}`}>
          <p className="text-xl font-extrabold">{f.titulo}</p>
          <p className="text-sm">{yaEstaba ? "Otra persona de tu casa respondió antes. " : ""}{(llamable || ofreceLlamar) && (mostrado === "sin_respuesta" || mostrado === "cancelada") ? "Si quieres que pase, llama a la caseta." : f.texto}{mostrado === "autorizada" && habla ? " Pueden seguir hablando." : ""}</p>
        </div>
      ) : (
        <div>
          <p className="text-2xl font-extrabold [overflow-wrap:anywhere]">{visitante}</p>
          <p className="font-semibold text-mute">{MOTIVOS[motivo] ?? motivo} · espera en la caseta</p>
          {(restanteMs !== undefined || venceEnMs !== undefined) && <CuentaRegresiva key={`${restanteMs}/${venceEnMs}`} restanteMs={restanteMs} venceEnMs={venceEnMs} />}
        </div>
      )}
      {/* En la hoja que aparece sola: el botón de verdad está en la pantalla de la llamada. */}
      {ofreceLlamar && mostrado === "cancelada" && (
        <Link href={`/residente/interfon/${id}`} className={`${buttonVariants({ variant: "secondary", size: "lg" })} min-h-14 w-full border-2 border-navy text-lg text-navy`}>
          <Phone aria-hidden size={22} />
          Llamar a la caseta
        </Link>
      )}
      {/* En el mismo lugar antes y después de autorizar: si cambiara de sitio, se cortaría la voz. */}
      {voz && habla && (!mostrado || mostrado === "autorizada") && (
        <Conversacion
          id={id}
          lado="casa"
          autorizada={mostrado === "autorizada"}
          alColgar={(motivo) => {
            hablar(false);
            setAvisoVoz(motivo ?? "La conversación terminó.");
            alEnviar?.(false);
          }}
        />
      )}
      {!mostrado && (
        <>
          {/* Sonaba cuando se abrió, pero ya se acabó el tiempo: ahora es la casa la que llama. */}
          {voz && !habla && avisoVoz === YA_PASO && (
            <Link href={`/residente/interfon/${id}`} className={`${buttonVariants({ variant: "secondary", size: "lg" })} min-h-14 w-full border-2 border-navy text-lg text-navy`}>
              <Phone aria-hidden size={22} />
              Llamar a la caseta
            </Link>
          )}
          {voz && !habla && !vencida && avisoVoz !== YA_PASO && (
            <>
              {(avisoVoz || contestada) && <p role="status" className="rounded-lg bg-track p-3 text-sm font-semibold">{avisoVoz || "Tu casa ya contestó esta llamada."} Falta autorizar o no.</p>}
              <button
                type="button"
                disabled={!listo || ocupado !== null}
                onClick={() => {
                  alEnviar?.(true); // el timbre se calla al contestar
                  setAvisoVoz("");
                  hablar(true);
                }}
                className={`${buttonVariants({ variant: "secondary", size: "lg" })} min-h-14 w-full border-2 border-navy text-lg text-navy`}
              >
                <Phone aria-hidden size={22} />
                {avisoVoz ? "Volver a hablar" : contestada ? "Hablar con la caseta" : "Contestar y hablar"}
              </button>
            </>
          )}
          {voz && !vencida && <p className="text-center text-sm text-mute">Hablar no deja pasar a nadie. Al final, elige:</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!listo || ocupado !== null} aria-busy={ocupado === true} onClick={() => void responder(true)} className={`${buttonVariants({ variant: "accent", size: "lg" })} min-h-16 w-full flex-col gap-0.5 text-lg`}>
              <Check aria-hidden size={24} />
              {ocupado === true ? "Enviando…" : "Autorizar"}
            </button>
            <button type="button" disabled={!listo || ocupado !== null} aria-busy={ocupado === false} onClick={() => void responder(false)} className={`${buttonVariants({ variant: "danger", size: "lg" })} min-h-16 w-full flex-col gap-0.5 text-lg`}>
              <X aria-hidden size={24} />
              {ocupado === false ? "Enviando…" : "No autorizar"}
            </button>
          </div>
          {fallo && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{fallo}</p>}
        </>
      )}
    </div>
  );
}

/** Segundos que le quedan a la casa para responder. Al llegar a cero todavía hay un margen corto, así que no se bloquea nada aquí. */
function CuentaRegresiva({ restanteMs, venceEnMs }: { restanteMs?: number; venceEnMs?: number }) {
  const [inicio] = useState(() => Date.now());
  const [ahora, setAhora] = useState(inicio);
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, []);
  const fin = venceEnMs ?? inicio + (restanteMs ?? 0);
  const s = Math.max(0, Math.ceil((fin - ahora) / 1000));
  return (
    <p className={`mt-1 flex items-center gap-1.5 text-sm font-extrabold ${s <= 10 ? "text-red" : "text-navy"}`}>
      <Timer size={16} aria-hidden />
      {s > 0 ? `Quedan ${s} s para responder` : "Se acabó el tiempo: responde ya"}
    </p>
  );
}
