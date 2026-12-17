import { BotonEnvio } from "@/app/admin/componentes";
import { botonPrimario, campo } from "@/app/admin/ui";
import { numerar, tituloSeccion, type Estructura, type Pregunta } from "@/lib/cuestionarios";
import { Tarjeta } from "@/app/residente/tarjeta";
import { ControlCuestionario } from "@/app/cuestionario-control";


function Leyenda({ extremos }: { extremos: [string, string] }) {
  return (
    <p className="mt-1.5 flex justify-between gap-3 text-xs font-semibold">
      <span>1 = {extremos[0]}</span>
      <span className="text-right">5 = {extremos[1]}</span>
    </p>
  );
}

function Escala({ p }: { p: Pregunta }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex min-h-11 cursor-pointer items-center justify-center border-2 border-navy bg-surface font-extrabold touch-manipulation has-[:checked]:bg-green has-[:checked]:text-primary-foreground has-[:checked]:ring-2 has-[:checked]:ring-navy has-[:checked]:ring-inset has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue">
            <input type="radio" name={p.id} value={n}  className="sr-only" />
            {n}
          </label>
        ))}
      </div>
      {p.extremos && <Leyenda extremos={p.extremos} />}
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
        {p.max && (
          <p data-contador={p.id} className="text-xs font-semibold text-mute">
            Elige máximo {p.max}.
          </p>
        )}
        {p.opciones!.map((o) => (
          <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 border border-line bg-surface px-3 py-2 text-sm has-[:checked]:border-navy has-[:checked]:bg-green-soft">
            <input type={tipo} name={p.id} value={o} data-max={p.tipo === "multiple" ? p.max : undefined} className="size-4 shrink-0" />
            <span>
              {o}
              {p.detalles?.[o] && <span className="mt-0.5 block text-xs font-normal text-mute">{p.detalles[o]}</span>}
            </span>
          </label>
        ))}
        {p.otro && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 border border-line bg-surface px-3 py-2 text-sm has-[:checked]:border-navy has-[:checked]:bg-green-soft">
            {/* Al escribir en el texto, ControlCuestionario marca esta opción. */}
            <input type={tipo} name={p.id} value="__otro" data-max={p.tipo === "multiple" ? p.max : undefined} className="size-4 shrink-0" aria-label="Otro" />
            <input name={`${p.id}__otro`} maxLength={200} placeholder="Otro: escríbalo aquí" aria-label="Otro: escríbalo aquí" className="min-h-11 min-w-0 flex-1 border-b border-mute bg-transparent" />
          </label>
        )}
      </div>
    );
  }
  // tabla: una calificación de 1 a 5 por cada concepto (y columna)
  return (
    <div className="space-y-4">
      {p.extremos && <Leyenda extremos={p.extremos} />}
      {p.filas!.map((fila, i) => (
        <div key={fila} className="border border-line bg-surface p-3">
          <p className="text-sm font-semibold">{fila}</p>
          {p.detalles?.[fila] && <p className="mt-0.5 text-xs text-mute">{p.detalles[fila]}</p>}
          <div className="mb-2" />
          <div className="space-y-2">
            {p.columnas!.map((col, j) => (
              <div key={col}>
                {p.columnas!.length > 1 && <p className="mb-1 text-xs text-mute">{col}</p>}
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="flex min-h-11 cursor-pointer items-center justify-center border border-navy font-bold touch-manipulation has-[:checked]:bg-green has-[:checked]:font-extrabold has-[:checked]:text-primary-foreground has-[:checked]:ring-2 has-[:checked]:ring-navy has-[:checked]:ring-inset has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue">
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

/** Formulario del cuestionario. Se usa en la app del residente, en el enlace público, en la captura de formatos impresos y en la vista previa. */
export function FormularioCuestionario({
  estructura: e,
  accion,
  unidad = null,
  soloLectura = false,
  etiquetaEnvio = "Enviar mis respuestas",
  trampa = false,
  borradorClave,
}: {
  estructura: Estructura;
  accion?: (formData: FormData) => void | Promise<void>;
  unidad?: string | null;
  soloLectura?: boolean;
  etiquetaEnvio?: string;
  /** Campo oculto que solo llenan los robots (enlace público). */
  trampa?: boolean;
  /** Identifica la encuesta para guardar las respuestas en el dispositivo mientras se llenan. */
  borradorClave?: string;
}) {
  const nums = numerar(e);
  return (
    <form action={accion} className="space-y-4">
      <fieldset disabled={soloLectura} className="space-y-4">
        {!soloLectura && <ControlCuestionario clave={borradorClave} />}
        {trampa && <input name="sitio_web" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] size-0 opacity-0" />}
        {e.secciones.map((s, i) => (
          <Tarjeta key={s.titulo} titulo={tituloSeccion(i, s.titulo)}>
            {s.instruccion && <p className="mb-3 text-sm text-mute">{s.instruccion}</p>}
            <div className="space-y-5">
              {s.preguntas.map((p) => (
                <fieldset key={p.id} className="space-y-2">
                  {!p.sinNumero && (
                    <legend className="mb-2 text-sm font-extrabold">
                      {nums.get(p.id)}. {p.texto}
                    </legend>
                  )}
                  <Campo p={p} unidad={unidad} />
                </fieldset>
              ))}
            </div>
          </Tarjeta>
        ))}
      </fieldset>
      <Tarjeta>
        <p className="text-xs text-mute">{e.aviso}</p>
        {!soloLectura && (
          <BotonEnvio className={`${botonPrimario} mt-3 w-full`} pendiente="Enviando…">
            {etiquetaEnvio}
          </BotonEnvio>
        )}
        <p className="mt-3 text-sm font-semibold">{e.cierre}</p>
      </Tarjeta>
    </form>
  );
}
