import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { URL_SITIO } from "@/lib/envio";
import { numerar, tituloSeccion, type Estructura, type Pregunta } from "@/lib/cuestionarios";
import { BotonImprimir, QR } from "@/app/admin/qr";

export const metadata: Metadata = { title: "Formato impreso de la encuesta", robots: { index: false, follow: false } };

const Caja = () => <span className="mr-2 inline-block size-3.5 shrink-0 border border-black align-[-2px]" />;
const Circulos = () => (
  <span className="inline-flex gap-2">
    {[1, 2, 3, 4, 5].map((n) => (
      <span key={n} className="inline-flex size-6 items-center justify-center rounded-full border border-black text-xs">
        {n}
      </span>
    ))}
  </span>
);

function Respuesta({ p }: { p: Pregunta }) {
  if (p.tipo === "texto")
    return p.id === "p1" ? <p>Número de casa: ____________</p> : <div className="mt-1 h-14 border-b border-black" />;
  if (p.tipo === "escala")
    return (
      <p className="flex flex-wrap items-center gap-3">
        <Circulos />
        {p.extremos && <span className="text-[10px] font-bold">1 = {p.extremos[0]} · 5 = {p.extremos[1]}</span>}
      </p>
    );
  if (p.tipo === "unica" || p.tipo === "multiple")
    return (
      <ul className="space-y-0.5">
        {p.max && <li className="text-[10px]">Máximo {p.max}.</li>}
        {p.opciones!.map((o) => (
          <li key={o} className="flex items-start">
            <Caja />
            <span>
              {o}
              {p.detalles?.[o] && <span className="block text-[9px] text-gray-700">{p.detalles[o]}</span>}
            </span>
          </li>
        ))}
        {p.otro && (
          <li className="flex items-start">
            <Caja />
            Otro: ______________________________
          </li>
        )}
      </ul>
    );
  const cols = p.columnas!;
  const simple = cols.length === 1;
  return (
    <>
    {p.extremos && <p className="mb-1 text-[10px] font-bold">Califique de 1 a 5: 1 = {p.extremos[0]} · 5 = {p.extremos[1]}</p>}
    <table className="w-full border-collapse text-[10px]">
      <thead>
        <tr>
          <th className="border border-black p-1 text-left">Concepto</th>
          {simple ? (
            <th className="border border-black p-1">Calificación (1–5)</th>
          ) : (
            cols.map((c) => (
              <th key={c} className="w-16 border border-black p-1">
                {c}
              </th>
            ))
          )}
        </tr>
      </thead>
      <tbody>
        {p.filas!.map((f) => (
          <tr key={f} className="break-inside-avoid">
            <td className="border border-black p-1">
              {f}
              {p.detalles?.[f] && <span className="block text-[9px] text-gray-700">{p.detalles[f]}</span>}
            </td>
            {simple ? (
              <td className="w-40 border border-black p-1 text-center">1 · 2 · 3 · 4 · 5</td>
            ) : (
              cols.map((c) => <td key={c} className="border border-black p-1 text-center">&nbsp;</td>)
            )}
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

export default async function Imprimir({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite"]);
  let titulo = TITULO_BOSQUE;
  let e: Estructura = ESTRUCTURA_BOSQUE;
  let cierre: string | null = null;
  let enlace: string | null = null;
  if (id !== "previa") {
    const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, cierra_en, token").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
    if (!c) notFound();
    titulo = c.titulo;
    e = c.estructura as Estructura;
    cierre = c.cierra_en;
    enlace = `${URL_SITIO}/encuesta/${c.token}`;
  }
  const nums = numerar(e);
  const fechaCierre = cierre ? new Date(`${cierre}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) : "____________________";

  return (
    <main className="mx-auto max-w-[800px] bg-white p-6 text-[11px] leading-snug text-black">
      <style>{`@page { size: A4; margin: 12mm; } @media print { .no-imprimir { display: none !important; } body { background: #fff !important; } }`}</style>
      <div className="no-imprimir mb-4 flex flex-wrap items-center gap-3 rounded border border-gray-400 bg-gray-100 p-3 text-sm">
        <BotonImprimir className="rounded border-2 border-black bg-white px-3 py-2 font-bold" />
        <span>{id === "previa" ? "Vista previa del formato: el código QR aparece al publicar la encuesta." : "Usa «Guardar como PDF» para compartirlo."}</span>
      </div>

      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div>
          <p className="text-xs font-bold uppercase">Condominio {condominio.nombre}</p>
          <h1 className="text-xl font-extrabold">“{titulo}”</h1>
          <p className="mt-1">Fecha de cierre: {fechaCierre} · Tiempo estimado: {e.minutos ?? 7} minutos</p>
          <p className="mt-1">Entregue este formato lleno en: ______________________________</p>
        </div>
        {enlace && (
          <div className="flex shrink-0 flex-col items-center text-center">
            <QR valor={enlace} tamano={96} />
            <p className="mt-1 max-w-[130px] text-[9px]">Responda en línea escaneando el QR o en {enlace.replace("https://", "")}</p>
          </div>
        )}
      </header>

      <p className="mt-3">{e.introduccion}</p>
      <p className="mt-2 font-semibold">Escala: {e.escala}</p>
      <p className="mt-1">Casa: ____________ (máximo 2 encuestas por casa)</p>

      {e.secciones.map((s, i) => (
        <section key={s.titulo} className="mt-4">
          <h2 className="bg-black px-2 py-1 text-xs font-bold uppercase text-white">{tituloSeccion(i, s.titulo)}</h2>
          {s.instruccion && <p className="mt-1 italic">{s.instruccion}</p>}
          <div className="space-y-3 pt-2">
            {s.preguntas.map((p) => (
              <div key={p.id} className={p.tipo === "tabla" ? "" : "break-inside-avoid"}>
                {!p.sinNumero && p.id !== "p1" && (
                  <p className="mb-1 font-bold">
                    {nums.get(p.id)}. {p.texto}
                  </p>
                )}
                <Respuesta p={p} />
              </div>
            ))}
          </div>
        </section>
      ))}

      <footer className="mt-5 border-t border-black pt-2">
        <p className="text-[10px]">
          <strong>Aviso de privacidad:</strong> {e.aviso}
        </p>
        <p className="mt-2 text-sm font-bold">{e.cierre}</p>
      </footer>
    </main>
  );
}
