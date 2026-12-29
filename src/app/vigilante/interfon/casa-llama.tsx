"use client";

import { Enlace as Link } from "@/app/enlace";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, CircleX, PhoneCall } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buttonVariants } from "@/components/tge";
import { COLUMNAS_DEVOLUCION, COLUMNAS_LLAMADA, MOTIVOS, type Devolucion, type Llamada } from "@/lib/interfon";
import { useVozOcupada } from "@/app/interfon/en-voz";
import { Conversacion } from "@/app/interfon/voz";
import { alCambiarAvisos, appCelular, suenaEnLaApp } from "@/app/residente/app-celular";
import { usePrepararTimbre, useTimbre } from "@/app/residente/interfon/timbre";
import { colgarACasa, contestarACasa, noAtenderACasa } from "./acciones";

const CADA_MS = 5000;
const ATENTO_MS = 1500;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false });

type Entrante = Devolucion & { llamada: Llamada };

/**
 * Una casa llama a la caseta: aparece encima de cualquier pantalla del vigilante y suena hasta que alguien de la caseta contesta o se
 * acaba el tiempo. La notificación la trae al momento (public/sw.js); sin ella, se consulta cada 5 segundos. La conversación vive aquí,
 * así que no se pierde lo que el vigilante tenía a medias. Si ya está en otra llamada, solo se le avisa arriba, sin sonido.
 */
export function CasaLlama({ condominioId, ahoraServidor, conPaquetes, conVisitas }: { condominioId: string; ahoraServidor: number; conPaquetes: boolean; conVisitas: boolean }) {
  const router = useRouter();
  const [lista, setLista] = useState<Entrante[]>([]);
  const [cerradas, setCerradas] = useState<string[]>([]);
  const [mia, setMia] = useState<Entrante | null>(null); // la que contestó este equipo
  const [colgada, setColgada] = useState(false);
  const [caida, setCaida] = useState(""); // la voz falló, pero la llamada sigue: se puede volver a entrar
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState("");
  const vozOcupada = useVozOcupada();

  // Manda la hora del servidor: con el reloj del equipo mal, la llamada podría no sonar.
  const desfase = useRef(0);
  const [ahora, setAhora] = useState(ahoraServidor);
  useEffect(() => {
    desfase.current = ahoraServidor - Date.now();
  }, [ahoraServidor]);

  const cargar = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const db = createClient();
    const { data, error } = await db
      .from("interfon_devoluciones")
      .select(COLUMNAS_DEVOLUCION)
      .eq("condominio_id", condominioId)
      .eq("estado", "llamando")
      .gte("expira_en", new Date(Date.now() + desfase.current).toISOString())
      .order("creado_en", { ascending: true })
      .limit(5);
    if (error) return; // se conserva lo que ya se ve
    setAhora(Date.now() + desfase.current);
    const suenan = (data ?? []) as Devolucion[];
    if (!suenan.length) return setLista((l) => (l.length ? [] : l));
    const { data: de } = await db.from("interfon_llamadas").select(COLUMNAS_LLAMADA).in("id", suenan.map((d) => d.llamada_id));
    const llamadas = new Map(((de ?? []) as Llamada[]).map((l) => [l.id, l]));
    setLista(suenan.flatMap((d) => (llamadas.has(d.llamada_id) ? [{ ...d, llamada: llamadas.get(d.llamada_id)! }] : [])));
  }, [condominioId]);

  const atento = lista.length > 0;
  useEffect(() => {
    const primera = setTimeout(() => void cargar(), 0);
    const reloj = setInterval(() => void cargar(), atento ? ATENTO_MS : CADA_MS);
    const alMensaje = (e: MessageEvent) => {
      if (e.data?.tipo === "interfon") void cargar();
    };
    document.addEventListener("visibilitychange", cargar);
    navigator.serviceWorker?.addEventListener("message", alMensaje);
    return () => {
      clearTimeout(primera);
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", cargar);
      navigator.serviceWorker?.removeEventListener("message", alMensaje);
    };
  }, [cargar, atento]);

  // Mientras habla, se consulta en qué va la casa: la respuesta se ve aquí al momento.
  const llamadaMia = mia?.llamada.id;
  const resuelta = mia ? mia.llamada.estado === "autorizada" || mia.respuesta !== null : false;
  useEffect(() => {
    if (!mia || !llamadaMia || resuelta) return;
    const db = createClient();
    const reloj = setInterval(async () => {
      if (Date.now() + desfase.current > Date.parse(mia.expira_en) + CADA_MS) return clearInterval(reloj);
      const [{ data: l }, { data: d }] = await Promise.all([
        db.from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("id", llamadaMia).maybeSingle(),
        db.from("interfon_devoluciones").select(COLUMNAS_DEVOLUCION).eq("id", mia.id).maybeSingle(),
      ]);
      setAhora(Date.now() + desfase.current);
      if (l && d) setMia((m) => (m?.id === mia.id ? { ...(d as Devolucion), llamada: l as Llamada } : m));
    }, ATENTO_MS);
    return () => clearInterval(reloj);
  }, [mia, llamadaMia, resuelta]);

  const suenan = lista.filter((e) => !cerradas.includes(e.id) && Date.parse(e.expira_en) > ahora);
  const entra = !mia ? suenan[0] : undefined;
  const otra = mia ? suenan.find((e) => e.id !== mia.id) : vozOcupada ? entra : undefined;
  const suena = !!entra && !vozOcupada;
  usePrepararTimbre();
  const [fin, setFin] = useState<number | null>(null);
  const idSuena = suena ? entra.id : null;
  const expira = suena ? entra.expira_en : null;
  useEffect(() => {
    const reloj = setTimeout(() => setFin(expira ? Date.parse(expira) - desfase.current : null), 0);
    return () => clearTimeout(reloj);
  }, [expira]);
  // Dentro de la app el timbre lo pone el celular; al contestar o quitarla aquí, también se calla allá.
  const [enLaApp, setEnLaApp] = useState(false);
  useEffect(() => {
    const revisar = () => void suenaEnLaApp(true).then(setEnLaApp);
    revisar();
    return alCambiarAvisos(revisar);
  }, []);
  useEffect(() => {
    if (idSuena) return () => void appCelular()?.callar({ llamada: idSuena }).catch(() => null);
  }, [idSuena]);
  const sinSonido = useTimbre(ocupado || !suena || enLaApp ? null : fin);

  // La hoja puede aparecer justo donde ya se iba a tocar otra cosa: los botones esperan un instante.
  const [lista600, setLista600] = useState<string | null>(null);
  useEffect(() => {
    if (!idSuena) return;
    const reloj = setTimeout(() => setLista600(idSuena), 600);
    return () => clearTimeout(reloj);
  }, [idSuena]);

  async function contestar(e: Entrante) {
    setOcupado(true);
    setFallo("");
    const error = await contestarACasa(e.id).catch(() => "No se pudo contestar. Revisa tu conexión e intenta de nuevo.");
    setOcupado(false);
    if (error) {
      setFallo(error);
      return void cargar();
    }
    setColgada(false);
    setCaida("");
    setMia({ ...e, estado: "contestada" });
  }

  async function noAtender(e: Entrante, motivo: "se_fue" | "ocupada") {
    setOcupado(true);
    setFallo("");
    const error = await noAtenderACasa(e.id, motivo).catch(() => "No se pudo avisar a la casa. Revisa tu conexión e intenta de nuevo.");
    setOcupado(false);
    if (error) return setFallo(error);
    setCerradas((c) => [...c, e.id]);
  }

  function colgar() {
    if (mia && !colgada) void colgarACasa(mia.id).catch(() => null);
    setColgada(true);
  }

  function cerrar() {
    colgar();
    setMia(null);
    setFallo("");
    router.refresh(); // si estaba en la pantalla de esa llamada, ahora muestra en qué quedó
  }

  const aviso = otra && (
    <p role="status" className="fixed inset-x-0 top-0 z-[95] mx-auto max-w-[420px] rounded-b-2xl bg-orange px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-center text-sm font-extrabold text-tinta-fija shadow-[0_6px_18px_rgb(19_44_75/0.3)]">
      También te llama la casa {otra.unidad}. Termina esta llamada para contestarle.
    </p>
  );
  if (!mia && (!entra || vozOcupada)) return aviso ?? null;

  const e = (mia ?? entra)!;
  const l = e.llamada;
  const autorizada = l.estado === "autorizada";
  const negada = !autorizada && e.respuesta === "no_autorizada";
  const registro = l.motivo === "entrega" && conPaquetes ? { href: `/vigilante/paquetes?llamada=${l.id}`, texto: "Registrar la entrega" } : conVisitas ? { href: `/vigilante/sin-qr?llamada=${l.id}`, texto: "Registrar la entrada" } : null;
  const puedeDecidir = Date.parse(e.expira_en) > ahora;
  return (
    <>
      {aviso}
      <div data-no-swipe className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60">
        <section role="alertdialog" aria-modal="true" aria-labelledby="titulo-casa-llama" className="hoja-sube max-h-[90dvh] w-full max-w-[420px] space-y-3 overflow-y-auto rounded-t-3xl bg-bg p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgb(0_0_0/0.3)]">
          <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-track" />
          <h2 id="titulo-casa-llama" className="text-2xl font-extrabold">{mia ? `Casa ${e.unidad}` : `Te llama la casa ${e.unidad}`}</h2>
          <div>
            <p className="text-lg font-extrabold [overflow-wrap:anywhere]">{l.visitante} · {MOTIVOS[l.motivo] ?? l.motivo}</p>
            <p className="text-sm text-mute">Le llamaste a las {hora(l.creado_en)}. {l.no_antes_en ? "Antes había dicho que no." : l.estado === "no_autorizada" ? "Dijo que no." : autorizada ? "" : l.contestada_en ? "Contestó y no decidió." : l.estado === "cancelada" ? "Cancelaste la llamada." : "Nadie contestó."}</p>
          </div>

          {!mia && (
            <>
              {sinSonido && <p role="status" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">Este equipo no deja sonar el timbre hasta que toques la pantalla.</p>}
              <button type="button" disabled={ocupado || lista600 !== e.id} aria-busy={ocupado} onClick={() => void contestar(e)} className={`${buttonVariants({ variant: "accent", size: "lg" })} min-h-16 w-full text-lg`}>
                <PhoneCall aria-hidden size={24} />
                Contestar
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={ocupado || lista600 !== e.id} onClick={() => void noAtender(e, "se_fue")} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full px-2`}>
                  Ya se fue
                </button>
                <button type="button" disabled={ocupado || lista600 !== e.id} onClick={() => void noAtender(e, "ocupada")} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full px-2`}>
                  No puedo contestar
                </button>
              </div>
            </>
          )}

          {mia && (
            <>
              {autorizada ? (
                <div role="status" className="flex items-center gap-4 rounded-2xl bg-green-soft p-4">
                  <CircleCheck aria-hidden size={48} className="shrink-0 text-accent" />
                  <div>
                    <p className="text-2xl font-extrabold">AUTORIZADO</p>
                    <p className="text-sm">La casa {e.unidad} autorizó{l.respondida_en ? ` a las ${hora(l.respondida_en)}` : ""}.</p>
                  </div>
                </div>
              ) : negada ? (
                <div role="status" className="flex items-center gap-4 rounded-2xl bg-red-soft p-4">
                  <CircleX aria-hidden size={48} className="shrink-0 text-red" />
                  <div>
                    <p className="text-2xl font-extrabold">NO AUTORIZADO</p>
                    <p className="text-sm">{l.motivo === "entrega" ? "No recibas la entrega ni dejes pasar." : "No dejes pasar."}</p>
                  </div>
                </div>
              ) : (
                <p role="status" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">
                  {puedeDecidir ? "Todavía no autoriza. No dejes pasar hasta que aquí diga AUTORIZADO, aunque te lo digan al hablar." : "La casa no tocó Autorizar, así que no está autorizado. No dejes pasar."}
                </p>
              )}
              {/* En el mismo lugar antes y después de autorizar: si cambiara de sitio, se cortaría la voz. */}
              {!colgada && !negada && !caida && <Conversacion key={e.id} id={e.id} lado="caseta" casaLlama autorizada={autorizada} alColgar={(motivo) => (motivo && !autorizada ? setCaida(motivo) : colgar())} />}
              {!colgada && !negada && caida && puedeDecidir && (
                <>
                  <p role="status" className="rounded-lg bg-track p-3 text-sm font-semibold">{caida}</p>
                  <button type="button" onClick={() => setCaida("")} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full border-2 border-navy text-navy`}>
                    Volver a hablar
                  </button>
                </>
              )}
              {autorizada && registro && !l.usada_en && (
                <Link href={registro.href} onClick={cerrar} className={`${buttonVariants({ size: "lg" })} w-full`}>
                  {registro.texto}
                </Link>
              )}
              <button type="button" onClick={cerrar} className={`${buttonVariants({ variant: "secondary", size: "lg" })} w-full`}>
                {colgada || negada ? "Cerrar" : "Terminar la llamada"}
              </button>
            </>
          )}
          {fallo && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{fallo}</p>}
        </section>
      </div>
    </>
  );
}
