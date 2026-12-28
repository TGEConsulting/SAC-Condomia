"use client";

import { Enlace as Link } from "@/app/enlace";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { COLUMNAS_LLAMADA, MARGEN_TARDE_MS, type EstadoLlamada, type Llamada } from "@/lib/interfon";
import { alCambiarAvisos, appCelular, suenaEnLaApp } from "../app-celular";
import { claveDe, useEnPantalla } from "./en-pantalla";
import { ResponderLlamada } from "./responder";
import { usePrepararTimbre, useTimbre } from "./timbre";

const CADA_MS = 8000;
/** Mientras suena se consulta más seguido, para callar pronto si otra persona de la casa ya respondió. */
const SONANDO_MS = 2000;
const TERMINADA = new Set<EstadoLlamada>(["autorizada", "no_autorizada", "cancelada"]);
/** También termina si nadie contestó y la caseta ya registró la entrada por la regla de la casa. */
const yaTermino = (l: Llamada) => TERMINADA.has(l.estado) || !!l.regla_usada_en;

/**
 * Con Condomia abierta, la llamada de la caseta aparece encima de cualquier pantalla del residente. La notificación la trae
 * al momento (mensaje de public/sw.js); sin avisos encendidos, se consulta cada 8 segundos.
 * Suena y vibra hasta que alguien de la casa responde, se cierra o se acaba el tiempo.
 */
export function LlamadaEntrante({ condominioId, unidad, ahoraServidor, voz = false }: { condominioId: string; unidad: string; ahoraServidor: number; voz?: boolean }) {
  const enPantalla = useEnPantalla();
  const [llamada, setLlamada] = useState<Llamada | null>(null);
  const [cerradas, setCerradas] = useState<string[]>([]);
  const [respondida, setRespondida] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [hablaEn, setHablaEn] = useState<string | null>(null); // la llamada en la que esta persona está hablando
  // Cuánto va adelantado o atrasado el reloj del celular: manda la hora del servidor, o la llamada podría no sonar.
  const desfase = useRef(0);
  useEffect(() => {
    desfase.current = ahoraServidor - Date.now();
  }, [ahoraServidor]);

  const cargar = useCallback(async (aunqueNoSeVea?: unknown) => {
    if (aunqueNoSeVea !== true && document.visibilityState !== "visible") return;
    // La más reciente, aunque acabe de vencer: quien tardó en entrar a la app todavía puede responder.
    const { data, error } = await createClient()
      .from("interfon_llamadas")
      .select(COLUMNAS_LLAMADA)
      .eq("condominio_id", condominioId)
      .eq("unidad", unidad)
      .gte("expira_en", new Date(Date.now() + desfase.current - MARGEN_TARDE_MS).toISOString())
      .order("expira_en", { ascending: false }) // un segundo intento de una llamada anterior cuenta como la más reciente
      .limit(1);
    if (error) return;
    const l = data?.[0] as Llamada | undefined;
    const nueva = l ? { ...l, expira_en: new Date(Date.parse(l.expira_en) - desfase.current).toISOString() } : null;
    // Una llamada que ya terminó solo interesa si es la que está en pantalla: así se ve en qué quedó.
    setLlamada((previa) => (nueva && yaTermino(nueva) && previa?.id !== nueva.id ? null : nueva));
  }, [condominioId, unidad]);

  useEffect(() => {
    void cargar();
    const reloj = setInterval(() => void cargar(), CADA_MS);
    const alMensaje = (e: MessageEvent) => {
      if (e.data?.tipo === "interfon") void cargar();
    };
    document.addEventListener("visibilitychange", cargar);
    navigator.serviceWorker?.addEventListener("message", alMensaje);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", cargar);
      navigator.serviceWorker?.removeEventListener("message", alMensaje);
    };
  }, [cargar]);

  const clave = llamada && claveDe(llamada);
  const oculta = !llamada || !clave || cerradas.includes(clave) || enPantalla === clave;
  const suena = !!llamada && !oculta && llamada.estado === "llamando" && !llamada.contestada_en && respondida !== clave && !enviando;
  // En la app para celular suena el tono de llamada del teléfono: aquí solo se muestra la hoja, y al atenderla se calla el tono.
  const [enLaApp, setEnLaApp] = useState(false);
  useEffect(() => {
    const revisar = () => void suenaEnLaApp().then(setEnLaApp);
    revisar();
    return alCambiarAvisos(revisar); // al activarlos en la tarjeta, sin recargar la página
  }, []);
  const idSonando = suena ? llamada.id : null;
  useEffect(() => {
    if (idSonando) return () => void appCelular()?.callar({ llamada: idSonando }).catch(() => null);
  }, [idSonando]);
  usePrepararTimbre();
  const sinSonido = useTimbre(suena && !enLaApp ? Date.parse(llamada.expira_en) : null);
  useEffect(() => {
    if (!suena) return;
    const reloj = setInterval(() => void cargar(true), SONANDO_MS);
    return () => clearInterval(reloj);
  }, [suena, cargar]);

  // La respuesta, de esta persona o de otra de la casa, se deja ver unos segundos antes de quitar la hoja. Si autorizó y sigue
  // hablando, la hoja se queda hasta que alguien cuelgue.
  const conBoton = voz && llamada?.estado === "cancelada"; // tiempo para leer que la caseta canceló y tocar «Llamar a la caseta»
  const terminada = llamada && (respondida === clave || yaTermino(llamada)) ? clave : null;
  useEffect(() => {
    if (!terminada || hablaEn === terminada) return;
    const reloj = setTimeout(() => setCerradas((c) => [...c, terminada]), conBoton ? 15_000 : 3000);
    return () => clearTimeout(reloj);
  }, [terminada, hablaEn, conBoton]);

  if (!llamada || oculta) return null;
  return (
    <div data-no-swipe className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60">
      <section role="alertdialog" aria-modal="true" aria-labelledby="titulo-llamada" className="hoja-sube max-h-[90dvh] w-full max-w-[420px] space-y-3 overflow-y-auto rounded-t-3xl bg-bg p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgb(0_0_0/0.3)]">
        <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-track" />
        <h2 id="titulo-llamada" className="text-lg">Llaman de la caseta</h2>
        {sinSonido && <p role="status" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">Tu celular no deja sonar el timbre hasta que toques la pantalla.</p>}
        <ResponderLlamada key={claveDe(llamada)} id={llamada.id} visitante={llamada.visitante} motivo={llamada.motivo} estado={llamada.estado} abierta={!yaTermino(llamada)} voz={voz} ofreceLlamar={voz} contestada={!!llamada.contestada_en} porRegla={!!llamada.regla_usada_en} venceEnMs={Date.parse(llamada.expira_en)} alEnviar={setEnviando} alHablar={(si) => setHablaEn(si ? claveDe(llamada) : null)} alResponder={() => setRespondida(claveDe(llamada))} />
        <div className="flex items-center justify-between gap-2 pt-1 text-sm font-semibold">
          <Link href={`/residente/interfon/${llamada.id}`} className="flex min-h-11 items-center px-2 text-navy underline">
            Escribir a la caseta
          </Link>
          <button type="button" onClick={() => setCerradas((c) => [...c, claveDe(llamada)])} className="min-h-11 px-2 text-mute underline">
            {!terminada ? "Ocultar sin responder" : hablaEn === terminada ? "Colgar y cerrar" : "Cerrar"}
          </button>
        </div>
      </section>
    </div>
  );
}
