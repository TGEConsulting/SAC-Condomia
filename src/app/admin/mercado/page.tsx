import type { Metadata } from "next";
import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { ahoraMs, fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { urlsFirmadas } from "@/lib/fotos";
import { diasRestantes, etiquetaRubro, etiquetaTipo, REGLAS_MERCADO } from "@/lib/mercado";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { eliminarAnuncioAdmin, ocultarAnuncio, restaurarAnuncio } from "../mercado-acciones";
import { Aviso, botonSecundario, campo, Etiqueta, Titulo } from "../ui";

export const metadata: Metadata = { title: "Mercado vecinal · Administración" };

type Anuncio = {
  id: string;
  unidad: string;
  nombre: string;
  tipo: string;
  rubro: string;
  titulo: string;
  descripcion: string | null;
  precio: number | null;
  whatsapp: string | null;
  fotos: string[];
  estado: string;
  motivo_moderacion: string | null;
  moderado_en: string | null;
  vence_en: string;
  creado_en: string;
};
type Reporte = { id: string; anuncio_id: string; unidad: string; motivo: string; creado_en: string };

const FILTROS = [
  { clave: "revisar", etiqueta: "Por revisar" },
  { clave: "visibles", etiqueta: "Visibles" },
  { clave: "ocultos", etiqueta: "Ocultos" },
  { clave: "cerrados", etiqueta: "Cerrados o vencidos" },
  { clave: "todos", etiqueta: "Todos" },
] as const;

export default async function MercadoAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; ver?: string }> }) {
  const sp = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: anuncios }, { data: reportes }] = await Promise.all([
    supabase.from("mercado_anuncios").select("*").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(300),
    supabase.from("mercado_reportes").select("id, anuncio_id, unidad, motivo, creado_en").eq("condominio_id", condominioId).eq("descartado", false).order("creado_en"),
  ]);
  const todos = (anuncios ?? []) as Anuncio[];
  const porAnuncio = new Map<string, Reporte[]>();
  for (const r of (reportes ?? []) as Reporte[]) porAnuncio.set(r.anuncio_id, [...(porAnuncio.get(r.anuncio_id) ?? []), r]);

  const ahora = ahoraMs();
  const visible = (a: Anuncio) => a.estado === "activo" && Date.parse(a.vence_en) > ahora;
  const grupos: Record<string, (a: Anuncio) => boolean> = {
    revisar: (a) => a.estado === "en_revision" || (visible(a) && porAnuncio.has(a.id)),
    visibles: visible,
    ocultos: (a) => a.estado === "oculto",
    cerrados: (a) => a.estado === "vendido" || (a.estado === "activo" && !visible(a)),
    todos: () => true,
  };
  const porRevisar = todos.filter(grupos.revisar).length;
  const ver = FILTROS.some((f) => f.clave === sp.ver) ? (sp.ver as string) : porRevisar ? "revisar" : "visibles";
  const lista = todos.filter(grupos[ver]);
  const urls = await urlsFirmadas(supabase, lista.flatMap((a) => a.fotos));

  return (
    <>
      <Titulo>Mercado vecinal</Titulo>
      <Aviso ok={sp.ok} error={sp.error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Los residentes publican sin esperar aprobación. Aquí revisas lo que reportan sus vecinos y ocultas lo que no cumpla las reglas. Con reportes de 3 unidades
        distintas, un anuncio se oculta solo hasta que lo revises.
      </p>
      <details className="mb-4 max-w-3xl border-2 border-navy bg-surface">
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
          <span>Reglas que aceptan los residentes al publicar</span>
        </summary>
        <ul className="list-disc space-y-1 border-t border-line p-4 pl-9 text-sm">
          {REGLAS_MERCADO.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>

      <nav aria-label="Filtrar anuncios" className="mb-4 flex flex-wrap gap-2">
        {FILTROS.map((f) => {
          const n = todos.filter(grupos[f.clave]).length;
          const activo = f.clave === ver;
          return (
            <Link
              key={f.clave}
              href={`/admin/mercado?ver=${f.clave}`}
              aria-current={activo ? "page" : undefined}
              className={`${botonSecundario} inline-flex items-center ${activo ? "bg-green text-tinta-fija" : ""}`}
            >
              {f.etiqueta} ({n})
            </Link>
          );
        })}
      </nav>

      {!lista.length && <p className="border-2 border-navy bg-surface p-6 text-center text-mute">{ver === "revisar" ? "No hay anuncios por revisar." : "No hay anuncios aquí."}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {lista.map((a) => {
          const reps = porAnuncio.get(a.id) ?? [];
          const fotos = a.fotos.map((r) => urls.get(r)).filter((u): u is string => !!u);
          const vigente = visible(a);
          return (
            <section key={a.id} className="border-2 border-navy bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                {vigente && <Etiqueta tono="verde">Visible · {diasRestantes(a.vence_en, ahora)} días</Etiqueta>}
                {a.estado === "en_revision" && <Etiqueta tono="ambar">Oculto por reportes</Etiqueta>}
                {a.estado === "oculto" && <Etiqueta tono="rojo">Oculto por la administración</Etiqueta>}
                {a.estado === "vendido" && <Etiqueta>Cerrado por su anunciante</Etiqueta>}
                {a.estado === "activo" && !vigente && <Etiqueta>Vencido</Etiqueta>}
                {!!reps.length && <Etiqueta tono="rojo">{reps.length} {reps.length === 1 ? "reporte" : "reportes"}</Etiqueta>}
              </div>
              <h2 className="mt-2 text-lg font-extrabold [overflow-wrap:anywhere]">{a.titulo}</h2>
              <p className="text-sm text-mute">
                {etiquetaTipo(a.tipo)} · {etiquetaRubro(a.rubro)}
                {a.tipo === "regalo" ? " · Gratis" : a.precio !== null ? ` · ${mxn(Number(a.precio))}` : ""}
              </p>
              <p className="text-sm">
                {a.nombre} · unidad {a.unidad} · publicado el {fechaCorta(a.creado_en)}
                {a.whatsapp ? ` · WhatsApp ${a.whatsapp}` : ""}
              </p>
              {a.descripcion && <p className="mt-2 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{a.descripcion}</p>}
              {!!fotos.length && (
                <div className="mt-2 flex gap-2 overflow-x-auto">
                  {fotos.map((u, i) => (
                    <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt={`Foto ${i + 1} de ${a.titulo}`} loading="lazy" className="h-24 w-24 border-2 border-navy object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {a.estado === "oculto" && a.motivo_moderacion && (
                <p className="mt-2 text-sm">
                  <span className="font-semibold">Motivo:</span> {a.motivo_moderacion}
                  {a.moderado_en ? ` (${fechaCorta(a.moderado_en)})` : ""}
                </p>
              )}
              {!!reps.length && (
                <div className="mt-3 border-2 border-red bg-red-soft p-3 text-sm">
                  <p className="font-extrabold text-red">Reportes de vecinos</p>
                  <ul className="mt-1 space-y-1">
                    {reps.map((r) => (
                      <li key={r.id} className="[overflow-wrap:anywhere]">
                        Unidad {r.unidad} · {fechaCorta(r.creado_en)}: {r.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-3 space-y-2">
                {a.estado !== "oculto" && a.estado !== "vendido" && (
                  <details open={a.estado === "en_revision"}>
                    <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-extrabold">
                      <span>Ocultar anuncio</span>
                    </summary>
                    <form action={ocultarAnuncio.bind(null, a.id)} className="space-y-2">
                      <label className="block text-sm font-semibold">
                        Motivo (lo verá el anunciante) <span aria-hidden>*</span>
                        <input name="motivo" required minLength={3} maxLength={300} placeholder="Ej. No se permite vender medicamentos" className={campo} />
                      </label>
                      <BotonEnvio className="min-h-11 w-full border-2 border-red bg-surface px-4 font-extrabold text-red" pendiente="Ocultando…">
                        Ocultar y avisar al anunciante
                      </BotonEnvio>
                    </form>
                  </details>
                )}
                {(a.estado === "oculto" || a.estado === "en_revision" || reps.length > 0) && (
                  <form action={restaurarAnuncio.bind(null, a.id)}>
                    <BotonConfirmar
                      mensaje={a.estado === "activo" ? `¿Descartar los reportes de «${a.titulo}»? El anuncio sigue visible.` : `¿Volver a mostrar «${a.titulo}» a los vecinos? Sus reportes se descartan.`}
                      className={`${botonSecundario} w-full`}
                    >
                      {a.estado === "activo" ? "Descartar reportes" : "Volver a mostrar"}
                    </BotonConfirmar>
                  </form>
                )}
                <form action={eliminarAnuncioAdmin.bind(null, a.id)}>
                  <BotonConfirmar mensaje={`¿Eliminar «${a.titulo}» de la unidad ${a.unidad}? No se puede deshacer.`} className="min-h-11 w-full border-2 border-red bg-surface font-extrabold text-red">
                    Eliminar
                  </BotonConfirmar>
                </form>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
