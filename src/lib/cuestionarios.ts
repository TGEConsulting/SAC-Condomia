/** Estructura de un cuestionario (se guarda como JSON en `cuestionarios.estructura`) y su validación. */
export type Pregunta = {
  id: string;
  texto: string;
  tipo: "texto" | "unica" | "multiple" | "escala" | "tabla";
  opciones?: string[];
  /** Máximo de opciones seleccionables (tipo múltiple). */
  max?: number;
  /** Permite «Otro: …» con texto libre. */
  otro?: boolean;
  /** Extremos de la escala 1–5 (tipo escala). */
  extremos?: [string, string];
  /** Filas y columnas (tipo tabla): cada celda se califica de 1 a 5. */
  filas?: string[];
  columnas?: string[];
  obligatoria?: boolean;
  ayuda?: string;
  /** Descripción breve de cada opción o fila (clave = texto de la opción/fila). */
  detalles?: Record<string, string>;
  /** No lleva número de pregunta (bloque de evaluación). */
  sinNumero?: boolean;
};
export type Seccion = { titulo: string; instruccion?: string; preguntas: Pregunta[] };
export type Estructura = { minutos?: number; introduccion: string; escala: string; aviso: string; cierre: string; secciones: Seccion[] };

export type Respuestas = Record<string, string | string[] | number | Record<string, number | Record<string, number>>>;

export const preguntasDe = (e: Estructura) => e.secciones.flatMap((s) => s.preguntas);

/** Número de pregunta que ve el residente, según el orden de las secciones. */
export function numerar(e: Estructura): Map<string, number> {
  const m = new Map<string, number>();
  let n = 0;
  for (const p of preguntasDe(e)) if (!p.sinNumero) m.set(p.id, ++n);
  return m;
}
export const tituloSeccion = (i: number, titulo: string) => `Sección ${i + 1}. ${titulo}`;

const entero15 = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
};

/** Convierte el formulario en respuestas válidas. Devuelve un mensaje si falta o sobra algo. */
export function leerRespuestas(e: Estructura, f: FormData): { respuestas: Respuestas } | { error: string } {
  const out: Respuestas = {};
  const nums = numerar(e);
  for (const p of preguntasDe(e)) {
    const etiqueta = `pregunta ${nums.get(p.id) ?? ""}`.trim();
    const otroTexto = String(f.get(`${p.id}__otro`) ?? "").trim().slice(0, 200);
    if (p.tipo === "texto") {
      const t = String(f.get(p.id) ?? "").trim().slice(0, 1000);
      if (!t && p.obligatoria) return { error: `Falta responder la ${etiqueta}.` };
      if (t) out[p.id] = t;
    } else if (p.tipo === "unica") {
      const v = String(f.get(p.id) ?? "");
      if (!v) {
        if (p.obligatoria) return { error: `Falta responder la ${etiqueta}.` };
        continue;
      }
      if (v === "__otro") {
        if (!p.otro || !otroTexto) return { error: `Escribe la opción «Otro» de la ${etiqueta}.` };
        out[p.id] = `Otro: ${otroTexto}`;
      } else if (p.opciones?.includes(v)) out[p.id] = v;
      else return { error: `Respuesta no válida en la ${etiqueta}.` };
    } else if (p.tipo === "multiple") {
      const vs = [...new Set(f.getAll(p.id).map(String))].filter((v) => p.opciones?.includes(v) || v === "__otro");
      const lista = vs.map((v) => (v === "__otro" ? (otroTexto ? `Otro: ${otroTexto}` : "") : v)).filter(Boolean);
      if (vs.includes("__otro") && !otroTexto) return { error: `Escribe la opción «Otro» de la ${etiqueta}.` };
      if (p.max && lista.length > p.max) return { error: `En la ${etiqueta} puedes elegir máximo ${p.max}.` };
      if (!lista.length && p.obligatoria) return { error: `Falta responder la ${etiqueta}.` };
      if (lista.length) out[p.id] = lista;
    } else if (p.tipo === "escala") {
      const n = entero15(f.get(p.id));
      if (n === null) {
        if (p.obligatoria) return { error: `Falta responder la ${etiqueta}.` };
        continue;
      }
      out[p.id] = n;
    } else if (p.tipo === "tabla") {
      const celdas: Record<string, Record<string, number>> = {};
      (p.filas ?? []).forEach((fila, i) =>
        (p.columnas ?? []).forEach((col, j) => {
          const n = entero15(f.get(`${p.id}__${i}_${j}`));
          if (n !== null) (celdas[fila] ??= {})[col] = n;
        }),
      );
      if (Object.keys(celdas).length) out[p.id] = celdas;
    }
  }
  return { respuestas: out };
}
