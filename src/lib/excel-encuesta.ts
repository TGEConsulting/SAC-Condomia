import ExcelJS from "exceljs";
import { numerar, preguntasDe, tituloSeccion, type Estructura, type Pregunta, type Respuestas } from "@/lib/cuestionarios";
import { PALETA } from "@/lib/excel-graficas";
import { LibroMarca, letra, Tablero } from "@/lib/excel-marca";
import type { Marca } from "@/lib/logo";

export type FilaRespuesta = { unidad: string | null; creado_en: string; respuestas: Respuestas; origen: string };

const AZUL = "FF132C4B";
const GRIS = "FFE1E6EE";
const VERDE = "FFE4F2DC";
const CANAL: Record<string, string> = { app: "App", web: "Enlace / QR", impresa: "Formato impreso" };
const HOJA_DATOS = "Datos de gráficas";

const prom = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null);
const comoLista = (v: unknown) => (Array.isArray(v) ? (v as string[]) : typeof v === "string" ? [v] : []);
const celdas = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, number | Record<string, number>>) : {});
const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** Nombre breve de una opción: «Proyecto — descripción» queda como «Proyecto». */
const etiqueta = (o: string) => (o.includes(" — ") ? o.split(" — ")[0] : corto(o, 48));
const relleno = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });

/** Barra de datos dentro de la celda (ExcelJS la escribe con color aunque su tipo no lo declare). */
const barraDatos = (argb: string, cfvo: object[]) => ({ type: "dataBar", priority: 1, cfvo, color: { argb }, gradient: true }) as unknown as ExcelJS.ConditionalFormattingRule;

function encabezado(fila: ExcelJS.Row) {
  fila.font = { bold: true, color: { argb: "FFFFFFFF" } };
  fila.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  fila.eachCell((c) => (c.fill = relleno(AZUL)));
}
function sombrear(fila: ExcelJS.Row, argb = GRIS) {
  fila.font = { bold: true };
  fila.eachCell((c) => (c.fill = relleno(argb)));
}

/** Calificaciones de 1 a 5 de una celda de tabla (un número por columna). */
function valorTabla(f: FilaRespuesta, pid: string, fila: string, col: string): number | null {
  const v = celdas(f.respuestas[pid])[fila];
  return v && typeof v === "object" ? ((v as Record<string, number>)[col] ?? null) : null;
}

/**
 * Une las respuestas de una encuesta complementaria a la principal: si la casa ya respondió la principal y todavía no tiene
 * esas preguntas, se agregan a su fila; si no, queda como una fila nueva (casa que solo respondió el complemento).
 */
export function fusionarRespuestas(base: FilaRespuesta[], complementos: FilaRespuesta[]): FilaRespuesta[] {
  const filas = base.map((f) => ({ ...f, respuestas: { ...f.respuestas } }));
  for (const x of complementos) {
    const nuevas = Object.keys(x.respuestas).filter((k) => k !== "p1");
    const deLaCasa = filas.filter((f) => f.unidad === x.unidad);
    const destino = deLaCasa.find((f) => nuevas.some((k) => f.respuestas[k] === undefined));
    if (destino) {
      for (const k of nuevas) if (destino.respuestas[k] === undefined) destino.respuestas[k] = x.respuestas[k];
    } else if (!deLaCasa.length) {
      // La casa solo respondió el complemento.
      filas.push({ ...x, respuestas: { ...x.respuestas } });
    }
    // Si la casa ya respondió esas preguntas en la principal, la respuesta del complemento se ignora para no duplicar.
  }
  return filas.sort((a, b) => a.creado_en.localeCompare(b.creado_en));
}

export async function construirLibroEncuesta(o: {
  titulo: string;
  marca: Marca;
  estructura: Estructura;
  filas: FilaRespuesta[];
  /** Números de casa activos del condominio (para medir la participación). */
  unidades: string[];
  /** Títulos de las encuestas complementarias cuyas respuestas ya vienen fusionadas en `filas`. */
  complementos?: string[];
}): Promise<Buffer> {
  const { filas, estructura: e } = o;
  const preguntas = preguntasDe(e);
  const nums = numerar(e);
  const num = (p: Pregunta) => (nums.has(p.id) ? `${nums.get(p.id)}. ` : "");
  const casas = new Set(filas.map((f) => f.unidad).filter(Boolean) as string[]);
  const evalQ = preguntas.find((p) => p.id === "p_eval");
  const hayRanking = !!evalQ && ["p5", "p6", "p7", "p8"].every((id) => nums.has(id));

  const L = new LibroMarca(o.marca);
  const graficas = L.graficas;
  const hoja = (nombre: string, fija?: { ySplit: number; xSplit?: number }, color?: string) => {
    const ws = L.hoja(nombre, { color });
    if (fija) ws.views = [{ state: "frozen", showGridLines: false, ...fija }];
    return ws;
  };

  // ---------- Indicadores generales ----------
  type Indicador = { etiqueta: string; promedio: number; n: number; seccion: number };
  const indicadores: Indicador[] = [];
  e.secciones.forEach((s, si) => {
    for (const p of s.preguntas) {
      if (p.id === "p_eval") continue;
      if (p.tipo === "escala") {
        const v = filas.filter((f) => f.respuestas[p.id] !== undefined).map((f) => Number(f.respuestas[p.id]));
        const pr = prom(v);
        if (pr !== null) indicadores.push({ etiqueta: `${num(p)}${corto(p.texto.replace(/^¿/, "").replace(/\?$/, ""), 62)}`, promedio: pr, n: v.length, seccion: si });
      } else if (p.tipo === "tabla") {
        for (const fila of p.filas ?? []) {
          const v = filas.map((f) => valorTabla(f, p.id, fila, p.columnas![0])).filter((x): x is number => typeof x === "number");
          const pr = prom(v);
          if (pr !== null) indicadores.push({ etiqueta: `${corto(p.texto.replace(/^¿/, "").replace(/\?$/, ""), 30)}: ${corto(fila, 36)}`, promedio: pr, n: v.length, seccion: si });
        }
      }
    }
  });
  const ordenados = [...indicadores].sort((a, b) => b.promedio - a.promedio);
  const promedioGlobal = prom(indicadores.map((i) => i.promedio));
  const porCanal = Object.entries(CANAL).map(([clave, nombre]) => [nombre, filas.filter((f) => f.origen === clave).length] as [string, number]);
  const total = o.unidades.length;
  const sinResponder = Math.max(total - [...casas].filter((c) => o.unidades.includes(c)).length, 0);

  const principal = [...porCanal].sort((a, b) => b[1] - a[1])[0];
  const T = new Tablero(L, "Panel", {
    titulo: o.titulo,
    nota: `Resultados al ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric" })}${o.complementos?.length ? ` · incluye las respuestas de: ${o.complementos.join("; ")}` : ""}`,
    tarjetas: [
      { rotulo: "Respuestas", valor: filas.length, nota: `de ${casas.size} casas distintas`, color: "1D6FA5" },
      { rotulo: "Participación", valor: total ? casas.size / total : 0, nota: total ? `${casas.size} de ${total} casas` : "sin lista de casas", color: "8CC56F", formato: "0%" },
      { rotulo: "Calificación promedio", valor: promedioGlobal ?? "—", nota: "en las preguntas de 1 a 5", color: "F08A3C", formato: "0.00" },
      { rotulo: "Canal principal", valor: principal && principal[1] ? principal[0] : "—", nota: principal && filas.length ? `${Math.round((principal[1] / filas.length) * 100)} % de las respuestas` : undefined, color: "7B61C9" },
    ],
  });
  // Orden de las hojas en el libro (se llenan después en el orden que convenga).
  const wsProy = hoja("Proyectos", undefined, "8CC56F");
  const wsGraf = hoja("Gráficas por pregunta", undefined, "1D6FA5");
  const r = hoja("Resumen", { ySplit: 7 });
  const k = hayRanking ? hoja("Ranking de proyectos", { ySplit: 7, xSplit: 2 }) : null;
  const wsPart = hoja("Participación por casa", { ySplit: 7 });
  const h = hoja("Respuestas", { ySplit: 7, xSplit: 3 });
  const m = hoja("Comentarios", { ySplit: 7 });
  const wsDatos = hoja(HOJA_DATOS);

  // ---------- Hoja de datos para las gráficas ----------
  let filaDatos = 7;
  function tabla(titulo: string, cab: string[], datos: (string | number | null)[][]) {
    wsDatos.getCell(filaDatos, 1).value = titulo;
    wsDatos.getCell(filaDatos, 1).font = { bold: true, color: { argb: AZUL } };
    filaDatos++;
    encabezado(wsDatos.addRow(cab));
    filaDatos++;
    const ini = filaDatos;
    datos.forEach((d) => wsDatos.addRow(d));
    filaDatos += datos.length;
    const fin = Math.max(ini, filaDatos - 1);
    filaDatos += 1;
    wsDatos.addRow([]);
    const ref = (col: number) => `'${HOJA_DATOS}'!$${letra(col)}$${ini}:$${letra(col)}$${fin}`;
    return { ref, nombre: (col: number) => cab[col - 1] };
  }
  wsDatos.getColumn(1).width = 52;
  for (let i = 2; i <= 8; i++) wsDatos.getColumn(i).width = 16;
  L.encabezado(wsDatos, "Datos de las gráficas", "Si cambias una cifra aquí, la gráfica se actualiza.", 8);

  // ---------- Panel ----------
  const dCanal = tabla("Respuestas por canal", ["Canal", "Respuestas"], porCanal);
  const dPart = total ? tabla("Participación de casas", ["Estado", "Casas"], [["Respondieron", total - sinResponder], ["Sin responder", sinResponder]]) : null;
  T.renglon(16, [
    { desde: 0, hasta: dPart ? 2 : 4, tipo: "dona", titulo: "Respuestas por canal", cat: dCanal.ref(1), series: [{ nombre: "Respuestas", ref: dCanal.ref(2), color: PALETA[0] }], colores: ["1D6FA5", "8CC56F", "F08A3C"] },
    ...(dPart ? [{ desde: 2, hasta: 4, tipo: "dona" as const, titulo: "Participación de casas", cat: dPart.ref(1), series: [{ nombre: "Casas", ref: dPart.ref(2), color: PALETA[1] }], colores: ["1D6FA5", "C5CDD9"] }] : []),
  ]);
  if (ordenados.length) {
    const d = tabla("Calificación promedio por indicador (1 a 5)", ["Indicador", "Promedio", "Respuestas"], ordenados.map((i) => [i.etiqueta, i.promedio, i.n]));
    if (ordenados.length <= 16) {
      T.renglon(Math.max(16, Math.ceil(ordenados.length * 1.25) + 4), [{ desde: 0, hasta: 4, tipo: "barras", titulo: "Calificación promedio por indicador (1 = peor, 5 = mejor)", cat: d.ref(1), series: [{ nombre: "Promedio", ref: d.ref(2), color: PALETA[0] }], maximo: 5 }]);
    } else {
      // Con muchos indicadores una sola gráfica no se lee: van los 8 mejores y los 8 peores; la lista completa queda en los datos.
      const parte = (titulo: string, filas: typeof ordenados) => tabla(titulo, ["Indicador", "Promedio"], filas.map((i) => [corto(i.etiqueta, 52), i.promedio]));
      const alto = parte("Lo mejor calificado", ordenados.slice(0, 8));
      const bajo = parte("Lo que más hay que mejorar", ordenados.slice(-8).reverse());
      T.renglon(20, [
        { desde: 0, hasta: 2, tipo: "barras", titulo: "Lo mejor calificado (1 a 5)", cat: alto.ref(1), series: [{ nombre: "Promedio", ref: alto.ref(2), color: "1D6FA5" }], maximo: 5 },
        { desde: 2, hasta: 4, tipo: "barras", titulo: "Lo que más hay que mejorar (1 a 5)", cat: bajo.ref(1), series: [{ nombre: "Promedio", ref: bajo.ref(2), color: "F08A3C" }], maximo: 5 },
      ]);
    }
  }

  // ---------- Resumen por pregunta ----------
  r.getColumn(1).width = 78;
  [2, 3, 4].forEach((i) => (r.getColumn(i).width = 18));
  L.encabezado(r, "Resumen por pregunta", `${filas.length} respuestas de ${casas.size} casas · ${porCanal.map(([n, v]) => `${n} ${v}`).join(" · ")}`, 4);
  encabezado(r.addRow(["Pregunta u opción", "Respuestas", "% de quienes respondieron", "Promedio"]));
  r.getColumn(1).alignment = { wrapText: true, vertical: "top" };

  // Gráfica de cada pregunta de opciones o escala (hoja «Gráficas por pregunta»)
  let nGraf = 0;
  const anclaGrafica = (): [number, number, number, number] => {
    const col = (nGraf % 2) * 9;
    const fila = 6 + Math.floor(nGraf / 2) * 19;
    nGraf++;
    return [col, fila, col + 9, fila + 18];
  };
  for (let i = 1; i <= 18; i++) wsGraf.getColumn(i).width = 11.5;
  L.encabezado(wsGraf, "Gráficas por pregunta", o.titulo, 18);

  for (const [i, s] of e.secciones.entries()) {
    sombrear(r.addRow([tituloSeccion(i, s.titulo).toUpperCase()]), VERDE);
    for (const p of s.preguntas) {
      if (p.tipo === "texto") continue;
      const respondieron = filas.filter((f) => f.respuestas[p.id] !== undefined);
      const n = respondieron.length;
      sombrear(r.addRow([`${num(p)}${p.texto}`, n]));
      if (p.tipo === "unica" || p.tipo === "multiple") {
        const cuenta = new Map<string, number>((p.opciones ?? []).map((op) => [op, 0]));
        let otros = 0;
        for (const f of respondieron)
          for (const v of comoLista(f.respuestas[p.id])) {
            if (v.startsWith("Otro:")) otros++;
            else cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
          }
        for (const [op, c] of cuenta) {
          const fila = r.addRow([`   ${op}`, c, n ? c / n : 0]);
          fila.getCell(3).numFmt = "0.0%";
        }
        if (p.otro) {
          const fila = r.addRow(["   Otro (ver hoja Comentarios)", otros, n ? otros / n : 0]);
          fila.getCell(3).numFmt = "0.0%";
        }
        const datos: [string, number][] = [...cuenta].map(([op, c]) => [etiqueta(op), c]);
        if (p.otro) datos.push(["Otro", otros]);
        const d = tabla(`${num(p)}${corto(p.texto, 90)}`, ["Opción", "Respuestas"], datos);
        graficas.push({ hoja: "Gráficas por pregunta", tipo: "barras", titulo: `${num(p)}${corto(p.texto, 95)}`, cat: d.ref(1), series: [{ nombre: "Respuestas", ref: d.ref(2), color: PALETA[nGraf % PALETA.length] }], ancla: anclaGrafica() });
      } else if (p.tipo === "escala") {
        const vals = respondieron.map((f) => Number(f.respuestas[p.id]));
        r.lastRow!.getCell(4).value = prom(vals);
        const datos: [string, number][] = [];
        for (let q = 1; q <= 5; q++) {
          const c = vals.filter((v) => v === q).length;
          const rotulo = `${q}${p.extremos ? (q === 1 ? ` (${p.extremos[0]})` : q === 5 ? ` (${p.extremos[1]})` : "") : ""}`;
          const fila = r.addRow([`   ${rotulo}`, c, n ? c / n : 0]);
          fila.getCell(3).numFmt = "0.0%";
          datos.push([String(q), c]);
        }
        const d = tabla(`${num(p)}${corto(p.texto, 90)}`, ["Calificación", "Respuestas"], datos);
        graficas.push({ hoja: "Gráficas por pregunta", tipo: "columnas", titulo: `${num(p)}${corto(p.texto, 95)}`, cat: d.ref(1), series: [{ nombre: "Respuestas", ref: d.ref(2), color: PALETA[nGraf % PALETA.length] }], ancla: anclaGrafica() });
      } else if (p.tipo === "tabla" && p.id !== "p_eval") {
        for (const fila of p.filas ?? []) {
          const vals = filas.map((f) => valorTabla(f, p.id, fila, p.columnas![0])).filter((x): x is number => typeof x === "number");
          r.addRow([`   ${fila}`, vals.length, null, prom(vals)]);
        }
      }
    }
  }
  const ultimaR = r.rowCount;
  r.addConditionalFormatting({ ref: `C8:C${ultimaR}`, rules: [barraDatos("FF8CC56F", [{ type: "num", value: 0 }, { type: "num", value: 1 }])] });
  r.addConditionalFormatting({ ref: `D8:D${ultimaR}`, rules: [{ type: "colorScale", priority: 2, cfvo: [{ type: "num", value: 1 }, { type: "num", value: 3 }, { type: "num", value: 5 }], color: [{ argb: "FFF8696B" }, { argb: "FFFFEB84" }, { argb: "FF63BE7B" }] }] });

  // ---------- Ranking de proyectos y gráficas del panel ----------
  type Linea = { pr: string; v: number[]; total: number; medias: (number | null)[]; general: number | null };
  const lineasPorProyecto = new Map<string, Linea & { posicion: number }>();
  if (k && evalQ) {
    const proyectos = evalQ.filas ?? [];
    const criterios = evalQ.columnas ?? [];
    k.getColumn(1).width = 5;
    k.getColumn(2).width = 62;
    for (let i = 3; i <= 7 + criterios.length + 1; i++) k.getColumn(i).width = 17;
    L.encabezado(k, "Ranking de proyectos", `${filas.length} respuestas · votos = residentes que eligieron el proyecto · calificaciones de 1 a 5`, 8 + criterios.length);
    encabezado(k.addRow(["#", "Proyecto", `Top 3 (P${nums.get("p5")})`, `Más valor a la casa (P${nums.get("p6")})`, `Mejora el día a día (P${nums.get("p7")})`, `Más urgente (P${nums.get("p8")})`, "Total de votos", ...criterios, "Promedio general"]));
    const votos = (pid: string, proyecto: string) => filas.filter((f) => comoLista(f.respuestas[pid]).includes(proyecto)).length;
    const lineas: Linea[] = proyectos.map((pr) => {
      const v = ["p5", "p6", "p7", "p8"].map((pid) => votos(pid, pr));
      const medias = criterios.map((col) => prom(filas.map((f) => valorTabla(f, "p_eval", pr, col)).filter((x): x is number => typeof x === "number")));
      return { pr, v, total: v.reduce((a, b) => a + b, 0), medias, general: prom(medias.filter((x): x is number => x !== null)) };
    });
    lineas.sort((a, b) => b.total - a.total || b.v[0] - a.v[0]);
    lineas.forEach((l, i) => {
      k.addRow([i + 1, l.pr, ...l.v, l.total, ...l.medias, l.general]);
      lineasPorProyecto.set(l.pr, { ...l, posicion: i + 1 });
    });
    k.getColumn(2).alignment = { wrapText: true, vertical: "top" };
    const fin = 7 + lineas.length;
    k.addConditionalFormatting({ ref: `G8:G${fin}`, rules: [barraDatos("FF1D6FA5", [{ type: "min" }, { type: "max" }])] });
    k.addConditionalFormatting({ ref: `H8:${letra(8 + criterios.length)}${fin}`, rules: [{ type: "colorScale", priority: 2, cfvo: [{ type: "num", value: 1 }, { type: "num", value: 3 }, { type: "num", value: 5 }], color: [{ argb: "FFF8696B" }, { argb: "FFFFEB84" }, { argb: "FF63BE7B" }] }] });

    const d = tabla("Votos por proyecto", ["Proyecto", "Top 3", "Más valor a la casa", "Mejora el día a día", "Más urgente"], lineas.map((l) => [etiqueta(l.pr), ...l.v]));
    T.renglon(26, [{ desde: 0, hasta: 4, tipo: "apiladas", titulo: "Votos por proyecto (suma de las 4 preguntas de prioridad)", cat: d.ref(1), series: [2, 3, 4, 5].map((c, i) => ({ nombre: d.nombre(c), ref: d.ref(c), color: PALETA[i] })) }]);
    const d2 = tabla("Calificación promedio de cada proyecto", ["Proyecto", "Promedio general (1 a 5)"], lineas.map((l) => [etiqueta(l.pr), l.general]));
    T.renglon(22, [{ desde: 0, hasta: 4, tipo: "barras", titulo: "Calificación promedio de cada proyecto (1 a 5)", cat: d2.ref(1), series: [{ nombre: "Promedio", ref: d2.ref(2), color: PALETA[1] }], maximo: 5 }]);
  }
  T.cerrar("El detalle está en las hojas siguientes. «Datos de gráficas» es la fuente de todas las gráficas: si editas un dato ahí, la gráfica se actualiza.");

  // ---------- Hoja «Proyectos»: indicadores y gráficas por proyecto ----------
  for (let i = 1; i <= 16; i++) wsProy.getColumn(i).width = 12;
  wsProy.getColumn(1).width = 46;
  L.encabezado(wsProy, "Indicadores por proyecto", o.titulo, 16);
  let filaP = 7;
  const seccionesProyecto = e.secciones.map((s, si) => ({ s, si })).filter(({ s }) => s.titulo.startsWith("Proyecto: "));
  for (const { s, si } of seccionesProyecto) {
    const nombre = s.titulo.replace("Proyecto: ", "");
    const clave = [...lineasPorProyecto.keys()].find((pr) => pr.startsWith(`${nombre} — `) || pr === nombre);
    const linea = clave ? lineasPorProyecto.get(clave) : undefined;
    const ini = filaP;
    wsProy.mergeCells(`A${ini}:P${ini}`);
    wsProy.getCell(`A${ini}`).value = `${nombre.toUpperCase()}${linea ? `   ·   lugar ${linea.posicion} de ${lineasPorProyecto.size} en votos` : ""}   ·   ${tituloSeccion(si, s.titulo)}`;
    wsProy.getCell(`A${ini}`).font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
    wsProy.getCell(`A${ini}`).fill = relleno("FF1D6FA5");
    wsProy.getCell(`A${ini}`).alignment = { vertical: "middle", indent: 1 };
    wsProy.getRow(ini).height = 28;
    if (s.instruccion) {
      wsProy.mergeCells(`A${ini + 1}:P${ini + 1}`);
      wsProy.getCell(`A${ini + 1}`).value = s.instruccion;
      wsProy.getCell(`A${ini + 1}`).font = { italic: true, size: 10, color: { argb: "FF3B4660" } };
      wsProy.getCell(`A${ini + 1}`).alignment = { wrapText: true, vertical: "top" };
      wsProy.getRow(ini + 1).height = 30;
    }
    // Tarjetas del proyecto
    const medSeccion: { etiqueta: string; promedio: number; n: number }[] = [];
    for (const p of s.preguntas) {
      if (p.tipo === "escala") {
        const v = filas.filter((f) => f.respuestas[p.id] !== undefined).map((f) => Number(f.respuestas[p.id]));
        const pr = prom(v);
        if (pr !== null) medSeccion.push({ etiqueta: `${num(p)}${corto(p.texto.replace(/^¿/, "").replace(/\?$/, ""), 60)}`, promedio: pr, n: v.length });
      } else if (p.tipo === "tabla" && p.id !== "p_eval") {
        for (const fila of p.filas ?? []) {
          const v = filas.map((f) => valorTabla(f, p.id, fila, p.columnas![0])).filter((x): x is number => typeof x === "number");
          const pr = prom(v);
          if (pr !== null) medSeccion.push({ etiqueta: `${corto(fila, 58)}`, promedio: pr, n: v.length });
        }
      }
    }
    const medProyecto = prom(medSeccion.map((x) => x.promedio));
    const cards: [string, string | number | null, string][] = [
      ["Top 3 (votos)", linea ? linea.v[0] : "—", "FF1D6FA5"],
      ["Más valor a la casa", linea ? linea.v[1] : "—", "FF2E8B57"],
      ["Mejora el día a día", linea ? linea.v[2] : "—", "FFFF8A1F"],
      ["Más urgente", linea ? linea.v[3] : "—", "FFE4572E"],
      ["Evaluación del proyecto", linea?.general ?? "—", "FF7B61C9"],
      ["Promedio en su sección", medProyecto ?? "—", "FF132C4B"],
    ];
    const filaCards = ini + 3;
    // Seis tarjetas de ancho similar: A, y luego pares de columnas B-C, D-E, F-G, H-I, J-K
    const tramos: [number, number][] = [[1, 1], [2, 4], [5, 7], [8, 10], [11, 13], [14, 16]];
    cards.forEach(([rotulo, valor, color], i) => {
      const [a, b] = tramos[i];
      for (const f of [filaCards, filaCards + 1]) {
        if (a !== b) wsProy.mergeCells(`${letra(a)}${f}:${letra(b)}${f}`);
        const cel = wsProy.getCell(`${letra(a)}${f}`);
        cel.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
        for (let c = a; c <= b; c++) {
          const x = wsProy.getCell(`${letra(c)}${f}`);
          x.fill = relleno("FFEEF1F6");
          x.border = { left: { style: "thick", color: { argb: color } } };
        }
      }
      const t = wsProy.getCell(`${letra(a)}${filaCards}`);
      t.value = rotulo;
      t.font = { bold: true, size: 9, color: { argb: "FF3B4660" } };
      const v = wsProy.getCell(`${letra(a)}${filaCards + 1}`);
      v.value = valor;
      v.font = { bold: true, size: 20, color: { argb: AZUL } };
      if (typeof valor === "number" && i >= 4) v.numFmt = "0.00";
    });
    wsProy.getRow(filaCards + 1).height = 36;

    // Tabla de indicadores del proyecto (evaluación de 5 criterios + preguntas de la sección)
    const indic: { etiqueta: string; promedio: number; n: number }[] = [];
    if (linea && evalQ) (evalQ.columnas ?? []).forEach((col, ci) => linea.medias[ci] !== null && indic.push({ etiqueta: `Evaluación: ${col}`, promedio: linea.medias[ci] as number, n: filas.filter((f) => valorTabla(f, "p_eval", clave!, col) !== null).length }));
    indic.push(...medSeccion);
    const filaTabla = filaCards + 3;
    let usada = filaTabla;
    if (indic.length) {
      const encRow = wsProy.getRow(filaTabla);
      ["Indicador (1 a 5)", "Promedio", "Respuestas"].forEach((t, i) => (encRow.getCell(i + 1).value = t));
      encabezado(encRow);
      indic.forEach((x, i) => {
        const row = wsProy.getRow(filaTabla + 1 + i);
        row.getCell(1).value = x.etiqueta;
        row.getCell(2).value = x.promedio;
        row.getCell(3).value = x.n;
        row.getCell(1).alignment = { wrapText: true, vertical: "top" };
      });
      usada = filaTabla + indic.length;
      wsProy.addConditionalFormatting({ ref: `B${filaTabla + 1}:B${usada}`, rules: [{ type: "colorScale", priority: 1, cfvo: [{ type: "num", value: 1 }, { type: "num", value: 3 }, { type: "num", value: 5 }], color: [{ argb: "FFF8696B" }, { argb: "FFFFEB84" }, { argb: "FF63BE7B" }] }] });
      graficas.push({
        hoja: "Proyectos",
        tipo: "barras",
        titulo: `${nombre}: indicadores (1 a 5)`,
        cat: `Proyectos!$A$${filaTabla + 1}:$A$${usada}`,
        series: [{ nombre: "Promedio", ref: `Proyectos!$B$${filaTabla + 1}:$B$${usada}`, color: PALETA[0] }],
        ancla: [3, filaTabla - 1, 10, filaTabla - 1 + Math.max(14, indic.length + 4)],
        maximo: 5,
      });
    }
    // Distribución de la primera pregunta de opciones de la sección
    const pOpc = s.preguntas.find((p) => (p.tipo === "unica" || p.tipo === "multiple") && (p.opciones?.length ?? 0) <= 12);
    if (pOpc) {
      const cuenta = new Map<string, number>((pOpc.opciones ?? []).map((op) => [op, 0]));
      for (const f of filas) for (const v of comoLista(f.respuestas[pOpc.id])) if (cuenta.has(v)) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
      const d = tabla(`${nombre}: ${num(pOpc)}${corto(pOpc.texto, 80)}`, ["Opción", "Respuestas"], [...cuenta].map(([op, c]) => [etiqueta(op), c]));
      graficas.push({ hoja: "Proyectos", tipo: "barras", titulo: `${num(pOpc)}${corto(pOpc.texto, 80)}`, cat: d.ref(1), series: [{ nombre: "Respuestas", ref: d.ref(2), color: PALETA[2] }], ancla: [10, filaTabla - 1, 16, filaTabla - 1 + Math.max(14, indic.length + 4)] });
    }
    filaP = Math.max(usada, filaTabla - 1 + Math.max(14, indic.length + 4)) + 3;
  }
  if (!seccionesProyecto.length) {
    wsProy.getCell("A7").value = "Esta encuesta no tiene secciones de proyecto («Proyecto: …»).";
  }

  // ---------- Participación por casa ----------
  [10, 14, 34, 24, 18].forEach((w, i) => (wsPart.getColumn(i + 1).width = w));
  L.encabezado(wsPart, "Participación por casa", `${casas.size} casas respondieron${total ? ` de ${total}` : ""}. Máximo permitido por casa: 2 respuestas.`, 5);
  encabezado(wsPart.addRow(["Casa", "Respuestas", "Canales", "Última respuesta", "Estado"]));
  const todas = [...new Set([...o.unidades, ...casas])].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  for (const casa of todas) {
    const suyas = filas.filter((f) => f.unidad === casa);
    const ultima = suyas.map((f) => f.creado_en).sort().pop();
    const fila = wsPart.addRow([
      casa,
      suyas.length,
      [...new Set(suyas.map((f) => CANAL[f.origen] ?? f.origen))].join(", "),
      ultima ? new Date(ultima).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "",
      suyas.length ? "Respondió" : "Sin responder",
    ]);
    fila.getCell(5).fill = relleno(suyas.length ? VERDE : "FFFDE9C8");
  }

  // ---------- Respuestas (una fila por respuesta) ----------
  const cols: { titulo: string; valor: (f: FilaRespuesta) => string | number | null }[] = [
    { titulo: "Fecha", valor: (f) => new Date(f.creado_en).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) },
    { titulo: "Casa", valor: (f) => f.unidad },
    { titulo: "Canal", valor: (f) => CANAL[f.origen] ?? f.origen },
  ];
  for (const p of preguntas) {
    if (p.tipo === "tabla") {
      (p.filas ?? []).forEach((fila) =>
        (p.columnas ?? []).forEach((col) =>
          cols.push({ titulo: p.id === "p_eval" ? `Evaluación · ${fila.split(" — ")[0]} · ${col}` : `${num(p)}${fila}`, valor: (f) => valorTabla(f, p.id, fila, col) }),
        ),
      );
    } else {
      cols.push({
        titulo: `${num(p)}${p.texto}`,
        valor: (f) => {
          const v = f.respuestas[p.id];
          return Array.isArray(v) ? v.join("; ") : typeof v === "string" || typeof v === "number" ? v : null;
        },
      });
    }
  }
  cols.forEach((_, i) => (h.getColumn(i + 1).width = i < 3 ? 18 : 24));
  L.encabezado(h, "Respuestas", "Un renglón por respuesta", Math.min(cols.length, 12));
  encabezado(h.addRow(cols.map((x) => x.titulo)));
  h.getRow(7).height = 90;
  filas.forEach((f) => h.addRow(cols.map((x) => x.valor(f))));

  // ---------- Comentarios y respuestas «Otro» ----------
  m.getColumn(1).width = 10;
  m.getColumn(2).width = 60;
  m.getColumn(3).width = 90;
  L.encabezado(m, "Comentarios", "Respuestas de texto y opciones «Otro»", 3);
  encabezado(m.addRow(["Casa", "Pregunta", "Comentario"]));
  m.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  m.getColumn(3).alignment = { wrapText: true, vertical: "top" };
  for (const p of preguntas)
    for (const f of filas) {
      const v = f.respuestas[p.id];
      if (p.tipo === "texto" && typeof v === "string" && p.id !== "p1") m.addRow([f.unidad, `${num(p)}${p.texto}`, v]);
      else if (p.tipo === "unica" || p.tipo === "multiple") for (const op of comoLista(v)) if (op.startsWith("Otro:")) m.addRow([f.unidad, `${num(p)}${p.texto}`, op.slice(5).trim()]);
    }

  for (const ws of [r, k, wsPart, h, m]) if (ws) L.lineas(ws, 8);
  return L.terminar();
}
