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
  const faltan: string[] = [];
  const nums = numerar(e);
  for (const p of preguntasDe(e)) {
    const etiqueta = `pregunta ${nums.get(p.id) ?? ""}`.trim();
    const otroTexto = String(f.get(`${p.id}__otro`) ?? "").trim().slice(0, 200);
    if (p.tipo === "texto") {
      const t = String(f.get(p.id) ?? "").trim().slice(0, 1000);
      if (!t && p.obligatoria) faltan.push(String(nums.get(p.id) ?? ""));
      if (t) out[p.id] = t;
    } else if (p.tipo === "unica") {
      const v = String(f.get(p.id) ?? "");
      if (!v) {
        if (p.obligatoria) faltan.push(String(nums.get(p.id) ?? ""));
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
      if (!lista.length && p.obligatoria) faltan.push(String(nums.get(p.id) ?? ""));
      if (lista.length) out[p.id] = lista;
    } else if (p.tipo === "escala") {
      const n = entero15(f.get(p.id));
      if (n === null) {
        if (p.obligatoria) faltan.push(String(nums.get(p.id) ?? ""));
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
  if (faltan.length) return { error: faltan.length === 1 ? `Falta responder la pregunta ${faltan[0]}. Tus demás respuestas se conservaron.` : `Faltan por responder las preguntas: ${faltan.join(", ")}. Tus demás respuestas se conservaron.` };
  return { respuestas: out };
}

export const ENCUESTA_EN_BLANCO: Estructura = {
  minutos: 5,
  introduccion: "Su opinión nos ayuda a mejorar el condominio. Sus respuestas se presentan de forma agregada.",
  escala: "1 = Muy insatisfecho / Nada importante · 5 = Muy satisfecho / Muy importante",
  aviso: "La información proporcionada se usará exclusivamente para mejorar el condominio. Los resultados se presentan de forma agregada, sin identificar respuestas individuales.",
  cierre: "¡Gracias por participar!",
  secciones: [
    {
      titulo: "Datos generales",
      preguntas: [{ id: "p1", texto: "Número de casa", tipo: "texto", obligatoria: true }],
    },
  ],
};

const TIPOS = ["texto", "unica", "multiple", "escala", "tabla"] as const;
const limpio = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const lista = (v: unknown, max: number, largo: number) =>
  (Array.isArray(v) ? v : []).map((x) => limpio(x, largo)).filter(Boolean).slice(0, max);

/** Conserva solo las descripciones de opciones/filas que existen, con texto limpio. */
function detallesDe(raw: unknown, claves: string[]): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const c of claves) {
    const t = limpio((raw as Record<string, unknown>)[c], 400);
    if (t) out[c] = t;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Revisa y limpia una estructura enviada desde el editor. Devuelve la estructura válida o un mensaje de error. */
export function validarEstructura(raw: unknown): { estructura: Estructura } | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "La encuesta está vacía." };
  const r = raw as Record<string, unknown>;
  const secciones = Array.isArray(r.secciones) ? r.secciones.slice(0, 30) : [];
  if (!secciones.length) return { error: "Agrega al menos una sección." };
  const usados = new Set<string>();
  let k = 0;
  const salida: Seccion[] = [];
  for (const [si, sr] of secciones.entries()) {
    const s = sr as Record<string, unknown>;
    const titulo = limpio(s.titulo, 120);
    if (!titulo) return { error: `La sección ${si + 1} necesita un título.` };
    const preguntas: Pregunta[] = [];
    for (const pr of (Array.isArray(s.preguntas) ? s.preguntas : []).slice(0, 60)) {
      const q = pr as Record<string, unknown>;
      const tipo = TIPOS.find((t) => t === q.tipo);
      const texto = limpio(q.texto, 400);
      if (!tipo) return { error: `Hay una pregunta con tipo no válido en «${titulo}».` };
      if (!texto) return { error: `Hay una pregunta sin texto en «${titulo}».` };
      let id = limpio(q.id, 20).replace(/[^\w]/g, "");
      if (!id || usados.has(id)) id = `q${++k}`;
      while (usados.has(id)) id = `q${++k}`;
      usados.add(id);
      const p: Pregunta = { id, texto, tipo };
      if (q.obligatoria === true) p.obligatoria = true;
      if (q.sinNumero === true) p.sinNumero = true;
      if (tipo === "unica" || tipo === "multiple") {
        p.opciones = lista(q.opciones, 60, 200);
        if (p.opciones.length < 2) return { error: `«${texto}» necesita al menos 2 opciones.` };
        if (q.otro === true) p.otro = true;
        if (tipo === "multiple" && Number(q.max) >= 1) p.max = Math.min(Number(q.max), p.opciones.length);
        p.detalles = detallesDe(q.detalles, p.opciones);
        if (!p.detalles) delete p.detalles;
      }
      if (tipo === "escala" || tipo === "tabla") {
        const e = lista(q.extremos, 2, 60);
        if (e.length === 2) p.extremos = [e[0], e[1]];
        else if (tipo === "escala") return { error: `«${texto}»: indica qué significa 1 y qué significa 5.` };
      }
      if (tipo === "tabla") {
        p.filas = lista(q.filas, 40, 200);
        p.columnas = lista(q.columnas, 8, 80);
        if (!p.filas.length) return { error: `«${texto}» necesita al menos una fila.` };
        if (!p.columnas.length) p.columnas = ["Calificación"];
        p.detalles = detallesDe(q.detalles, p.filas);
        if (!p.detalles) delete p.detalles;
      }
      preguntas.push(p);
    }
    if (!preguntas.length) return { error: `La sección «${titulo}» no tiene preguntas.` };
    salida.push({ titulo, instruccion: limpio(s.instruccion, 600) || undefined, preguntas });
  }
  // La casa (p1) es obligatoria: identifica a la respuesta y evita duplicados.
  const primera = salida[0].preguntas[0];
  if (!primera || primera.id !== "p1" || primera.tipo !== "texto") return { error: "La primera pregunta debe ser el número de casa." };
  const m = Number(r.minutos);
  return {
    estructura: {
      minutos: Number.isFinite(m) && m >= 1 ? Math.min(Math.round(m), 120) : undefined,
      introduccion: limpio(r.introduccion, 2000),
      escala: limpio(r.escala, 600),
      aviso: limpio(r.aviso, 1500),
      cierre: limpio(r.cierre, 600),
      secciones: salida,
    },
  };
}

/** Preguntas propias de un complemento (todas menos el número de casa). Sirven para detectar respuestas duplicadas. */
export const idsDeComplemento = (e: Estructura) => preguntasDe(e).map((p) => p.id).filter((id) => id !== "p1");
/** ¿La respuesta ya trae todas esas preguntas? */
export const tieneTodas = (r: Respuestas, ids: string[]) => ids.length > 0 && ids.every((id) => r[id] !== undefined);
