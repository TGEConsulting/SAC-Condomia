"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Phone, PhoneCall, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buttonVariants } from "@/components/tge";
import { COLUMNAS_DEVOLUCION, ESPERA_SEG, MAX_DEVOLUCIONES, MOTIVOS, textoSinHablar, VENTANA_CASA_MS, type Devolucion, type EstadoLlamada } from "@/lib/interfon";
import { Conversacion } from "@/app/interfon/voz";
import { dejarDeLlamar, llamarCaseta, repetirACaseta, responderEnLlamada } from "./acciones";

const SONANDO_MS = 1000;
const HABLANDO_MS = 2000;
const REPETIR_MS = 11_000;
const hora = (ms: number) => new Date(ms).toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false });
const SIN_RED = "No se pudo. Revisa tu conexión e intenta de nuevo.";

/** El reloj avanza desde la hora del servidor: si el del celular está mal, las cuentas no se alteran. */
function useHoraServidor(ahoraServidor: number) {
  const [ahora, setAhora] = useState(ahoraServidor);
  useEffect(() => {
    const inicio = performance.now();
    const reloj = setInterval(() => setAhora(ahoraServidor + performance.now() - inicio), 1000);
    return () => clearInterval(reloj);
  }, [ahoraServidor]);
  return ahora;
}

/**
 * En la pantalla de una llamada de la caseta que nadie contestó, que ella canceló, o en la que la casa dijo que no: la casa llama a la caseta, habla y,
 * si quiere, autoriza ahí mismo. Llamar no autoriza. `children` es lo que ya mostraba la pantalla; se quita mientras llama o habla.
 */
export function LlamarCaseta({ llamada, inicial, hechas, ahoraServidor, children }: {
  llamada: { id: string; visitante: string; motivo: string; expira_en: string; dijoNo: boolean };
  /** La última vez que esta casa llamó por esta visita, si la hay. */
  inicial: Devolucion | null;
  hechas: number;
  ahoraServidor: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const ahora = useHoraServidor(ahoraServidor);
  const [d, setD] = useState(inicial);
  const [veces, setVeces] = useState(hechas);
  const [ocupado, setOcupado] = useState<"llamar" | "si" | "no" | null>(null);
  const [fallo, setFallo] = useState("");
  const [final, setFinal] = useState<"autorizada" | "no_autorizada" | null>(null);
  const [habla, setHabla] = useState(true);
  const [avisoVoz, setAvisoVoz] = useState("");

  const resta = d ? Date.parse(d.expira_en) - ahora : 0;
  const sonando = d?.estado === "llamando" && resta > 0;
  const enLinea = d?.estado === "contestada" && resta > 0;
  const decidido = final ?? (enLinea ? d.respuesta : null);
  const id = d?.id;

  const consultar = useCallback(async () => {
    const { data } = await createClient().from("interfon_devoluciones").select(COLUMNAS_DEVOLUCION).eq("llamada_id", llamada.id).order("creado_en", { ascending: false }).limit(1);
    if (data?.[0]) setD(data[0] as Devolucion);
  }, [llamada.id]);

  useEffect(() => {
    if (!sonando && !(enLinea && !decidido)) return;
    const reloj = setInterval(() => void consultar(), sonando ? SONANDO_MS : HABLANDO_MS);
    return () => clearInterval(reloj);
  }, [sonando, enLinea, decidido, consultar]);

  useEffect(() => {
    if (!sonando || !id) return;
    const reloj = setInterval(() => void repetirACaseta(id).catch(() => null), REPETIR_MS);
    return () => clearInterval(reloj);
  }, [sonando, id]);

  // Al llegar a cero, una vez: la caseta ve la llamada perdida.
  const cerrada = useRef<string | null>(null);
  const vencida = d?.estado === "llamando" && resta <= 0;
  useEffect(() => {
    if (!vencida || !id || cerrada.current === id) return;
    cerrada.current = id;
    void dejarDeLlamar(id).then(consultar).catch(() => null);
  }, [vencida, id, consultar]);

  async function llamar() {
    setOcupado("llamar");
    setFallo("");
    const error = await llamarCaseta(llamada.id).catch(() => SIN_RED);
    if (error) setFallo(error);
    else {
      setVeces((n) => n + 1);
      setHabla(true);
      setAvisoVoz("");
      setFinal(null);
    }
    await consultar();
    setOcupado(null);
  }

  async function cancelar() {
    if (id) await dejarDeLlamar(id).catch(() => null);
    await consultar();
  }

  async function decidir(autoriza: boolean) {
    if (!id) return;
    setOcupado(autoriza ? "si" : "no");
    setFallo("");
    const r = await responderEnLlamada(id, autoriza).catch(() => ({ error: SIN_RED }));
    setOcupado(null);
    if ("error" in r) return setFallo(r.error);
    if (r.estado !== "autorizada" && r.estado !== "no_autorizada") {
      await consultar();
      return setFallo("Ya pasó el tiempo para decidir.");
    }
    setFinal(r.estado);
    if (r.estado !== "autorizada") setHabla(false);
    router.refresh();
  }

  const hasta = Date.parse(llamada.expira_en) + VENTANA_CASA_MS;
  const quedan = Math.max(0, Math.ceil(resta / 1000));

  if (sonando) {
    const seg = Math.min(ESPERA_SEG, quedan);
    return (
      <div className="space-y-3 rounded-xl bg-blue-soft p-4 text-center">
        <p role="status" className="text-xl font-extrabold">Llamando a la caseta…</p>
        <p aria-hidden className="text-5xl font-extrabold tabular-nums">{seg}</p>
        <progress aria-label="Tiempo de espera" max={ESPERA_SEG} value={seg} className="h-2 w-full accent-green" />
        <p className="text-sm">Por {llamada.visitante}. Quédate en esta pantalla para hablar cuando contesten.</p>
        <button type="button" onClick={() => void cancelar()} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
          Cancelar
        </button>
      </div>
    );
  }

  if (enLinea) {
    return (
      <div className="space-y-3">
        {decidido ? (
          <div role="status" className={`rounded-xl border-2 border-navy p-4 ${decidido === "autorizada" ? "bg-green-soft" : "bg-red-soft"}`}>
            <p className="text-xl font-extrabold">{decidido === "autorizada" ? "Entrada autorizada" : "Entrada no autorizada"}</p>
            <p className="text-sm">La caseta ya lo sabe.{decidido === "autorizada" && habla ? " Pueden seguir hablando." : ""}</p>
          </div>
        ) : (
          <div>
            <p role="status" className="font-semibold text-mute">Contestó la caseta</p>
            <p className="text-2xl font-extrabold [overflow-wrap:anywhere]">{llamada.visitante}</p>
            <p className="font-semibold text-mute">{MOTIVOS[llamada.motivo] ?? llamada.motivo}<span aria-hidden> · quedan {Math.floor(quedan / 60)}:{String(quedan % 60).padStart(2, "0")}</span></p>
          </div>
        )}
        {/* En el mismo lugar antes y después de autorizar: si cambiara de sitio, se cortaría la voz. */}
        {habla && decidido !== "no_autorizada" && (
          <Conversacion
            key={id}
            id={id!}
            lado="casa"
            casaLlama
            autorizada={decidido === "autorizada"}
            alColgar={(motivo) => {
              setHabla(false);
              setAvisoVoz(motivo ?? "La conversación terminó.");
              void consultar();
            }}
          />
        )}
        {!decidido && (
          <>
            {!habla && (
              <>
                <p role="status" className="rounded-lg bg-track p-3 text-sm font-semibold">{avisoVoz} Falta autorizar o no.</p>
                {!d.terminada_en && (
                  <button type="button" onClick={() => { setAvisoVoz(""); setHabla(true); }} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full border-2 border-navy text-navy`}>
                    <Phone aria-hidden size={20} />
                    Volver a hablar
                  </button>
                )}
              </>
            )}
            <p className="text-center text-sm text-mute">{llamada.dijoNo ? "Tu casa había dicho que no. Si quieres que pase, toca Autorizar." : "Hablar no deja pasar a nadie. Al final, elige:"}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={ocupado !== null} aria-busy={ocupado === "si"} onClick={() => void decidir(true)} className={`${buttonVariants({ variant: "accent", size: "lg" })} min-h-16 w-full flex-col gap-0.5 text-lg`}>
                <Check aria-hidden size={24} />
                {ocupado === "si" ? "Enviando…" : "Autorizar"}
              </button>
              <button type="button" disabled={ocupado !== null} aria-busy={ocupado === "no"} onClick={() => void decidir(false)} className={`${buttonVariants({ variant: "danger", size: "lg" })} min-h-16 w-full flex-col gap-0.5 text-lg`}>
                <X aria-hidden size={24} />
                {ocupado === "no" ? "Enviando…" : llamada.dijoNo ? "Dejar en no" : "No autorizar"}
              </button>
            </div>
          </>
        )}
        {fallo && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{fallo}</p>}
      </div>
    );
  }

  const sinHablar = d && d.estado !== "cancelada" && d.estado !== "contestada" ? textoSinHablar(d.estado, llamada.motivo) : null;
  const sinDecidir = d?.estado === "contestada" && !d.respuesta && !final;
  const puede = !decidido && d?.respuesta !== "autorizada" && ahora < hasta && veces < MAX_DEVOLUCIONES;
  return (
    <div className="space-y-3">
      {children}
      {(sinHablar || sinDecidir) && (
        <p role="status" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">{sinHablar ?? "Hablaste con la caseta, pero nadie tocó Autorizar: no lo dejan pasar."}</p>
      )}
      {puede && (
        <>
          <button type="button" disabled={ocupado !== null} aria-busy={ocupado === "llamar"} onClick={() => void llamar()} className={`${buttonVariants({ size: "lg" })} min-h-14 w-full text-lg`}>
            <PhoneCall aria-hidden size={22} />
            {ocupado === "llamar" ? "Llamando…" : d ? "Volver a llamar a la caseta" : "Llamar a la caseta"}
          </button>
          <p className="text-center text-sm text-mute">
            {d ? "" : "Habla con el vigilante y, si quieres que pase, autoriza en la llamada. "}Puedes llamar hasta las {hora(hasta)}{veces ? `, ${MAX_DEVOLUCIONES - veces === 1 ? "una vez más" : `${MAX_DEVOLUCIONES - veces} veces más`}` : ""}.
          </p>
        </>
      )}
      {fallo && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{fallo}</p>}
    </div>
  );
}

/** El mismo botón fuera de la pantalla de la llamada: en el chat (franja) y en «Llamadas y avisos». Al tocarlo se abre la llamada, ya sonando en la caseta. */
export function DevolverLlamada({ llamada, ahoraServidor, franja = false }: { llamada: { id: string; visitante: string; creado_en: string; expira_en: string; estado: EstadoLlamada }; ahoraServidor: number; franja?: boolean }) {
  const router = useRouter();
  const ahora = useHoraServidor(ahoraServidor);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState("");
  if (ahora >= Date.parse(llamada.expira_en) + VENTANA_CASA_MS) return null;

  async function llamar() {
    setOcupado(true);
    setFallo("");
    const error = await llamarCaseta(llamada.id).catch(() => SIN_RED);
    if (error) {
      setFallo(error);
      return setOcupado(false);
    }
    router.push(`/residente/interfon/${llamada.id}`);
  }

  return (
    <section aria-label="Llamar a la caseta" className={franja ? "space-y-2 bg-blue-soft px-4 py-3" : "space-y-2 rounded-2xl border border-line bg-blue-soft p-4"}>
      <p className="text-sm [overflow-wrap:anywhere]">
        <span className="block font-extrabold">La caseta te llamó a las {hora(Date.parse(llamada.creado_en))}: {llamada.visitante}</span>
        {llamada.estado === "no_autorizada" ? "Tu casa dijo que no." : llamada.estado === "cancelada" ? "La caseta canceló la llamada." : "Nadie autorizó."} ¿Quieres hablar con el vigilante?
      </p>
      <button type="button" disabled={ocupado} aria-busy={ocupado} onClick={() => void llamar()} className={`${buttonVariants({ size: "lg" })} w-full`}>
        <PhoneCall aria-hidden size={20} />
        {ocupado ? "Llamando…" : "Llamar a la caseta"}
      </button>
      {fallo && <p role="alert" className="text-sm font-semibold text-red">{fallo}</p>}
    </section>
  );
}
