/** Interfón de caseta (fase 1): textos y tipos que comparten la caseta, el residente y la administración. */

export type EstadoLlamada = "llamando" | "autorizada" | "no_autorizada" | "sin_respuesta" | "cancelada";
export type Lado = "caseta" | "casa";
export type AvisoCasa = "con_avisos" | "sin_avisos" | "sin_cuenta";

export type Llamada = {
  id: string;
  unidad: string;
  visitante: string;
  motivo: string;
  estado: EstadoLlamada;
  intentos: number;
  expira_en: string;
  respondida_en: string | null;
  usada_en: string | null;
  creado_en: string;
};
/** Columnas de `Llamada`, para pedirlas por nombre. */
export const COLUMNAS_LLAMADA = "id, unidad, visitante, motivo, estado, intentos, expira_en, respondida_en, usada_en, creado_en";

export type Mensaje = { id: string; de: Lado; texto: string; leido_en: string | null; creado_en: string };

export const NOMBRE_LADO: Record<Lado, string> = { caseta: "Caseta", casa: "Casa" };
/** Se ve siempre en el chat, de los dos lados: nadie escribe sin saber quién más lee. Va con la política interfon_mensajes_sel. */
export const AVISO_LECTURA = "La administración del condominio también puede leer estos mensajes.";

export const MOTIVOS: Record<string, string> = { visita: "Visita", entrega: "Entrega", servicio: "Servicio" };

export const ESTADO_LLAMADA: Record<EstadoLlamada, { texto: string; tono: string }> = {
  llamando: { texto: "Llamando", tono: "azul" },
  autorizada: { texto: "Autorizada", tono: "verde" },
  no_autorizada: { texto: "No autorizada", tono: "rojo" },
  sin_respuesta: { texto: "Sin respuesta", tono: "ambar" },
  cancelada: { texto: "Cancelada", tono: "gris" },
};

/** Lo que dura cada intento y el margen para una respuesta tardía. Deben coincidir con supabase/migrations/interfon_caseta.sql. */
export const ESPERA_SEG = 40;
export const MARGEN_TARDE_MS = 5 * 60_000;
export const MAX_INTENTOS = 3;
/** Cuánto sirve una autorización sin usarse, y si todavía se puede registrar con ella. */
export const VIGENCIA_MS = 2 * 3600_000;
export const autorizacionVigente = (l: { estado: string; usada_en: string | null; respondida_en: string | null }, ahora: number) =>
  l.estado === "autorizada" && !l.usada_en && !!l.respondida_en && Date.parse(l.respondida_en) > ahora - VIGENCIA_MS;

/** Qué hace la caseta si nadie contesta: lo elige cada condominio en Administración › Interfón. Ninguna regla autoriza por la casa. */
export type ReglaSinRespuesta = "no_entra" | "administracion" | "vigilante";
export const REGLA_INICIAL: ReglaSinRespuesta = "no_entra";
export const REGLAS_SIN_RESPUESTA: Record<ReglaSinRespuesta, { titulo: string; detalle: string; caseta: string; registro: string | null }> = {
  no_entra: {
    titulo: "No dejar pasar",
    detalle: "Sin respuesta de la casa no hay entrada. Es la regla mientras no elijas otra.",
    caseta: "Nadie contestó, así que no está autorizado. Regla de tu condominio: no dejar pasar.",
    registro: null,
  },
  administracion: {
    titulo: "Preguntar a la administración",
    detalle: "La caseta te consulta por el medio que ya usan y registra la entrada solo si aceptas.",
    caseta: "Nadie contestó, así que no está autorizado. Regla de tu condominio: pregunta a la administración antes de dejar pasar.",
    registro: "La administración aceptó: registrar",
  },
  vigilante: {
    titulo: "Que decida el vigilante",
    detalle: "El vigilante puede registrar la entrada con los datos y fotos de siempre.",
    caseta: "Nadie contestó, así que la casa no lo autorizó. Regla de tu condominio: tú decides si pasa.",
    registro: "Dejar pasar y registrar",
  },
};
export const esRegla = (r: unknown): r is ReglaSinRespuesta => typeof r === "string" && Object.hasOwn(REGLAS_SIN_RESPUESTA, r);

/** Mensajes de un toque. Ninguno autoriza una entrada: para eso están los botones de la llamada. */
export const RAPIDOS: Record<Lado, string[]> = {
  casa: ["Voy para allá", "Dame un momento", "Que lo deje en la caseta", "No espero a nadie"],
  caseta: ["¿Puedes venir a la caseta?", "Responde la llamada, por favor", "Tu entrega está en la caseta"],
};

/** Una llamada sigue «llamando» en la base hasta que alguien la cierra; si su tiempo ya pasó, para quien mira es sin respuesta. */
export function estadoVisible(l: { estado: EstadoLlamada; expira_en: string }, ahora: number): EstadoLlamada {
  return l.estado === "llamando" && Date.parse(l.expira_en) <= ahora ? "sin_respuesta" : l.estado;
}
