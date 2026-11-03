import { type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { contextoRol } from "@/lib/contexto";
import { numerar, preguntasDe, tituloSeccion, type Estructura, type Pregunta, type Respuestas } from "@/lib/cuestionarios";

const AZUL = "FF132C4B";
const GRIS = "FFE1E3E8";
const VERDE = "FFC8E6C9";

type Fila = { unidad: string | null; creado_en: string; respuestas: Respuestas; origen: string };
const CANAL: Record<string, string> = { app: "App", web: "Enlace / QR", impresa: "Formato impreso" };

const prom = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null);
const comoLista = (v: unknown) => (Array.isArray(v) ? (v as string[]) : typeof v === "string" ? [v] : []);
const celdas = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, number | Record<string, number>>) : {});

function encabezado(fila: ExcelJS.Row) {
  fila.font = { bold: true, color: { argb: "FFFFFFFF" } };
  fila.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  fila.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }));
}
function sombrear(fila: ExcelJS.Row, argb = GRIS) {
  fila.font = { bold: true };
  fila.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb } }));
}

/** Excel de resultados de una encuesta: resumen por pregunta, ranking de proyectos, respuestas y comentarios. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId, condominio } = await contextoRol(["administrador", "comite"]);
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, creado_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) return new Response("No encontrada", { status: 404 });
  const { data } = await supabase.from("cuestionario_respuestas").select("unidad, creado_en, respuestas, origen").eq("cuestionario_id", id).order("creado_en");
  const filas = (data ?? []) as Fila[];
  const e = c.estructura as Estructura;
  const preguntas = preguntasDe(e);
  const nums = numerar(e);
  const num = (p: Pregunta) => (nums.has(p.id) ? `${nums.get(p.id)}. ` : "");
  const casas = new Set(filas.map((f) => f.unidad).filter(Boolean));

  const wb = new ExcelJS.Workbook();
  wb.creator = "SAC Condomia";
  wb.created = new Date();

  // ---------- 1. Resumen por pregunta ----------
  const r = wb.addWorksheet("Resumen", { views: [{ state: "frozen", ySplit: 7 }] });
  r.addRow([condominio.nombre.toUpperCase()]).font = { bold: true, size: 14 };
  r.addRow([c.titulo]).font = { bold: true };
  r.addRow([`Generado el ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}`]);
  r.addRow(["Respuestas recibidas", filas.length]).font = { bold: true };
  r.addRow(["Casas participantes", casas.size]).font = { bold: true };
  r.addRow([`Por canal: ${Object.entries(CANAL).map(([k, v]) => `${v} ${filas.filter((f) => f.origen === k).length}`).join(" · ")}`]);
  encabezado(r.addRow(["PREGUNTA / OPCIÓN", "RESPUESTAS", "% DE QUIENES RESPONDIERON", "PROMEDIO"]));
  r.getColumn(1).width = 78;
  [2, 3, 4].forEach((i) => (r.getColumn(i).width = 18));
  r.getColumn(1).alignment = { wrapText: true, vertical: "top" };

  for (const [i, s] of e.secciones.entries()) {
    sombrear(r.addRow([tituloSeccion(i, s.titulo).toUpperCase()]), VERDE);
    for (const p of s.preguntas) {
      if (p.tipo === "texto") continue;
      const respondieron = filas.filter((f) => f.respuestas[p.id] !== undefined);
      const n = respondieron.length;
      sombrear(r.addRow([`${num(p)}${p.texto}`, n]));
      if (p.tipo === "unica" || p.tipo === "multiple") {
        const cuenta = new Map<string, number>((p.opciones ?? []).map((o) => [o, 0]));
        let otros = 0;
        for (const f of respondieron)
          for (const v of comoLista(f.respuestas[p.id])) {
            if (v.startsWith("Otro:")) otros++;
            else cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
          }
        for (const [o, k] of cuenta) {
          const fila = r.addRow([`   ${o}`, k, n ? k / n : 0]);
          fila.getCell(3).numFmt = "0.0%";
        }
        if (p.otro) {
          const fila = r.addRow(["   Otro (ver hoja Comentarios)", otros, n ? otros / n : 0]);
          fila.getCell(3).numFmt = "0.0%";
        }
      } else if (p.tipo === "escala") {
        const vals = respondieron.map((f) => Number(f.respuestas[p.id]));
        r.lastRow!.getCell(4).value = prom(vals);
        for (let k = 1; k <= 5; k++) {
          const q = vals.filter((v) => v === k).length;
          const fila = r.addRow([`   ${k}${p.extremos ? (k === 1 ? ` (${p.extremos[0]})` : k === 5 ? ` (${p.extremos[1]})` : "") : ""}`, q, n ? q / n : 0]);
          fila.getCell(3).numFmt = "0.0%";
        }
      } else if (p.tipo === "tabla" && p.id !== "p_eval") {
        // un renglón por concepto calificado, con su promedio
        for (const fila of p.filas ?? []) {
          const vals = filas
            .map((f) => (celdas(f.respuestas[p.id])[fila] as Record<string, number> | undefined)?.[p.columnas![0]])
            .filter((v): v is number => typeof v === "number");
          r.addRow([`   ${fila}`, vals.length, null, prom(vals)]);
        }
      }
    }
  }

  // ---------- 2. Ranking de proyectos (solo si la encuesta trae la evaluación y las preguntas de prioridad) ----------
  if (preguntas.some((p) => p.id === "p_eval") && ["p5", "p6", "p7", "p8"].every((id) => nums.has(id))) {
    const proyectos = preguntas.find((p) => p.id === "p_eval")?.filas ?? [];
    const criterios = preguntas.find((p) => p.id === "p_eval")?.columnas ?? [];
    const k = wb.addWorksheet("Ranking de proyectos", { views: [{ state: "frozen", ySplit: 4, xSplit: 2 }] });
    k.addRow([`RANKING DE PROYECTOS · ${c.titulo}`]).font = { bold: true, size: 13 };
    k.addRow([`${filas.length} respuestas · votos = número de residentes que eligieron el proyecto · calificaciones de 1 a 5`]);
    k.addRow([]);
    encabezado(k.addRow(["#", "PROYECTO", `TOP 3 (P${nums.get("p5")})`, `MÁS VALOR A LA CASA (P${nums.get("p6")})`, `MEJORA EL DÍA A DÍA (P${nums.get("p7")})`, `MÁS URGENTE (P${nums.get("p8")})`, "TOTAL DE VOTOS", ...criterios.map((x) => x.toUpperCase()), "PROMEDIO GENERAL"]));
    const votos = (pid: string, proyecto: string) => filas.filter((f) => comoLista(f.respuestas[pid]).includes(proyecto)).length;
    const lineas = proyectos.map((pr) => {
      const v = ["p5", "p6", "p7", "p8"].map((pid) => votos(pid, pr));
      const medias = criterios.map((col) => prom(filas.map((f) => (celdas(f.respuestas["p_eval"])[pr] as Record<string, number> | undefined)?.[col]).filter((x): x is number => typeof x === "number")));
      const validas = medias.filter((m): m is number => m !== null);
      return { pr, v, total: v.reduce((a, b) => a + b, 0), medias, general: prom(validas) };
    });
    lineas.sort((a, b) => b.total - a.total || b.v[0] - a.v[0]);
    lineas.forEach((l, i) => k.addRow([i + 1, l.pr, ...l.v, l.total, ...l.medias, l.general]));
    k.getColumn(1).width = 5;
    k.getColumn(2).width = 62;
    for (let i = 3; i <= 7 + criterios.length + 1; i++) k.getColumn(i).width = 17;
    k.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  }

  // ---------- 3. Respuestas (una fila por residente) ----------
  const cols: { titulo: string; valor: (f: Fila) => string | number | null }[] = [
    { titulo: "Fecha", valor: (f) => new Date(f.creado_en).toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) },
    { titulo: "Casa", valor: (f) => f.unidad },
    { titulo: "Canal", valor: (f) => CANAL[f.origen] ?? f.origen },
  ];
  for (const p of preguntas) {
    if (p.tipo === "tabla") {
      (p.filas ?? []).forEach((fila) =>
        (p.columnas ?? []).forEach((col) =>
          cols.push({
            titulo: p.id === "p_eval" ? `Evaluación · ${fila.split(" — ")[0]} · ${col}` : `${num(p)}${fila}`,
            valor: (f) => {
              const v = celdas(f.respuestas[p.id])[fila];
              return typeof v === "number" ? v : v && typeof v === "object" ? ((v as Record<string, number>)[col] ?? null) : null;
            },
          }),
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
  const h = wb.addWorksheet("Respuestas", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
  encabezado(h.addRow(cols.map((x) => x.titulo)));
  h.getRow(1).height = 90;
  filas.forEach((f) => h.addRow(cols.map((x) => x.valor(f))));
  cols.forEach((_, i) => (h.getColumn(i + 1).width = i < 3 ? 18 : 24));

  // ---------- 4. Comentarios y respuestas «Otro» ----------
  const m = wb.addWorksheet("Comentarios", { views: [{ state: "frozen", ySplit: 1 }] });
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
      else if (p.tipo === "unica" || p.tipo === "multiple")
        for (const o of comoLista(v)) if (o.startsWith("Otro:")) m.addRow([f.unidad, `${num(p)}${p.texto}`, o.slice(5).trim()]);
    }

  const buf = await wb.xlsx.writeBuffer();
  const nombre = `Encuesta ${condominio.nombre}.xlsx`.replace(/[^\w .-]/g, "");
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
