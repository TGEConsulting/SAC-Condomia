import { Enlace as Link } from "@/app/enlace";
import { PhoneCall, Search } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, etiquetaLlamada, MOTIVOS, type AvisoCasa, type Lado, type Llamada } from "@/lib/interfon";
import { casasBloqueadas, devolucionesDe } from "@/app/interfon/datos";
import { Etiqueta } from "@/app/admin/ui";
import { cn } from "@/components/tge";
import { FormularioLlamada } from "./formulario";

export const metadata = { title: "Interfón · Vigilancia" };

const ZONA = "America/Mexico_City";
const diaDe = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: ZONA });
/** Como en WhatsApp: la hora si es de hoy, «Ayer», o la fecha corta. */
function cuando(iso: string) {
  const d = new Date(iso);
  const ahora = new Date(ahoraMs());
  if (diaDe(d) === diaDe(ahora)) return d.toLocaleTimeString("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });
  if (diaDe(d) === diaDe(new Date(ahora.getTime() - 864e5))) return "Ayer";
  return d.toLocaleDateString("es-MX", { timeZone: ZONA, day: "numeric", month: "short" });
}

const fila = "flex min-h-16 touch-manipulation items-center gap-3 px-4 py-2 active:bg-track focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue";
const avatar = "flex size-12 shrink-0 items-center justify-center rounded-full bg-track text-sm font-extrabold text-navy";

/** Bandeja de la caseta, estilo WhatsApp: una conversación por casa y, aparte, las llamadas. Llamar a una casa queda en el botón de abajo. */
export default async function Interfon({ searchParams }: { searchParams: Promise<{ error?: string; casa?: string; llega?: string; motivo?: string; ver?: string; buscar?: string; llamar?: string }> }) {
  const { error, casa, llega, motivo, ver, buscar, llamar } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const [casasR, llamadasR, hilosR, bloqueadas] = await Promise.all([
    supabase.rpc("interfon_casas", { p_condominio: condominioId }),
    supabase.from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(30),
    supabase.rpc("interfon_hilos", { p_condominio: condominioId }),
    casasBloqueadas(supabase, condominioId),
  ]);
  const casas = Object.fromEntries(((casasR.data ?? []) as { unidad: string; aviso: AvisoCasa }[]).map((c) => [c.unidad, c.aviso]));
  const ahora = ahoraMs();
  const filtro = String(buscar ?? "").trim().slice(0, 10).toLowerCase();
  const coincide = (u: string) => !filtro || u.toLowerCase().startsWith(filtro);
  const llamadas = ((llamadasR.data ?? []) as Llamada[]).filter((l) => coincide(l.unidad));

  // Llamadas de las casas que nadie contestó, para quien acaba de entrar de turno.
  const perdidas = new Map(ver === "llamadas" ? (await devolucionesDe(supabase, llamadas.map((l) => l.id))).flatMap((d, i, todas) => (todas.findIndex((x) => x.llamada_id === d.llamada_id) === i && (d.estado === "sin_respuesta" || d.estado === "ocupada") ? [[d.llamada_id, d.creado_en] as const] : [])) : []);

  // Un renglón por casa; primero las que tienen algo sin leer y luego las más recientes.
  type Hilo = { unidad: string; texto: string; de: Lado; creado_en: string; sin_leer: number };
  const hilos = ((hilosR.data ?? []) as Hilo[])
    .filter((h) => coincide(h.unidad))
    .sort((a, b) => Number(b.sin_leer > 0) - Number(a.sin_leer > 0) || b.creado_en.localeCompare(a.creado_en))
    .slice(0, 50);
  const sinLeer = ((hilosR.data ?? []) as Hilo[]).reduce((n, h) => n + (h.sin_leer > 0 ? 1 : 0), 0);

  const enLlamadas = ver === "llamadas";
  // Desde «Entregas esperadas» o desde un chat llega con la casa ya puesta: el formulario se abre solo.
  const abrirLlamada = !!(error || casa || llega || motivo || llamar);
  const pestana = (activa: boolean) =>
    cn("flex min-h-12 flex-1 touch-manipulation items-center justify-center gap-2 border-b-4 text-sm font-extrabold", activa ? "border-green text-white" : "border-transparent text-white/70");
  const con = (extra: Record<string, string>) => `?${new URLSearchParams({ ...(filtro ? { buscar: filtro } : {}), ...extra })}`;

  return (
    <div className="-mx-4 pb-24">
      <div className="rounded-2xl bg-marca-fija text-white sm:mx-4">
        <div className="flex items-center gap-2 px-4 pb-2 pt-4">
          <h1 className="flex-1 text-2xl text-white">Interfón</h1>
        </div>
        <form role="search" action="/vigilante/interfon" className="px-4 pb-3">
          {enLlamadas && <input type="hidden" name="ver" value="llamadas" />}
          <div className="flex gap-2">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white/15 px-4">
              <Search size={18} aria-hidden className="shrink-0 text-white/80" />
              <span className="sr-only">Buscar casa</span>
              {/* Teclado normal: el numérico de iPhone no tiene tecla para buscar, y hay casas con letras. */}
              <input name="buscar" type="search" defaultValue={filtro} enterKeyHint="search" autoComplete="off" maxLength={10} placeholder="Buscar casa" className="min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-white/70 focus:outline-none" />
            </label>
            <button className="min-h-11 shrink-0 touch-manipulation rounded-full bg-white px-4 text-sm font-extrabold text-marca-fija active:bg-white/85 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">Buscar</button>
          </div>
        </form>
        <nav aria-label="Interfón" className="flex">
          <Link href={con({})} aria-current={!enLlamadas && !abrirLlamada ? "page" : undefined} className={pestana(!enLlamadas && !abrirLlamada)}>
            Mensajes
            {sinLeer > 0 && <span className="rounded-full bg-green px-2 text-xs text-tinta-fija">{sinLeer}<span className="sr-only"> casas sin leer</span></span>}
          </Link>
          <Link href={con({ ver: "llamadas" })} aria-current={enLlamadas && !abrirLlamada ? "page" : undefined} className={pestana(enLlamadas && !abrirLlamada)}>
            Llamadas
          </Link>
        </nav>
      </div>

      {error && <p role="alert" className="m-4 rounded-lg bg-red-soft p-3 font-semibold text-red">{error}</p>}
      {casasR.error && <p role="alert" className="m-4 rounded-lg bg-amber-soft p-3 text-sm font-semibold">No se pudo consultar qué casas tienen los avisos encendidos. Puedes llamar de todos modos.</p>}
      {filtro && (
        <p className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 text-sm">
          Casas que empiezan con «{filtro}»
          <Link href={enLlamadas ? "?ver=llamadas" : "?"} className="min-h-11 content-center font-semibold underline">Ver todas</Link>
        </p>
      )}

      {abrirLlamada && (
        <section id="llamar" aria-labelledby="t-llamar" className="scroll-mt-4 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 id="t-llamar" className="text-lg">Llamar a una casa</h2>
            <Link href={con(enLlamadas ? { ver: "llamadas" } : {})} className="flex min-h-11 items-center px-2 font-semibold text-navy underline">
              Cancelar
            </Link>
          </div>
          <FormularioLlamada key={`${casa}/${llega}/${motivo}`} casas={casas} bloqueadas={bloqueadas} inicial={{ unidad: String(casa ?? "").slice(0, 10), visitante: String(llega ?? "").slice(0, 80), motivo: motivo && Object.hasOwn(MOTIVOS, motivo) ? motivo : "" }} />
        </section>
      )}

      {!enLlamadas ? (
        hilos.length ? (
          <ul className="divide-y divide-line bg-surface">
            {hilos.map((h) => (
              <li key={h.unidad}>
                <Link href={`/vigilante/interfon/mensajes/${encodeURIComponent(h.unidad)}`} className={fila}>
                  <span aria-hidden className={avatar}>{h.unidad.slice(0, 4)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-extrabold">Casa {h.unidad}</span>
                    <span className={cn("block truncate text-sm", h.sin_leer > 0 ? "font-semibold text-navy" : "text-mute")}>{h.de === "caseta" ? "Tú: " : ""}{h.texto}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn("text-xs", h.sin_leer > 0 ? "font-extrabold text-[#3b8a1e] dark:text-green" : "text-mute")}>{cuando(h.creado_en)}</span>
                    {h.sin_leer > 0 && (
                      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-green px-1.5 text-xs font-extrabold text-tinta-fija">
                        {h.sin_leer}
                        <span className="sr-only"> sin leer</span>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-6 text-center text-mute">{filtro ? "Ninguna casa con ese número tiene mensajes." : "Todavía no hay mensajes de las casas."}</p>
        )
      ) : llamadas.length ? (
        <ul className="divide-y divide-line bg-surface">
          {llamadas.map((l) => {
            const e = etiquetaLlamada(l, ahora);
            return (
              <li key={l.id}>
                <Link href={`/vigilante/interfon/llamada/${l.id}`} className={fila}>
                  <span aria-hidden className={avatar}>{l.unidad.slice(0, 4)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">Casa {l.unidad} · {l.visitante}</span>
                    <span className="block text-sm text-mute">{MOTIVOS[l.motivo]} · {fechaHora(l.creado_en)}{l.regla_usada_en ? " · Entró por regla de la casa" : ""}{l.no_antes_en ? " · Antes dijo que no" : ""}</span>
                    {perdidas.has(l.id) && <span className="block text-sm font-semibold text-red">Te llamó y nadie contestó · {fechaHora(perdidas.get(l.id)!)}</span>}
                  </span>
                  <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="p-6 text-center text-mute">{filtro ? "No hay llamadas a esa casa." : "Todavía no hay llamadas."}</p>
      )}

      {!abrirLlamada && (
        <Link
          href={`${con({ llamar: "1", ...(enLlamadas ? { ver: "llamadas" } : {}) })}#llamar`}
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-[max(1rem,calc(50%-210px+1rem))] z-30 flex min-h-14 touch-manipulation items-center gap-2 rounded-full bg-orange px-5 font-extrabold text-tinta-fija shadow-[0_6px_18px_rgb(19_44_75/0.3)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue"
        >
          <PhoneCall size={20} aria-hidden />
          Llamar a una casa
        </Link>
      )}
    </div>
  );
}
