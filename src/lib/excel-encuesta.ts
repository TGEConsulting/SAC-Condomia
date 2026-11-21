import ExcelJS from "exceljs";
import { numerar, preguntasDe, tituloSeccion, type Estructura, type Pregunta, type Respuestas } from "@/lib/cuestionarios";
import { inyectarGraficas, PALETA, type Grafica } from "@/lib/excel-graficas";

export type FilaRespuesta = { unidad: string | null; creado_en: string; respuestas: Respuestas; origen: string };

const AZUL = "FF132C4B";
const GRIS = "FFE1E3E8";
const VERDE = "FFC8E6C9";
const CANAL: Record<string, string> = { app: "App", web: "Enlace / QR", impresa: "Formato impreso" };
const HOJA_DATOS = "Datos de gráficas";

const prom = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null);
const comoLista = (v: unknown) => (Array.isArray(v) ? (v as string[]) : typeof v === "string" ? [v] : []);
const celdas = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, number | Record<string, number>>) : {});
const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** Nombre breve de una opción: «Proyecto — descripción» queda como «Proyecto». */
const etiqueta = (o: string) => (o.includes(" — ") ? o.split(" — ")[0] : corto(o, 48));
const letra = (n: number) => String.fromCharCode(64 + n);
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
  condominio: string;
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

  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";
  wb.created = new Date();
  const orden: string[] = [];
  const hoja = (nombre: string, opts?: Partial<ExcelJS.AddWorksheetOptions>) => {
    orden.push(nombre);
    return wb.addWorksheet(nombre, opts);
  };
  // Orden de las hojas en el libro (se llenan después en el orden que convenga).
  const wsPanel = hoja("Panel", { views: [{ showGridLines: false }], properties: { tabColor: { argb: "FF1D6FA5" } } });
  const wsProy = hoja("Proyectos", { views: [{ showGridLines: false }], properties: { tabColor: { argb: "FF8CC56F" } } });
  const wsGraf = hoja("Gráficas por pregunta", { views: [{ showGridLines: false }] });
  const r = hoja("Resumen", { views: [{ state: "frozen", ySplit: 7 }] });
  const k = hayRanking ? hoja("Ranking de proyectos", { views: [{ state: "frozen", ySplit: 4, xSplit: 2 }] }) : null;
  const wsPart = hoja("Participación por casa", { views: [{ state: "frozen", ySplit: 4 }] });
  const h = hoja("Respuestas", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
  const m = hoja("Comentarios", { views: [{ state: "frozen", ySplit: 1 }] });
  const wsDatos = hoja(HOJA_DATOS);
  const graficas: Grafica[] = [];

  // ---------- Hoja de datos para las gráficas ----------
  let filaDatos = 1;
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

  // ---------- Panel ----------
  const P = wsPanel;
  for (let i = 1; i <= 16; i++) P.getColumn(i).width = 11.5;
  P.mergeCells("A2:P2");
  P.getCell("A2").value = `${o.condominio.toUpperCase()} · ${o.titulo}`;
  P.getCell("A2").font = { bold: true, size: 20, color: { argb: "FFFFFFFF" } };
  P.getCell("A2").fill = relleno(AZUL);
  P.getCell("A2").alignment = { vertical: "middle", indent: 1 };
  P.getRow(2).height = 44;
  P.mergeCells("A3:P3");
  P.getCell("A3").value = `Panel de resultados · generado el ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", year: "numeric" })}${o.complementos?.length ? ` · incluye las respuestas de: ${o.complementos.join("; ")}` : ""}`;
  P.getCell("A3").font = { italic: true, color: { argb: "FF3B4660" } };
  P.getCell("A3").alignment = { indent: 1 };

  const principal = [...porCanal].sort((a, b) => b[1] - a[1])[0];
  const tarjetas: { rotulo: string; valor: string | number; nota: string; color: string; formato?: string }[] = [
    { rotulo: "RESPUESTAS", valor: filas.length, nota: `de ${casas.size} casas distintas`, color: "FF1D6FA5" },
    { rotulo: "PARTICIPACIÓN", valor: total ? casas.size / total : 0, nota: total ? `${casas.size} de ${total} casas` : "sin lista de casas", color: "FF2E8B57", formato: "0%" },
    { rotulo: "CALIFICACIÓN PROMEDIO", valor: promedioGlobal ?? 0, nota: "en las preguntas de 1 a 5", color: "FFFF8A1F", formato: "0.00" },
    { rotulo: "CANAL PRINCIPAL", valor: principal && principal[1] ? principal[0] : "—", nota: principal && filas.length ? `${Math.round((principal[1] / filas.length) * 100)}% de las respuestas` : "", color: "FF7B61C9" },
  ];
  tarjetas.forEach((t, i) => {
    const c0 = 1 + i * 4;
    const rango = (f: number) => `${letra(c0)}${f}:${letra(c0 + 3)}${f}`;
    [5, 6, 7].forEach((f) => P.mergeCells(rango(f)));
    const a = P.getCell(`${letra(c0)}5`);
    a.value = t.rotulo;
    a.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    const b = P.getCell(`${letra(c0)}6`);
    b.value = t.valor;
    b.font = { bold: true, size: 30, color: { argb: "FFFFFFFF" } };
    if (t.formato) b.numFmt = t.formato;
    const c = P.getCell(`${letra(c0)}7`);
    c.value = t.nota;
    c.font = { size: 10, color: { argb: "FFFFFFFF" } };
    for (const f of [5, 6, 7]) {
      const cel = P.getCell(`${letra(c0)}${f}`);
      cel.fill = relleno(t.color);
      cel.alignment = { horizontal: "center", vertical: "middle" };
    }
  });
  P.getRow(6).height = 46;

  const dCanal = tabla("Respuestas por canal", ["Canal", "Respuestas"], porCanal);
  graficas.push({ hoja: "Panel", tipo: "dona", titulo: "Respuestas por canal", cat: dCanal.ref(1), series: [{ nombre: "Respuestas", ref: dCanal.ref(2), color: PALETA[0] }], ancla: [0, 8, 8, 25], colores: ["1D6FA5", "8CC56F", "FF8A1F"] });
  if (total) {
    const dPart = tabla("Participación de casas", ["Estado", "Casas"], [["Respondieron", total - sinResponder], ["Sin responder", sinResponder]]);
    graficas.push({ hoja: "Panel", tipo: "dona", titulo: "Participación de casas", cat: dPart.ref(1), series: [{ nombre: "Casas", ref: dPart.ref(2), color: PALETA[1] }], ancla: [8, 8, 16, 25], colores: ["2E8B57", "D9DEE7"] });
  }
  let filaPanel = 26;
  if (ordenados.length) {
    const d = tabla("Calificación promedio por indicador (1 a 5)", ["Indicador", "Promedio", "Respuestas"], ordenados.map((i) => [i.etiqueta, i.promedio, i.n]));
    const alto = Math.max(16, Math.ceil(ordenados.length * 1.25) + 4);
    graficas.push({ hoja: "Panel", tipo: "barras", titulo: "Calificación promedio por indicador (1 = peor, 5 = mejor)", cat: d.ref(1), series: [{ nombre: "Promedio", ref: d.ref(2), color: PALETA[0] }], ancla: [0, filaPanel, 16, filaPanel + alto], maximo: 5 });
    filaPanel += alto + 2;
  }

  // ---------- Resumen por pregunta ----------
  r.addRow([o.condominio.toUpperCase()]).font = { bold: true, size: 14 };
  r.addRow([o.titulo]).font = { bold: true };
  r.addRow([`Generado el ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" })}`]);
  r.addRow(["Respuestas recibidas", filas.length]).font = { bold: true };
  r.addRow(["Casas participantes", casas.size]).font = { bold: true };
  r.addRow([`Por canal: ${porCanal.map(([n, v]) => `${n} ${v}`).join(" · ")}`]);
  encabezado(r.addRow(["PREGUNTA / OPCIÓN", "RESPUESTAS", "% DE QUIENES RESPONDIERON", "PROMEDIO"]));
  r.getColumn(1).width = 78;
  [2, 3, 4].forEach((i) => (r.getColumn(i).width = 18));
  r.getColumn(1).alignment = { wrapText: true, vertical: "top" };

  // Gráfica de cada pregunta de opciones o escala (hoja «Gráficas por pregunta»)
  let nGraf = 0;
  const anclaGrafica = (): [number, number, number, number] => {
    const col = (nGraf % 2) * 9;
    const fila = 1 + Math.floor(nGraf / 2) * 19;
    nGraf++;
    return [col, fila, col + 9, fila + 18];
  };
  for (let i = 1; i <= 18; i++) wsGraf.getColumn(i).width = 11.5;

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
    k.addRow([`RANKING DE PROYECTOS · ${o.titulo}`]).font = { bold: true, size: 13 };
    k.addRow([`${filas.length} respuestas · votos = número de residentes que eligieron el proyecto · calificaciones de 1 a 5`]);
    k.addRow([]);
    encabezado(k.addRow(["#", "PROYECTO", `TOP 3 (P${nums.get("p5")})`, `MÁS VALOR A LA CASA (P${nums.get("p6")})`, `MEJORA EL DÍA A DÍA (P${nums.get("p7")})`, `MÁS URGENTE (P${nums.get("p8")})`, "TOTAL DE VOTOS", ...criterios.map((x) => x.toUpperCase()), "PROMEDIO GENERAL"]));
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
    k.getColumn(1).width = 5;
    k.getColumn(2).width = 62;
    for (let i = 3; i <= 7 + criterios.length + 1; i++) k.getColumn(i).width = 17;
    k.getColumn(2).alignment = { wrapText: true, vertical: "top" };
    const fin = 4 + lineas.length;
    k.addConditionalFormatting({ ref: `G5:G${fin}`, rules: [barraDatos("FF1D6FA5", [{ type: "min" }, { type: "max" }])] });
    k.addConditionalFormatting({ ref: `H5:${letra(8 + criterios.length)}${fin}`, rules: [{ type: "colorScale", priority: 2, cfvo: [{ type: "num", value: 1 }, { type: "num", value: 3 }, { type: "num", value: 5 }], color: [{ argb: "FFF8696B" }, { argb: "FFFFEB84" }, { argb: "FF63BE7B" }] }] });

    const d = tabla("Votos por proyecto", ["Proyecto", "Top 3", "Más valor a la casa", "Mejora el día a día", "Más urgente"], lineas.map((l) => [etiqueta(l.pr), ...l.v]));
    graficas.push({
      hoja: "Panel",
      tipo: "apiladas",
      titulo: "Votos por proyecto (suma de las 4 preguntas de prioridad)",
      cat: d.ref(1),
      series: [2, 3, 4, 5].map((c, i) => ({ nombre: d.nombre(c), ref: d.ref(c), color: PALETA[i] })),
      ancla: [0, filaPanel, 16, filaPanel + 26],
    });
    filaPanel += 28;
    const d2 = tabla("Calificación promedio de cada proyecto", ["Proyecto", "Promedio general (1 a 5)"], lineas.map((l) => [etiqueta(l.pr), l.general]));
    graficas.push({ hoja: "Panel", tipo: "barras", titulo: "Calificación promedio de cada proyecto (1 a 5)", cat: d2.ref(1), series: [{ nombre: "Promedio", ref: d2.ref(2), color: PALETA[1] }], ancla: [0, filaPanel, 16, filaPanel + 22], maximo: 5 });
    filaPanel += 24;
  }
  P.getCell(`A${filaPanel}`).value = "Hojas del libro: Proyectos (indicadores y gráficas de cada proyecto) · Gráficas por pregunta · Resumen · Ranking de proyectos · Participación por casa · Respuestas · Comentarios · Datos de gráficas (fuente de todas las gráficas; si editas un dato, la gráfica se actualiza).";
  P.getCell(`A${filaPanel}`).font = { italic: true, size: 10, color: { argb: "FF3B4660" } };

  // ---------- Hoja «Proyectos»: indicadores y gráficas por proyecto ----------
  for (let i = 1; i <= 16; i++) wsProy.getColumn(i).width = 12;
  wsProy.getColumn(1).width = 46;
  wsProy.mergeCells("A1:P1");
  wsProy.getCell("A1").value = `INDICADORES POR PROYECTO · ${o.titulo}`;
  wsProy.getCell("A1").font = { bold: true, size: 18, color: { argb: "FFFFFFFF" } };
  wsProy.getCell("A1").fill = relleno(AZUL);
  wsProy.getCell("A1").alignment = { vertical: "middle", indent: 1 };
  wsProy.getRow(1).height = 36;
  let filaP = 3;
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
      ["TOP 3 (votos)", linea ? linea.v[0] : "—", "FF1D6FA5"],
      ["MÁS VALOR A LA CASA", linea ? linea.v[1] : "—", "FF2E8B57"],
      ["MEJORA EL DÍA A DÍA", linea ? linea.v[2] : "—", "FFFF8A1F"],
      ["MÁS URGENTE", linea ? linea.v[3] : "—", "FFE4572E"],
      ["EVALUACIÓN DEL PROYECTO", linea?.general ?? "—", "FF7B61C9"],
      ["PROMEDIO EN SU SECCIÓN", medProyecto ?? "—", "FF132C4B"],
    ];
    const filaCards = ini + 3;
    // Seis tarjetas de ancho similar: A, y luego pares de columnas B-C, D-E, F-G, H-I, J-K
    const tramos: [number, number][] = [[1, 1], [2, 4], [5, 7], [8, 10], [11, 13], [14, 16]];
    cards.forEach(([rotulo, valor, color], i) => {
      const [a, b] = tramos[i];
      for (const f of [filaCards, filaCards + 1]) {
        if (a !== b) wsProy.mergeCells(`${letra(a)}${f}:${letra(b)}${f}`);
        const cel = wsProy.getCell(`${letra(a)}${f}`);
        cel.fill = relleno(color);
        cel.alignment = { horizontal: "center", vertical: "middle" };
        if (a !== b) for (let c = a; c <= b; c++) wsProy.getCell(`${letra(c)}${f}`).fill = relleno(color);
      }
      const t = wsProy.getCell(`${letra(a)}${filaCards}`);
      t.value = rotulo;
      t.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" } };
      const v = wsProy.getCell(`${letra(a)}${filaCards + 1}`);
      v.value = valor;
      v.font = { bold: true, size: 22, color: { argb: "FFFFFFFF" } };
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
      ["INDICADOR (1 a 5)", "PROMEDIO", "RESPUESTAS"].forEach((t, i) => (encRow.getCell(i + 1).value = t));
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
    wsProy.getCell("A3").value = "Esta encuesta no tiene secciones de proyecto («Proyecto: …»).";
  }

  // ---------- Participación por casa ----------
  wsPart.addRow([`PARTICIPACIÓN POR CASA · ${o.titulo}`]).font = { bold: true, size: 13 };
  wsPart.addRow([`${casas.size} casas respondieron${total ? ` de ${total}` : ""}. Máximo permitido por casa: 2 respuestas.`]);
  wsPart.addRow([]);
  encabezado(wsPart.addRow(["CASA", "RESPUESTAS", "CANALES", "ÚLTIMA RESPUESTA", "ESTADO"]));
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
    fila.getCell(5).fill = relleno(suyas.length ? "FFC8E6C9" : "FFFADBD8");
  }
  [10, 14, 34, 24, 18].forEach((w, i) => (wsPart.getColumn(i + 1).width = w));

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
  encabezado(h.addRow(cols.map((x) => x.titulo)));
  h.getRow(1).height = 90;
  filas.forEach((f) => h.addRow(cols.map((x) => x.valor(f))));
  cols.forEach((_, i) => (h.getColumn(i + 1).width = i < 3 ? 18 : 24));

  // ---------- Comentarios y respuestas «Otro» ----------
  encabezado(m.addRow(["CASA", "PREGUNTA", "COMENTARIO"]));
  m.getColumn(1).width = 10;
  m.getColumn(2).width = 60;
  m.getColumn(3).width = 90;
  m.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  m.getColumn(3).alignment = { wrapText: true, vertical: "top" };
  for (const p of preguntas)
    for (const f of filas) {
      const v = f.respuestas[p.id];
      if (p.tipo === "texto" && typeof v === "string" && p.id !== "p1") m.addRow([f.unidad, `${num(p)}${p.texto}`, v]);
      else if (p.tipo === "unica" || p.tipo === "multiple") for (const op of comoLista(v)) if (op.startsWith("Otro:")) m.addRow([f.unidad, `${num(p)}${p.texto}`, op.slice(5).trim()]);
    }

  const base = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  return inyectarGraficas(base, orden, graficas);
}
