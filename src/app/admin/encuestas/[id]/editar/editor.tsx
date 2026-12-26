"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { confirmar } from "@/app/confirmar";
import type { Estructura, Pregunta, Seccion } from "@/lib/cuestionarios";
import { guardarBorrador } from "../../../cuestionarios-acciones";

const campo = "mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm";
const boton = "min-h-11 min-w-11 border-2 border-navy bg-surface px-2 text-sm font-extrabold disabled:opacity-40";

const TIPOS: { valor: Pregunta["tipo"]; etiqueta: string }[] = [
  { valor: "texto", etiqueta: "Texto libre" },
  { valor: "unica", etiqueta: "Una opción" },
  { valor: "multiple", etiqueta: "Varias opciones" },
  { valor: "escala", etiqueta: "Escala de 1 a 5" },
  { valor: "tabla", etiqueta: "Tabla de calificaciones (1 a 5)" },
];

type P = {
  id: string;
  texto: string;
  tipo: Pregunta["tipo"];
  obligatoria: boolean;
  opciones: string;
  max: string;
  otro: boolean;
  ext1: string;
  ext2: string;
  filas: string;
  columnas: string;
  detalles?: Record<string, string>;
  sinNumero?: boolean;
};
type S = { titulo: string; instruccion: string; preguntas: P[] };

const aP = (p: Pregunta): P => ({
  id: p.id,
  texto: p.texto,
  tipo: p.tipo,
  obligatoria: !!p.obligatoria,
  opciones: (p.opciones ?? []).map((o) => (p.detalles?.[o] ? `${o} | ${p.detalles[o]}` : o)).join("\n"),
  max: p.max ? String(p.max) : "",
  otro: !!p.otro,
  ext1: p.extremos?.[0] ?? "",
  ext2: p.extremos?.[1] ?? "",
  filas: (p.filas ?? []).map((f) => (p.detalles?.[f] ? `${f} | ${p.detalles[f]}` : f)).join("\n"),
  columnas: (p.columnas ?? []).join("\n"),
  detalles: p.detalles,
  sinNumero: p.sinNumero,
});
const lineas = (t: string) =>
  t
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
/** Cada línea es «Texto» o «Texto | descripción». */
function conDescripcion(t: string): { items: string[]; detalles?: Record<string, string> } {
  const items: string[] = [];
  const detalles: Record<string, string> = {};
  for (const l of lineas(t)) {
    const i = l.indexOf(" | ");
    const nombre = (i < 0 ? l : l.slice(0, i)).trim();
    const detalle = i < 0 ? "" : l.slice(i + 3).trim();
    if (!nombre) continue;
    items.push(nombre);
    if (detalle) detalles[nombre] = detalle;
  }
  return { items, detalles: Object.keys(detalles).length ? detalles : undefined };
}
const dePregunta = (p: P): Pregunta => {
  const ops = conDescripcion(p.opciones);
  const fil = conDescripcion(p.filas);
  return {
  id: p.id,
  texto: p.texto,
  tipo: p.tipo,
  obligatoria: p.obligatoria || undefined,
  sinNumero: p.sinNumero,
  opciones: p.tipo === "unica" || p.tipo === "multiple" ? ops.items : undefined,
  max: p.tipo === "multiple" && Number(p.max) >= 1 ? Number(p.max) : undefined,
  otro: p.tipo === "unica" || p.tipo === "multiple" ? p.otro : undefined,
  extremos: (p.tipo === "escala" || p.tipo === "tabla") && p.ext1.trim() && p.ext2.trim() ? [p.ext1.trim(), p.ext2.trim()] : undefined,
  filas: p.tipo === "tabla" ? fil.items : undefined,
  columnas: p.tipo === "tabla" ? lineas(p.columnas) : undefined,
  detalles: p.tipo === "tabla" ? fil.detalles : p.tipo === "unica" || p.tipo === "multiple" ? ops.detalles : undefined,
  };
};

function mover<T>(lista: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= lista.length) return lista;
  const c = [...lista];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
}

export function Editor({ id, titulo: tituloInicial, estructura }: { id: string; titulo: string; estructura: Estructura }) {
  const [titulo, setTitulo] = useState(tituloInicial);
  const [g, setG] = useState({
    minutos: String(estructura.minutos ?? ""),
    introduccion: estructura.introduccion,
    escala: estructura.escala,
    aviso: estructura.aviso,
    cierre: estructura.cierre,
  });
  const [secs, setSecs] = useState<S[]>(
    estructura.secciones.map((s) => ({ titulo: s.titulo, instruccion: s.instruccion ?? "", preguntas: s.preguntas.map(aP) })),
  );
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pendiente, empezar] = useTransition();

  // Cambios sin guardar: se compara lo que hay en pantalla con lo último que se guardó.
  const actual = JSON.stringify({ titulo, g, secs });
  const [guardado, setGuardado] = useState(actual);
  const sucio = actual !== guardado;
  const salir = useRef(false);
  useEffect(() => {
    if (!sucio) return;
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault();
    // Los enlaces de la app no recargan la página: se pregunta antes de seguirlos.
    const alTocarEnlace = (e: MouseEvent) => {
      const enlace = (e.target as Element | null)?.closest?.("a[href]");
      if (!enlace || enlace.getAttribute("target") === "_blank") return;
      if (salir.current) return;
      e.preventDefault();
      e.stopPropagation();
      void confirmar("¿Salir sin guardar? Los cambios de la encuesta se pierden.", { accion: "Salir sin guardar", peligro: true }).then((si) => {
        if (!si) return;
        salir.current = true;
        (enlace as HTMLElement).click();
        salir.current = false;
      });
    };
    window.addEventListener("beforeunload", alSalir);
    document.addEventListener("click", alTocarEnlace, true);
    return () => {
      window.removeEventListener("beforeunload", alSalir);
      document.removeEventListener("click", alTocarEnlace, true);
    };
  }, [sucio]);

  const setSec = (i: number, cambio: Partial<S>) => setSecs((l) => l.map((s, k) => (k === i ? { ...s, ...cambio } : s)));
  const setPreg = (si: number, pi: number, cambio: Partial<P>) =>
    setSecs((l) => l.map((s, k) => (k === si ? { ...s, preguntas: s.preguntas.map((p, m) => (m === pi ? { ...p, ...cambio } : p)) } : s)));
  const nuevaPregunta = (si: number) =>
    setSecs((l) =>
      l.map((s, k) =>
        k === si
          ? {
              ...s,
              preguntas: [
                ...s.preguntas,
                { id: `q${Date.now().toString(36)}${s.preguntas.length}`, texto: "", tipo: "unica", obligatoria: false, opciones: "Sí\nNo", max: "", otro: false, ext1: "", ext2: "", filas: "", columnas: "" },
              ],
            }
          : s,
      ),
    );

  function guardar() {
    const e: Estructura = {
      minutos: Number(g.minutos) || undefined,
      introduccion: g.introduccion,
      escala: g.escala,
      aviso: g.aviso,
      cierre: g.cierre,
      secciones: secs.map<Seccion>((s) => ({ titulo: s.titulo, instruccion: s.instruccion || undefined, preguntas: s.preguntas.map(dePregunta) })),
    };
    const alGuardar = actual;
    empezar(async () => {
      const r = await guardarBorrador(id, titulo, JSON.stringify(e));
      setMsg(r);
      if (r?.ok) setGuardado(alGuardar);
    });
  }

  const total = secs.reduce((n, s) => n + s.preguntas.filter((p) => !p.sinNumero).length, 0);

  return (
    <div className="max-w-3xl space-y-5">
      <div className="space-y-3 border-2 border-navy bg-surface p-4">
        <label className="block text-sm font-semibold">
          Título de la encuesta
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={150} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Introducción (la ven los residentes antes de empezar)
          <textarea value={g.introduccion} onChange={(e) => setG({ ...g, introduccion: e.target.value })} rows={4} className={campo} />
        </label>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <label className="block text-sm font-semibold">
            Leyenda de la escala 1 a 5
            <input value={g.escala} onChange={(e) => setG({ ...g, escala: e.target.value })} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Minutos estimados
            <input value={g.minutos} onChange={(e) => setG({ ...g, minutos: e.target.value })} inputMode="numeric" className={campo} />
          </label>
        </div>
        <label className="block text-sm font-semibold">
          Aviso de privacidad
          <textarea value={g.aviso} onChange={(e) => setG({ ...g, aviso: e.target.value })} rows={3} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Mensaje de agradecimiento
          <input value={g.cierre} onChange={(e) => setG({ ...g, cierre: e.target.value })} className={campo} />
        </label>
        <p className="text-xs text-mute">
          {secs.length} secciones · {total} preguntas. La primera pregunta (número de casa) es fija: identifica la respuesta y evita duplicados.
        </p>
      </div>

      {secs.map((s, si) => (
        <section key={si} className="space-y-3 border-2 border-navy bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-extrabold">Sección {si + 1}</p>
            <span className="flex-1" />
            <button type="button" className={boton} aria-label={`Subir la sección ${si + 1}`} disabled={si <= 1} onClick={() => setSecs((l) => mover(l, si, -1))}>
              ↑
            </button>
            <button type="button" className={boton} aria-label={`Bajar la sección ${si + 1}`} disabled={si === 0 || si === secs.length - 1} onClick={() => setSecs((l) => mover(l, si, 1))}>
              ↓
            </button>
            <button
              type="button"
              className={`${boton} px-3`}
              disabled={si === 0}
              onClick={async () => (await confirmar("¿Eliminar esta sección y sus preguntas?", { accion: "Eliminar sección" })) && setSecs((l) => l.filter((_, k) => k !== si))}
            >
              Eliminar sección
            </button>
          </div>
          <label className="block text-sm font-semibold">
            Título de la sección
            <input value={s.titulo} onChange={(e) => setSec(si, { titulo: e.target.value })} maxLength={120} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Descripción o instrucción (opcional)
            <textarea value={s.instruccion} onChange={(e) => setSec(si, { instruccion: e.target.value })} rows={2} className={campo} />
          </label>

          {s.preguntas.map((p, pi) => {
            const fija = si === 0 && pi === 0;
            return (
              <div key={p.id} className="space-y-2 border border-line bg-bg p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-extrabold text-mute">{fija ? "Pregunta fija" : "Pregunta"}</p>
                  <span className="flex-1" />
                  {!fija && (
                    <>
                      <button type="button" className={boton} aria-label="Subir la pregunta" disabled={pi === 0 || (si === 0 && pi === 1)} onClick={() => setSec(si, { preguntas: mover(s.preguntas, pi, -1) })}>
                        ↑
                      </button>
                      <button type="button" className={boton} aria-label="Bajar la pregunta" disabled={pi === s.preguntas.length - 1} onClick={() => setSec(si, { preguntas: mover(s.preguntas, pi, 1) })}>
                        ↓
                      </button>
                      <button type="button" className={`${boton} px-3`} onClick={async () => (await confirmar("¿Quitar esta pregunta?", { accion: "Quitar" })) && setSec(si, { preguntas: s.preguntas.filter((_, k) => k !== pi) })}>
                        Quitar
                      </button>
                    </>
                  )}
                </div>
                <label className="block text-sm font-semibold">
                  Texto de la pregunta
                  <textarea value={p.texto} disabled={fija} onChange={(e) => setPreg(si, pi, { texto: e.target.value })} rows={2} className={campo} />
                </label>
                {!fija && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm font-semibold">
                        Tipo de respuesta
                        <select value={p.tipo} onChange={(e) => setPreg(si, pi, { tipo: e.target.value as Pregunta["tipo"] })} className={campo}>
                          {TIPOS.map((t) => (
                            <option key={t.valor} value={t.valor}>
                              {t.etiqueta}
                            </option>
                          ))}
                        </select>
                      </label>
                      {p.tipo !== "tabla" && p.tipo !== "multiple" && (
                        <label className="flex min-h-11 items-center gap-2 self-end text-sm font-semibold">
                          <input type="checkbox" checked={p.obligatoria} onChange={(e) => setPreg(si, pi, { obligatoria: e.target.checked })} className="size-5 accent-green" />
                          Obligatoria
                        </label>
                      )}
                    </div>
                    {(p.tipo === "unica" || p.tipo === "multiple") && (
                      <>
                        <label className="block text-sm font-semibold">
                          Opciones (una por línea; para agregar una descripción escribe «Opción | descripción»)
                          <textarea value={p.opciones} onChange={(e) => setPreg(si, pi, { opciones: e.target.value })} rows={5} className={campo} />
                        </label>
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                            <input type="checkbox" checked={p.otro} onChange={(e) => setPreg(si, pi, { otro: e.target.checked })} className="size-5 accent-green" />
                            Permitir «Otro» con texto libre
                          </label>
                          {p.tipo === "multiple" && (
                            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                              Máximo a elegir
                              <input
                                value={p.max}
                                onChange={(e) => setPreg(si, pi, { max: e.target.value })}
                                inputMode="numeric"
                                placeholder="sin límite"
                                className="min-h-11 w-24 rounded-lg border border-line bg-bg px-2"
                              />
                            </label>
                          )}
                        </div>
                      </>
                    )}
                    {(p.tipo === "escala" || p.tipo === "tabla") && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-sm font-semibold">
                          Qué significa el 1
                          <input value={p.ext1} onChange={(e) => setPreg(si, pi, { ext1: e.target.value })} placeholder="Muy insatisfecho" className={campo} />
                        </label>
                        <label className="block text-sm font-semibold">
                          Qué significa el 5
                          <input value={p.ext2} onChange={(e) => setPreg(si, pi, { ext2: e.target.value })} placeholder="Muy satisfecho" className={campo} />
                        </label>
                      </div>
                    )}
                    {p.tipo === "tabla" && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-sm font-semibold">
                          Conceptos a calificar (uno por línea; descripción opcional con «Concepto | descripción»)
                          <textarea value={p.filas} onChange={(e) => setPreg(si, pi, { filas: e.target.value })} rows={5} className={campo} />
                        </label>
                        <label className="block text-sm font-semibold">
                          Aspectos a calificar en cada concepto (uno por línea; si queda vacío, una sola calificación)
                          <textarea value={p.columnas} onChange={(e) => setPreg(si, pi, { columnas: e.target.value })} rows={5} className={campo} />
                        </label>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
          <button type="button" className={`${boton} px-3`} onClick={() => nuevaPregunta(si)}>
            + Agregar pregunta
          </button>
        </section>
      ))}

      <button type="button" className={`${boton} px-3`} onClick={() => setSecs((l) => [...l, { titulo: "", instruccion: "", preguntas: [] }])}>
        + Agregar sección
      </button>

      {/* En celular queda justo encima de la barra inferior fija (56 px + borde + zona segura). */}
      <div className="sticky bottom-[calc(3.625rem+env(safe-area-inset-bottom))] z-30 -mx-1 flex items-center gap-3 border-t-2 border-navy bg-bg p-3 md:bottom-0">
        <button type="button" onClick={guardar} disabled={pendiente} aria-busy={pendiente} className="min-h-11 shrink-0 border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija disabled:opacity-60">
          {pendiente ? "Guardando…" : "Guardar borrador"}
        </button>
        {sucio && !pendiente && (
          <span role="status" className="text-sm font-semibold text-amber">
            Hay cambios sin guardar
          </span>
        )}
        {msg?.ok && !sucio && (
          <span role="status" className="text-sm font-semibold">
            {msg.ok}
          </span>
        )}
        {msg?.error && (
          <span role="alert" className="text-sm font-semibold text-red">
            {msg.error}
          </span>
        )}
      </div>
    </div>
  );
}
