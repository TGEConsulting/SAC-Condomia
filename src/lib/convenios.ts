import type { SupabaseClient } from "@supabase/supabase-js";

export type PagoConvenio = { numero: number; vence: string; monto: number; pagado: boolean; atrasado: boolean };
export type Situacion = "solicitado" | "contrapropuesta" | "por_primer_pago" | "al_corriente" | "atrasado" | "en_revision" | "vencido" | "rechazado" | "cancelado" | "incumplido" | "cumplido";

/** Un convenio como lo entrega la base (private.convenio_json). `firma` y `texto` solo vienen en el detalle. */
export type Convenio = {
  id: string;
  condominio: string;
  unidad: string;
  estado: "solicitado" | "contrapropuesta" | "autorizado" | "rechazado" | "cancelado" | "incumplido" | "cumplido";
  situacion: Situacion;
  origen: "residente" | "administracion";
  adeudo: number;
  adeudo_cuotas: number;
  adeudo_recargos: number;
  adeudo_fondo: number;
  cuotas_vencidas: number;
  num_pagos: number;
  dia_pago: number | null;
  dias_espera: number;
  prop_num_pagos: number | null;
  prop_dia: number | null;
  prop_motivo: string | null;
  propietario: string | null;
  correo: string | null;
  firma?: string | null;
  firmado_en: string | null;
  texto?: string;
  texto_hash: string;
  papel_ruta: string | null;
  acuerdo_asamblea: string | null;
  revision_legal: string | null;
  autoriza: string | null;
  autorizado_como: string | null;
  resuelto_en: string | null;
  motivo: string | null;
  liberado_en: string | null;
  incumplido_en: string | null;
  cumplido_en: string | null;
  creado_en: string;
  avance: number;
  falta: number;
  /** Ya se registró el primer pago. */
  liberado: boolean;
  atraso: number;
  atraso_plan: number;
  atraso_nuevas: number;
  avisado: number;
  limite: string | null;
  /** La casa está bloqueada hoy, por la razón que sea. */
  bloqueada: boolean;
  /** Lo que todavía deben las cuotas del convenio. */
  saldo: number;
  pagos: PagoConvenio[];
  pagos_hechos: number;
  anteriores: number;
  incumplidos: number;
  casa_del_presidente: boolean;
  hay_secretario: boolean;
  resuelvo_como: "Presidente" | "Secretario" | null;
};

export type OpcionesConvenio = {
  adeudo: number;
  cuotas: number;
  recargos: number;
  fondo: number;
  num_cuotas: number;
  vencidas: number;
  max: number;
  espera: number;
  revision: number;
  mensual: number;
  hoy: string;
  /** Último día en que vale la marca manual de convenio, si el condominio puso uno. */
  marca_hasta: string | null;
  impedimento: string | null;
  restringe: boolean;
};

export type MiConvenio = { propietario: false } | { propietario: true; convenio: Convenio | null; opciones: OpcionesConvenio };

/** Convenios que siguen su curso: mientras haya uno, la casa no puede pedir otro. */
export const ABIERTOS = ["solicitado", "contrapropuesta", "autorizado"];

const SITUACION: Record<Situacion, { texto: string; tono: "verde" | "rojo" | "ambar" | "azul" | "gris" }> = {
  solicitado: { texto: "Por autorizar", tono: "ambar" },
  contrapropuesta: { texto: "Espera a la casa", tono: "azul" },
  por_primer_pago: { texto: "Falta el primer pago", tono: "ambar" },
  al_corriente: { texto: "Al corriente", tono: "verde" },
  atrasado: { texto: "Atrasado", tono: "ambar" },
  en_revision: { texto: "Pago en revisión", tono: "azul" },
  vencido: { texto: "Bloqueada otra vez", tono: "rojo" },
  incumplido: { texto: "Bloqueada otra vez", tono: "rojo" },
  rechazado: { texto: "Rechazado", tono: "rojo" },
  cancelado: { texto: "Cancelado", tono: "gris" },
  cumplido: { texto: "Cumplido", tono: "verde" },
};

/** Etiqueta del convenio. Uno sin cumplir solo dice «bloqueada» si la casa lo está. */
export const etiquetaDe = (c: Convenio) => ((c.situacion === "incumplido" || c.situacion === "vencido") && !c.bloqueada ? { texto: "No cumplió", tono: "gris" as const } : SITUACION[c.situacion]);

/** «10 ene 2027», a partir de AAAA-MM-DD. */
export const fechaPago = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
/** «10 de enero», a partir de AAAA-MM-DD. */
export const fechaDia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "long" });
export const sumarDias = (iso: string, dias: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

/**
 * Plan de pagos que se muestra antes de firmar. Repite private.convenio_plan de la base, que es la que vale:
 * el primer pago es el próximo día elegido después de hoy y el último absorbe los centavos.
 */
export function planDePagos(total: number, pagos: number, dia: number, hoy: string): { vence: string; monto: number }[] {
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / pagos);
  const [a, m, d] = hoy.split("-").map(Number);
  const inicio = m - 1 + (dia > d ? 0 : 1);
  return Array.from({ length: pagos }, (_, i) => ({
    vence: new Date(Date.UTC(a, inicio + i, dia)).toISOString().slice(0, 10),
    monto: (i === pagos - 1 ? centavos - base * (pagos - 1) : base) / 100,
  }));
}

/** Lee un calendario escrito a mano, un pago por renglón: «31/01/2027 1,000.00» o «2027-01-31 1000». */
export function leerCalendario(texto: string): { vence: string; monto: number }[] | null {
  const pagos = [];
  for (const linea of texto.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))\s+\$?\s*([\d,]+(?:\.\d{1,2})?)$/.exec(linea);
    if (!m) return null;
    const vence = m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${m[5].padStart(2, "0")}-${m[4].padStart(2, "0")}`;
    const fecha = new Date(`${vence}T12:00:00Z`);
    const monto = Number(m[7].replace(/,/g, ""));
    if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== vence || !(monto > 0)) return null;
    pagos.push({ vence, monto });
  }
  return pagos.length ? pagos : null;
}

/** El motivo que escribió la base (raise exception) se le puede mostrar a la persona; cualquier otro error, no. */
export const motivoDe = (error: { code?: string; message: string }, general: string) => (error.code === "P0001" ? error.message : general);

export async function cargarMiConvenio(supabase: SupabaseClient, condominioId: string, unidad: string): Promise<MiConvenio | null> {
  const { data } = await supabase.rpc("mi_convenio", { p_condominio: condominioId, p_unidad: unidad });
  return (data as MiConvenio | null) ?? null;
}

export async function cargarConvenio(supabase: SupabaseClient, id: string): Promise<Convenio | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.rpc("convenio_detalle", { p_id: id });
  return (data as Convenio | null) ?? null;
}
