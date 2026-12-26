import type ExcelJS from "exceljs";
import { LibroMarca } from "@/lib/excel-marca";
import type { Marca } from "@/lib/logo";
import { FRECUENCIAS } from "@/lib/programa";

const NAVY = "FF132C4B";
const AMBAR = "FFFFF4D6";
const SERVICIOS = ["Energía eléctrica", "Agua", "Gas", "Teléfono e Internet", "Recolección de basura", "Jardinería", "Limpieza", "Mantenimiento alberca", "Mantenimiento general", "Vigilancia", "Fumigación", "Plomería", "Electricidad", "Pintura", "Herrería", "Elevadores", "Portón / control de acceso", "Contabilidad", "Legal", "Otro"];
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const IDX_DIA = [1, 2, 3, 4, 5, 6, 0]; // índice de DIAS en la base (0 = domingo)

const COLUMNAS: [string, number][] = [
  ["Nombre del contacto *", 28], ["Empresa", 22], ["Servicio *", 24], ["Teléfono", 14], ["Identificación", 18], ["Unidades", 14],
  ...DIAS.map((d) => [`${d} *`, 6] as [string, number]),
  ["Hora entrada *", 11], ["Hora salida *", 11], ["Razón social", 30], ["RFC", 16], ["Banco", 16], ["Titular de la cuenta", 26],
  ["CLABE (18 dígitos)", 22], ["Número de cuenta", 16], ["Constancia fiscal", 11], ["Opinión SAT", 11], ["Carátula bancaria", 11],
  ["Frecuencia de pago", 15], ["Primer mes de pago", 13], ["Día de pago", 9], ["Monto aproximado", 14], ["Notas", 40],
];
const GRUPOS: [string, number, number][] = [["PROVEEDOR", 1, 6], ["ACCESO AL CONDOMINIO", 7, 15], ["DATOS FISCALES Y BANCARIOS", 16, 24], ["PAGO PROGRAMADO (OPCIONAL)", 25, 28], ["", 29, 29]];
const FILAS = 200;

export type Prov = { id: string; nombre: string; empresa: string | null; servicio: string | null; telefono: string | null; identificacion: string | null; unidades: string[]; dias: number[]; hora_desde: string; hora_hasta: string; notas: string | null };
export type Fis = { proveedor_id: string; razon_social: string | null; rfc: string | null; banco: string | null; titular: string | null; clabe: string | null; cuenta: string | null; constancia_fiscal: string | null; opinion_cumplimiento: string | null; caratula_bancaria: string | null };
export type Prog = { proveedor_id: string; monto: number; dia: number; cada_meses: number; mes_inicio: string | null };

/** Arma la plantilla de Excel de proveedores con los del catálogo ya capturados. */
export async function plantillaProveedores(marca: Marca, provs: Prov[], fis: Fis[], prog: Prog[]) {
  const fiscales = new Map(fis.map((f) => [f.proveedor_id, f]));
  const programa = new Map(prog.map((p) => [p.proveedor_id, p]));
  const L = new LibroMarca(marca);
  const wb = L.wb;

  // Instrucciones
  const ins = L.hoja("Instrucciones", { color: "8CC56F" });
  ins.getColumn(1).width = 3;
  ins.getColumn(2).width = 34;
  ins.getColumn(3).width = 90;
  L.encabezado(ins, "Alta de proveedores de servicios", "Llena una fila por proveedor. Los campos con * son obligatorios para los nuevos.", 3);
  const ayuda: [string, string | null][] = [
    ["Cómo se usa", null],
    ["Llenar y subir", "Llena la hoja «Proveedores», guarda el archivo y súbelo en Condomia → Proveedores → Importar desde Excel."],
    ["Datos del proveedor", null],
    ["Nombre del contacto *", "Persona que atiende o que entra al condominio. Si es una empresa sin contacto fijo, escribe «Empresa». No lo cambies en los proveedores que ya están: con él (y la empresa) se reconocen."],
    ["Empresa", "Nombre comercial (Telmex, CFE…). Vacío si es persona física."],
    ["Servicio *", "Elige de la lista o escribe otro."],
    ["Teléfono / Identificación", "Teléfono a 10 dígitos; INE u otra identificación del contacto, para vigilancia."],
    ["Unidades", "Solo si atiende casas específicas: números separados por coma (12, 13, 45). Vacío = áreas comunes."],
    ["Acceso", null],
    ["Lun … Dom *", "«Sí» en los días que puede entrar. Si un proveedor nuevo no tiene ninguno, queda de lunes a sábado."],
    ["Hora de entrada / salida *", "Formato 24 h, por ejemplo 07:00 y 19:00. Vacías = 7:00 a 19:00."],
    ["Datos fiscales y bancarios", null],
    ["Razón social / RFC", "Como aparecen en la constancia de situación fiscal. RFC de 12 o 13 caracteres, sin guiones."],
    ["Banco / Titular / CLABE", "La CLABE son 18 dígitos y Condomia revisa el dígito de control: cópiala de la carátula del banco."],
    ["Documentos entregados", "Solo para tu control. Los archivos se suben en Condomia → Proveedores → Editar."],
    ["Pago programado (opcional)", null],
    ["Frecuencia / Primer mes / Día / Monto", "Llena los cuatro o ninguno. Si el proveedor aún no está en el Programa de gastos, se agrega."],
    ["Al importar", null],
    ["Proveedores que ya existen", "Solo se completan: una celda vacía no borra lo que ya tenían. Los nuevos se dan de alta autorizados."],
  ];
  ayuda.forEach(([a, b], i) => {
    const r = ins.getRow(7 + i);
    r.getCell(2).value = a;
    if (b === null) {
      [2, 3].forEach((c) => (r.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }));
      r.getCell(2).font = { bold: true, color: { argb: "FFFFFFFF" } };
    } else {
      r.getCell(2).font = { bold: true };
      r.getCell(3).value = b;
      r.getCell(3).alignment = { wrapText: true, vertical: "top" };
    }
  });

  // Listas (oculta)
  const li = L.hoja("Listas", { oculta: true });
  li.getCell("A1").value = "Servicios";
  li.getCell("B1").value = "Frecuencia";
  li.getCell("C1").value = "Sí/No";
  SERVICIOS.forEach((s, i) => (li.getCell(i + 2, 1).value = s));
  Object.values(FRECUENCIAS).forEach((s, i) => (li.getCell(i + 2, 2).value = s));
  li.getCell("C2").value = "Sí";
  li.getCell("C3").value = "No";

  // Proveedores
  const ws = L.hoja("Proveedores", { color: "1D6FA5" });
  // Los encabezados se quedan en los renglones 1 y 2: con ellos se reconoce la plantilla al importarla.
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: 2, zoomScale: 90, showGridLines: false }];
  ws.pageSetup.printTitlesRow = "1:2";
  for (const [t, a, b] of GRUPOS) {
    if (t) ws.mergeCells(1, a, 1, b);
    const c = ws.getCell(1, a);
    c.value = t || null;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { horizontal: "center" };
    for (let k = a; k <= b; k++) ws.getCell(1, k).fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  }
  const enc = ws.getRow(2);
  enc.height = 32;
  COLUMNAS.forEach(([h, w], i) => {
    const c = enc.getCell(i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: NAVY } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3EEF6" } };
    c.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    ws.getColumn(i + 1).width = w;
  });

  const si = (b: boolean) => (b ? "Sí" : "No");
  provs.forEach((p, i) => {
    const f = fiscales.get(p.id);
    const g = programa.get(p.id);
    const fila = ws.getRow(3 + i);
    fila.values = [
      p.nombre, p.empresa, p.servicio, p.telefono, p.identificacion, p.unidades.join(", ") || null,
      ...IDX_DIA.map((d) => si(p.dias.includes(d))),
      p.hora_desde.slice(0, 5), p.hora_hasta.slice(0, 5),
      f?.razon_social, f?.rfc, f?.banco, f?.titular, f?.clabe, f?.cuenta,
      si(!!f?.constancia_fiscal), si(!!f?.opinion_cumplimiento), si(!!f?.caratula_bancaria),
      g ? FRECUENCIAS[g.cada_meses] : null, g?.mes_inicio?.slice(0, 7) ?? null, g?.dia ?? null, g ? Number(g.monto) : null,
      p.notas,
    ].map((v) => v ?? null);
    for (let k = 1; k <= COLUMNAS.length; k++) fila.getCell(k).fill = { type: "pattern", pattern: "solid", fgColor: { argb: AMBAR } };
  });

  const ultima = 2 + FILAS;
  const borde = { style: "thin" as const, color: { argb: "FFC9CED8" } };
  for (let r = 3; r <= ultima; r++) {
    const fila = ws.getRow(r);
    for (let k = 1; k <= COLUMNAS.length; k++) fila.getCell(k).border = { top: borde, bottom: borde, left: borde, right: borde };
    [4, 5, 14, 15, 17, 20, 21, 26].forEach((k) => (fila.getCell(k).numFmt = "@"));
    fila.getCell(28).numFmt = '"$"#,##0.00';
  }
  // Validación por celda (ExcelJS agrupa las iguales al guardar).
  const validar = (cols: number[], v: ExcelJS.DataValidation) => {
    for (let r = 3; r <= ultima; r++) for (const k of cols) ws.getCell(r, k).dataValidation = v;
  };
  const lista = (cols: number[], formula: string, prompt: string, estricta = true) =>
    validar(cols, { type: "list", allowBlank: true, formulae: [formula], showInputMessage: true, prompt, showErrorMessage: true, errorStyle: estricta ? "stop" : "warning", error: prompt });
  lista([3], `Listas!$A$2:$A$${SERVICIOS.length + 1}`, "Elige de la lista o escribe otro servicio.", false);
  lista([7, 8, 9, 10, 11, 12, 13], "Listas!$C$2:$C$3", "Sí o No.");
  lista([22, 23, 24], "Listas!$C$2:$C$3", "Sí o No.");
  lista([25], `Listas!$B$2:$B$${Object.keys(FRECUENCIAS).length + 1}`, "Elige la frecuencia de pago.");
  validar([20], { type: "textLength", operator: "equal", allowBlank: true, formulae: [18], showErrorMessage: true, error: "La CLABE debe tener 18 dígitos.", showInputMessage: true, prompt: "18 dígitos, de la carátula bancaria" });
  validar([17], { type: "textLength", operator: "between", allowBlank: true, formulae: [12, 13], showErrorMessage: true, error: "El RFC tiene 12 o 13 caracteres, sin guiones." });
  validar([27], { type: "whole", operator: "between", allowBlank: true, formulae: [1, 31], showErrorMessage: true, error: "Día del mes entre 1 y 31." });
  validar([28], { type: "decimal", operator: "greaterThan", allowBlank: true, formulae: [0], showErrorMessage: true, error: "Monto en pesos, mayor a cero." });
  ws.autoFilter = `A2:AC${ultima}`;
  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 2, visibility: "visible" }];

  return L.terminar();
}
