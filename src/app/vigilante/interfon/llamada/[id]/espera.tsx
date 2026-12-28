"use client";

import { Enlace as Link } from "@/app/enlace";
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, CircleX, PhoneMissed, PhoneOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buttonVariants } from "@/components/tge";
import { BotonConfirmar } from "@/app/admin/componentes";
import { fechaCorta } from "@/lib/fechas";
import { autorizacionVigente, AVISO_RECIBIR, COLUMNAS_LLAMADA, ESPERA_SEG, estadoVisible, instruccionSinDecidir, MARGEN_TARDE_MS, MAX_INTENTOS, NO_CONTESTO_AVISADA, type EntregaAvisada, type Llamada } from "@/lib/interfon";
import { Conversacion, usePrepararVoz } from "@/app/interfon/voz";
import { cerrarLlamada, enviarDesdeCaseta, repetirLlamada } from "../../acciones";
import { noContesto } from "../../../acciones";

const CONSULTA_MS = 2000;
/** Con voz se consulta más seguido: la casa ya contestó y espera oír a la caseta. */
const CONSULTA_VOZ_MS = 1000;
const REPETIR_MS = 11_000;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false });

/** La espera del vigilante: cuenta regresiva, repetición del aviso y la respuesta de la casa, que se consulta cada 2 segundos. */
export function EsperaRespuesta({ inicial, ahoraServidor, registro, sinRespuesta, bloqueada = false, avisadas, falloAvisadas, voz = false }: {
  inicial: Llamada;
  ahoraServidor: number;
  registro: { href: string; texto: string } | null;
  /** Lo que manda la regla de la casa cuando nadie contesta. No aplica si contestaron y no decidieron. */
  sinRespuesta: { texto: string; avisar: boolean; registro: { href: string; texto: string } | null };
  /** La casa quedó bloqueada después de la llamada: no se le vuelve a llamar. */
  bloqueada?: boolean;
  /** Entregas que esta casa avisó con «Llamar cuando llegue»: si es una de ellas, manda ese aviso y no la regla. */
  avisadas: EntregaAvisada[];
  falloAvisadas: boolean;
  /** La casa puede contestar y hablar antes de autorizar. */
  voz?: boolean;
}) {
  const [l, setL] = useState(inicial);
  const [ahora, setAhora] = useState(ahoraServidor);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState("");
  const [sinRed, setSinRed] = useState(false);
  const [avisada, setAvisada] = useState(false);
  const [cual, setCual] = useState<string | null>(null); // la entrega avisada que eligió el vigilante, o «ninguna»
  const id = inicial.id;

  const consultar = useCallback(async () => {
    const { data, error } = await createClient().from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("id", id).maybeSingle();
    setSinRed(!!error);
    if (data) setL(data as Llamada);
  }, [id]);

  // El reloj avanza desde la hora del servidor: si el del celular de la caseta está mal, la cuenta no se altera.
  useEffect(() => {
    const inicio = performance.now();
    const reloj = setInterval(() => setAhora(ahoraServidor + performance.now() - inicio), 1000);
    return () => clearInterval(reloj);
  }, [ahoraServidor]);

  const llamando = l.estado === "llamando";
  const contestada = llamando && !!l.contestada_en;
  const sinMicrofono = usePrepararVoz(voz && llamando);
  // El intento en el que esta pantalla empezó a hablar: al autorizar, la conversación sigue hasta que alguien cuelgue.
  const [habladoEn, setHabladoEn] = useState(0);
  const [colgadoEn, setColgadoEn] = useState(0);
  const sigueHablando = voz && habladoEn === l.intentos && colgadoEn !== l.intentos;
  if (voz && contestada && habladoEn !== l.intentos) setHabladoEn(l.intentos);
  // Se sigue consultando un rato después de la espera, por si la casa contesta tarde.
  const pendiente = !l.regla_usada_en && (llamando || l.estado === "sin_respuesta") && ahora < Date.parse(l.expira_en) + MARGEN_TARDE_MS;
  useEffect(() => {
    if (!pendiente) return;
    const reloj = setInterval(() => void consultar(), voz && llamando ? CONSULTA_VOZ_MS : CONSULTA_MS);
    return () => clearInterval(reloj);
  }, [pendiente, consultar, voz, llamando]);

  // El aviso se repite solo durante la espera; la base ignora las repeticiones de más.
  useEffect(() => {
    if (!llamando || contestada) return;
    const reloj = setInterval(() => void repetirLlamada(id, false).catch(() => null), REPETIR_MS);
    return () => clearInterval(reloj);
  }, [llamando, contestada, id, l.intentos]);

  const visible = estadoVisible(l, ahora);
  // Contestó y habló, pero nadie tocó un botón: no es «nadie contestó», y la regla de la casa no aplica.
  const sinDecidir = visible === "sin_respuesta" && !!l.contestada_en;
  const quedanIntentos = !bloqueada && l.intentos < MAX_INTENTOS;
  const cerrada = useRef(0);
  useEffect(() => {
    // Al llegar a cero, una sola vez por intento: el residente ve la llamada perdida.
    if (!llamando || visible !== "sin_respuesta" || cerrada.current === l.intentos) return;
    cerrada.current = l.intentos;
    void cerrarLlamada(id, false).then(consultar).catch(() => null);
  }, [llamando, visible, id, l.intentos, consultar]);

  async function hacer(accion: () => Promise<string | null>) {
    setOcupado(true);
    setFallo("");
    const error = await accion().catch(() => "No se pudo. Revisa tu conexión e intenta de nuevo.");
    if (error) setFallo(error);
    await consultar();
    setOcupado(false);
  }

  /** El residente recibe su paquete en la caseta: se le avisa por el chat, y aquí no se registra nada. */
  async function avisarQueReciba() {
    const error = await enviarDesdeCaseta(l.unidad, AVISO_RECIBIR);
    if (!error) setAvisada(true);
    return error;
  }

  const quedan = Math.max(0, Math.ceil((Date.parse(l.expira_en) - ahora) / 1000));
  const restan = Math.min(ESPERA_SEG, quedan);
  // Si contestaron sin decidir, ni la entrega avisada ni la regla: sí contestaron, y hay que volver a llamar.
  const esperada = sinDecidir ? undefined : avisadas.find((e) => e.id === cual);
  // Ya se registró por la regla: esta llamada no sirve para nadie más.
  const yaPorRegla = !!l.regla_usada_en;
  const porElegir = !yaPorRegla && !bloqueada && !sinDecidir && avisadas.length > 0 && cual === null;
  const vaLaRegla = !yaPorRegla && !sinDecidir && !esperada && !porElegir;
  const otraVez = (
    <Link href="/vigilante/interfon?llamar=1#llamar" className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full border-2 border-navy text-navy`}>
      Llamar a otra casa
    </Link>
  );

  return (
    <section className="space-y-3">
      {/* Solo el estado se anuncia; el contador que cambia cada segundo queda fuera para no repetirse sin parar. */}
      <p role="status" className="sr-only">
        {visible === "llamando" ? (contestada ? `Contestó la casa ${l.unidad}. Espera su respuesta.` : `Llamando a la casa ${l.unidad}.`) : visible === "autorizada" ? "Autorizado." : visible === "no_autorizada" ? "No autorizado." : visible === "sin_respuesta" ? "Sin respuesta." : "Llamada cancelada."}
      </p>
      {visible === "llamando" && contestada && (
        <div className="space-y-3 rounded-2xl bg-green-soft p-4 text-center">
          <p className="text-xl font-extrabold">Contestó la casa {l.unidad}</p>
          {sinMicrofono && <p role="alert" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">Permite el micrófono en este equipo para que la casa te oiga.</p>}
          <p className="text-sm">Todavía no autoriza. Espera su respuesta en esta pantalla.<span aria-hidden> Quedan {Math.floor(quedan / 60)}:{String(quedan % 60).padStart(2, "0")}.</span></p>
          <button type="button" disabled={ocupado} onClick={() => void hacer(() => cerrarLlamada(id, true))} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
            Terminar la llamada
          </button>
        </div>
      )}
      {visible === "llamando" && !contestada && (
        <div className="space-y-3 rounded-2xl bg-blue-soft p-4 text-center">
          <p className="text-xl font-extrabold">Llamando a la casa {l.unidad}…</p>
          <p aria-hidden className="text-5xl font-extrabold tabular-nums">{restan}</p>
          <progress aria-label="Tiempo de espera" max={ESPERA_SEG} value={restan} className="h-2 w-full accent-green" />
          {sinMicrofono && <p role="alert" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">Permite el micrófono en este equipo para que la casa te oiga.</p>}
          <p className="text-sm">El aviso se repite solo mientras esperas.{l.intentos > 1 ? ` Intento ${l.intentos} de ${MAX_INTENTOS}.` : ""}</p>
          <button type="button" disabled={ocupado} onClick={() => void hacer(() => cerrarLlamada(id, true))} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
            Cancelar la llamada
          </button>
        </div>
      )}
      {visible === "autorizada" && (
        <>
          <div className="flex items-center gap-4 rounded-2xl bg-green-soft p-4">
            <CircleCheck aria-hidden size={48} className="shrink-0 text-accent" />
            <div>
              <p className="text-2xl font-extrabold">AUTORIZADO</p>
              <p className="text-sm">La casa {l.unidad} autorizó a las {l.respondida_en ? hora(l.respondida_en) : ""}.{l.no_antes_en ? ` Antes, a las ${hora(l.no_antes_en)}, había dicho que no.` : ""}</p>
            </div>
          </div>
          {sigueHablando && <p className="text-sm">Pueden seguir hablando. Al registrar la entrada o salir de esta pantalla, se cuelga.</p>}
          {!autorizacionVigente(l, ahora) ? (
            <p role="status" className="rounded-lg bg-track p-3 font-semibold">{l.usada_en ? "Ya se registró con esta autorización. Si llega alguien más, vuelve a llamar." : "Esta autorización ya venció. Vuelve a llamar."}</p>
          ) : (
            registro && <Link href={registro.href} className={`${buttonVariants({ size: "lg" })} w-full`}>{registro.texto}</Link>
          )}
        </>
      )}
      {/* En el mismo lugar antes y después de autorizar: si cambiara de sitio, se cortaría la voz. */}
      {voz && habladoEn === l.intentos && (contestada || visible === "autorizada") && <Conversacion key={l.intentos} id={id} lado="caseta" autorizada={visible === "autorizada"} alColgar={() => setColgadoEn(l.intentos)} />}
      {visible === "autorizada" && otraVez}
      {visible === "no_autorizada" && (
        <>
          <div className="flex items-center gap-4 rounded-2xl bg-red-soft p-4">
            <CircleX aria-hidden size={48} className="shrink-0 text-red" />
            <div>
              <p className="text-2xl font-extrabold">NO AUTORIZADO</p>
              <p className="text-sm">La casa {l.unidad} respondió a las {l.respondida_en ? hora(l.respondida_en) : ""}.</p>
            </div>
          </div>
          {otraVez}
        </>
      )}
      {visible === "sin_respuesta" && (
        <>
          <div className="flex items-center gap-4 rounded-2xl bg-amber-soft p-4">
            {sinDecidir ? <PhoneOff aria-hidden size={40} className="shrink-0 text-amber" /> : <PhoneMissed aria-hidden size={40} className="shrink-0 text-amber" />}
            <div>
              <p className="text-xl font-extrabold">{sinDecidir ? "Contestó sin decidir" : "Sin respuesta"}</p>
              <p className="text-sm">{yaPorRegla ? `Se registró por la regla de la casa a las ${hora(l.regla_usada_en!)}. Si llega alguien más, vuelve a llamar.` : sinDecidir ? instruccionSinDecidir(l.unidad, l.motivo, quedanIntentos) : porElegir ? "Nadie contestó. La casa avisó entregas y pidió que le llamaran al llegar. ¿Es una de estas?" : esperada ? NO_CONTESTO_AVISADA : sinRespuesta.texto}</p>
            </div>
          </div>
          {porElegir && (
            <div role="group" aria-label="Entregas que avisó la casa" className="space-y-2">
              {avisadas.map((e) => (
                <button key={e.id} type="button" onClick={() => setCual(e.id)} className="block min-h-14 w-full touch-manipulation rounded-xl border border-line bg-surface px-4 py-2 text-left active:bg-track">
                  <span className="block font-extrabold [overflow-wrap:anywhere]">{e.mensajeria ?? "Empresa sin indicar"}</span>
                  <span className="block text-sm text-mute [overflow-wrap:anywhere]">{e.guia ? `Guía ${e.guia}` : "Sin guía"}{e.fecha_estimada ? ` · Estimada ${fechaCorta(`${e.fecha_estimada}T12:00:00`)}` : ""}</span>
                </button>
              ))}
              <button type="button" onClick={() => setCual("ninguna")} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
                Ninguna de estas
              </button>
            </div>
          )}
          {falloAvisadas && !sinDecidir && !yaPorRegla && <p role="alert" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">No se pudo ver si la casa avisó esta entrega. Búscala en Entregas esperadas antes de seguir.</p>}
          {esperada && (
            <form action={noContesto.bind(null, esperada.id)}>
              <BotonConfirmar mensaje={`¿Marcar como no recibida la entrega de ${esperada.mensajeria ?? "empresa sin indicar"} para la casa ${l.unidad}? Se avisa a la casa y no se puede deshacer.`} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
                Marcar como no recibida
              </BotonConfirmar>
            </form>
          )}
          {/* Lo que pide la regla de la casa va primero y destacado; volver a llamar queda como segunda opción. */}
          {vaLaRegla && sinRespuesta.registro && <Link href={sinRespuesta.registro.href} className={`${buttonVariants({ size: "lg" })} w-full`}>{sinRespuesta.registro.texto}</Link>}
          {yaPorRegla || bloqueada ? null : quedanIntentos ? (
            <button type="button" disabled={ocupado} onClick={() => void hacer(() => repetirLlamada(id, true))} className={`${buttonVariants({ variant: vaLaRegla && sinRespuesta.registro ? "secondary" : "primary", size: "lg" })} w-full ${vaLaRegla && sinRespuesta.registro ? "border-2 border-navy text-navy" : ""}`}>
              {sinDecidir ? "Volver a llamar" : "Intentar otra vez"}
            </button>
          ) : (
            <p className="text-sm text-mute">Ya se intentó {MAX_INTENTOS} veces.</p>
          )}
          {vaLaRegla && sinRespuesta.avisar &&
            (avisada ? (
              <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Aviso enviado a la casa {l.unidad}.</p>
            ) : (
              <button type="button" disabled={ocupado} onClick={() => void hacer(avisarQueReciba)} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
                Avisar que lo reciba en caseta
              </button>
            ))}
          {!yaPorRegla && !sinDecidir && cual !== null && (
            <button type="button" onClick={() => setCual(null)} className="min-h-11 w-full text-sm font-semibold text-navy underline">
              Volver a elegir la entrega
            </button>
          )}
          {otraVez}
        </>
      )}
      {visible === "cancelada" && (
        <>
          <p className="rounded-2xl bg-track p-4 font-semibold">Cancelaste esta llamada.{voz && !bloqueada ? ` Si la casa ${l.unidad} quiere hablar contigo, te puede llamar en los próximos 30 minutos.` : ""}</p>
          {otraVez}
        </>
      )}
      {fallo && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{fallo}</p>}
      {sinRed && pendiente && <p role="status" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">Sin conexión: la respuesta puede tardar en aparecer.</p>}
    </section>
  );
}
