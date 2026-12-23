import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, etiquetaLlamada, MOTIVOS, type AvisoCasa, type Lado, type Llamada } from "@/lib/interfon";
import { Etiqueta } from "@/app/admin/ui";
import { casasRestringidas } from "@/app/interfon/datos";
import { Regreso } from "../regreso";
import { FormularioLlamada } from "./formulario";

export const metadata = { title: "Llamar a una casa · Vigilancia" };

const fila = "flex min-h-14 touch-manipulation items-center justify-between gap-3 px-4 py-2 active:bg-track focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue";

export default async function Interfon({ searchParams }: { searchParams: Promise<{ error?: string; casa?: string; llega?: string; motivo?: string }> }) {
  const { error, casa, llega, motivo } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const [casasR, llamadasR, hilosR, restringidas] = await Promise.all([
    supabase.rpc("interfon_casas", { p_condominio: condominioId }),
    supabase.from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(10),
    supabase.rpc("interfon_hilos", { p_condominio: condominioId }),
    casasRestringidas(supabase, condominioId),
  ]);
  const casas = Object.fromEntries(((casasR.data ?? []) as { unidad: string; aviso: AvisoCasa }[]).map((c) => [c.unidad, c.aviso]));
  const llamadas = (llamadasR.data ?? []) as Llamada[];
  const ahora = ahoraMs();

  // Un renglón por casa; primero las que tienen algo sin leer y luego las más recientes.
  type Hilo = { unidad: string; texto: string; de: Lado; creado_en: string; sin_leer: number };
  const lista = ((hilosR.data ?? []) as Hilo[]).sort((a, b) => Number(b.sin_leer > 0) - Number(a.sin_leer > 0) || b.creado_en.localeCompare(a.creado_en)).slice(0, 30);

  return (
    <>
      <Regreso />
      <h1 className="text-2xl">Llamar a una casa</h1>
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error}</p>}
      {casasR.error && <p role="alert" className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">No se pudo consultar qué casas tienen los avisos encendidos. Puedes llamar de todos modos.</p>}
      {/* Desde «Entregas esperadas» llega con la casa y la empresa ya puestas. */}
      <FormularioLlamada key={`${casa}/${llega}/${motivo}`} casas={casas} restringidas={restringidas} inicial={{ unidad: String(casa ?? "").slice(0, 10), visitante: String(llega ?? "").slice(0, 80), motivo: motivo && Object.hasOwn(MOTIVOS, motivo) ? motivo : "" }} />

      {!!lista.length && (
        <section aria-labelledby="mensajes" className="border-2 border-navy bg-surface">
          <h2 id="mensajes" className="px-4 pt-4 text-lg">Mensajes</h2>
          <ul className="divide-y divide-line">
            {lista.map((h) => (
              <li key={h.unidad}>
                <Link href={`/vigilante/interfon/mensajes/${encodeURIComponent(h.unidad)}`} className={fila}>
                  <span className="min-w-0">
                    <span className="block font-extrabold">Casa {h.unidad}</span>
                    <span className="block truncate text-sm text-mute">{h.de === "caseta" ? "Caseta: " : ""}{h.texto}</span>
                  </span>
                  {h.sin_leer > 0 && (
                    <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-orange px-2 text-sm font-extrabold text-tinta-fija">
                      {h.sin_leer}
                      <span className="sr-only"> sin leer</span>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!llamadas.length && (
        <section aria-labelledby="recientes" className="border-2 border-navy bg-surface">
          <h2 id="recientes" className="px-4 pt-4 text-lg">Llamadas recientes</h2>
          <ul className="divide-y divide-line">
            {llamadas.map((l) => {
              const e = etiquetaLlamada(l, ahora);
              return (
                <li key={l.id}>
                  <Link href={`/vigilante/interfon/llamada/${l.id}`} className={fila}>
                    <span className="min-w-0">
                      <span className="block truncate font-extrabold">Casa {l.unidad} · {l.visitante}</span>
                      <span className="block text-sm text-mute">{MOTIVOS[l.motivo]} · {fechaHora(l.creado_en)}{l.regla_usada_en ? " · Entró por regla de la casa" : ""}</span>
                    </span>
                    <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
