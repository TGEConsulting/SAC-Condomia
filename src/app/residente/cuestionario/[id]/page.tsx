import Link from "next/link";
import { notFound } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { BotonEnvio } from "@/app/admin/componentes";
import { botonPrimario, campo } from "@/app/admin/ui";
import type { Estructura, Pregunta } from "@/lib/cuestionarios";
import { responderCuestionario } from "../../acciones";
import { Tarjeta } from "../../tarjeta";

const numero = (p: Pregunta) => (/^p\d+$/.test(p.id) ? `${p.id.slice(1)}. ` : "");

function Escala({ p }: { p: Pregunta }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex min-h-11 cursor-pointer items-center justify-center border-2 border-navy bg-surface font-extrabold has-[:checked]:bg-green has-[:checked]:text-[#132c4b]">
            <input type="radio" name={p.id} value={n} required={p.obligatoria} className="sr-only" />
            {n}
          </label>
        ))}
      </div>
      {p.extremos && (
        <p className="mt-1 flex justify-between text-xs text-mute">
          <span>1 = {p.extremos[0]}</span>
          <span>5 = {p.extremos[1]}</span>
        </p>
      )}
    </div>
  );
}

function Campo({ p, unidad }: { p: Pregunta; unidad: string | null }) {
  if (p.tipo === "texto")
    return p.id === "p1" ? (
      <input name={p.id} required defaultValue={unidad ?? ""} maxLength={20} inputMode="numeric" className={campo} />
    ) : (
      <textarea name={p.id} rows={3} maxLength={1000} className={`${campo} py-2`} />
    );
  if (p.tipo === "escala") return <Escala p={p} />;
  if (p.tipo === "unica" || p.tipo === "multiple") {
    const tipo = p.tipo === "unica" ? "radio" : "checkbox";
    return (
      <div className="space-y-2">
        {p.max && <p className="text-xs text-mute">Máximo {p.max}.</p>}
        {p.opciones!.map((o) => (
          <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 border border-line bg-surface px-3 py-2 text-sm has-[:checked]:border-navy has-[:checked]:bg-green-soft">
            <input type={tipo} name={p.id} value={o} required={p.tipo === "unica" && p.obligatoria} className="size-4 shrink-0" />
            {o}
          </label>
        ))}
        {p.otro && (
          <div className="flex min-h-11 items-center gap-3 border border-line bg-surface px-3 py-2 text-sm has-[:checked]:border-navy has-[:checked]:bg-green-soft">
            <input type={tipo} name={p.id} value="__otro" required={p.tipo === "unica" && p.obligatoria} className="size-4 shrink-0" aria-label="Otro" />
            <input name={`${p.id}__otro`} maxLength={200} placeholder="Otro: escríbalo aquí" className="min-h-9 flex-1 bg-transparent outline-none" />
          </div>
        )}
      </div>
    );
  }
  // tabla: una pregunta por fila, con una calificación de 1 a 5 en cada columna
  return (
    <div className="space-y-4">
      {p.filas!.map((fila, i) => (
        <div key={fila} className="border border-line bg-surface p-3">
          <p className="mb-2 text-sm font-semibold">{fila}</p>
          <div className="space-y-2">
            {p.columnas!.map((col, j) => (
              <div key={col}>
                {p.columnas!.length > 1 && <p className="mb-1 text-xs text-mute">{col}</p>}
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="flex min-h-10 cursor-pointer items-center justify-center border border-navy font-bold has-[:checked]:bg-green has-[:checked]:text-[#132c4b]">
                      <input type="radio" name={`${p.id}__${i}_${j}`} value={n} className="sr-only" />
                      {n}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default async function Cuestionario({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, abierto, cierra_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) notFound();
  const { data: previa } = await supabase.from("cuestionario_respuestas").select("id").eq("cuestionario_id", id).eq("user_id", user.id).maybeSingle();
  const e = c.estructura as Estructura;
  const cerrada = !c.abierto || (c.cierra_en && c.cierra_en < hoyISO());

  if (previa || cerrada)
    return (
      <>
        <h1 className="text-2xl">{c.titulo}</h1>
        <Tarjeta>
          <p className="font-semibold">{previa ? "Ya respondiste esta encuesta. ¡Gracias por participar!" : "Esta encuesta ya está cerrada."}</p>
          <Link href="/residente/comunidad" className="mt-3 inline-block underline">
            Volver a Comunidad
          </Link>
        </Tarjeta>
      </>
    );

  return (
    <>
      <h1 className="text-2xl">{c.titulo}</h1>
      <Tarjeta>
        <p className="text-sm">{e.introduccion}</p>
        <p className="mt-2 text-xs text-mute">{e.escala}</p>
      </Tarjeta>
      {error && (
        <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
          {error}
        </p>
      )}
      <form action={responderCuestionario.bind(null, id)} className="space-y-4">
        {e.secciones.map((s) => (
          <Tarjeta key={s.titulo} titulo={s.titulo}>
            {s.instruccion && <p className="mb-3 text-sm text-mute">{s.instruccion}</p>}
            <div className="space-y-5">
              {s.preguntas.map((p) => (
                <fieldset key={p.id} className="space-y-2">
                  {p.tipo !== "tabla" || s.preguntas.length > 1 ? (
                    <legend className="mb-2 text-sm font-extrabold">
                      {numero(p)}
                      {p.texto}
                    </legend>
                  ) : null}
                  <Campo p={p} unidad={unidad} />
                </fieldset>
              ))}
            </div>
          </Tarjeta>
        ))}
        <Tarjeta>
          <p className="text-xs text-mute">{e.aviso}</p>
          <BotonEnvio className={`${botonPrimario} mt-3 w-full`} pendiente="Enviando…">
            Enviar mis respuestas
          </BotonEnvio>
          <p className="mt-3 text-sm font-semibold">{e.cierre}</p>
        </Tarjeta>
      </form>
    </>
  );
}
