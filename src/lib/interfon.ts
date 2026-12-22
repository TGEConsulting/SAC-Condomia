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
  /** Cuándo la casa contestó para hablar; mientras tanto la llamada sigue «llamando» (lib/voz.ts). */
  contestada_en: string | null;
  respondida_en: string | null;
  usada_en: string | null;
  creado_en: string;
};
/** Columnas de `Llamada`, para pedirlas por nombre. */
export const COLUMNAS_LLAMADA = "id, unidad, visitante, motivo, estado, intentos, expira_en, contestada_en, respondida_en, usada_en, creado_en";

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

/** Qué hace la caseta si nadie contesta: lo elige cada casa, por tipo de llegada, en Residente › Caseta › Si nadie contesta.
 *  Ninguna regla autoriza por la casa. Va con supabase/migrations/interfon_reglas_casa.sql. */
export type Motivo = "visita" | "entrega" | "servicio";
export type ReglaCasa = "no_entra" | "caseta" | "vigilante";
export const TIPOS_REGLA: { motivo: Motivo; titulo: string }[] = [
  { motivo: "visita", titulo: "Visitas" },
  { motivo: "entrega", titulo: "Paquetes y entregas" },
  { motivo: "servicio", titulo: "Proveedores y servicios" },
];
const NOMBRE_REGLA: Record<ReglaCasa, string> = {
  no_entra: "No dejar pasar",
  caseta: "Recibirlo en caseta (lo recibe el residente)",
  vigilante: "Que decida el vigilante",
};
export const esReglaCasa = (r: unknown): r is ReglaCasa => typeof r === "string" && Object.hasOwn(NOMBRE_REGLA, r);
/** La que vale mientras la casa no elija. */
export const REGLA_INICIAL: ReglaCasa = "no_entra";
/** «Recibirlo en caseta» es solo para entregas: las recibe ahí el residente. El vigilante no recibe el paquete y nadie entra. */
export const reglasPara = (motivo: Motivo) => (Object.keys(NOMBRE_REGLA) as ReglaCasa[]).filter((r) => r !== "caseta" || motivo === "entrega");
/** La base todavía puede traer una opción retirada («preguntar a la administración»): no vale, y en el historial se dice así. */
export const nombreRegla = (r: string, motivo: Motivo) => (!esReglaCasa(r) ? "Opción retirada" : r === "no_entra" && motivo === "entrega" ? "No recibirlo" : NOMBRE_REGLA[r]);

/** La regla que manda en una llamada sin respuesta, y si la casa la eligió o es la inicial. */
export type ReglaVigente = { regla: ReglaCasa; elegida: boolean; bloqueada: boolean };

/** El aviso que la caseta manda a la casa, con un toque, para que reciba ahí su paquete. */
export const AVISO_RECIBIR = "Tu repartidor te espera en la caseta. Recibe ahí tu paquete.";

/** Lo que lee el vigilante cuando nadie contestó, el texto del botón para registrar si la regla lo permite, y si toca avisar a la casa. */
export function instruccionCaseta({ regla, elegida, bloqueada }: ReglaVigente, motivo: string): { texto: string; registro: string | null; avisar?: boolean } {
  const no = motivo === "entrega" ? "No recibas la entrega." : "No dejes pasar.";
  switch (regla) {
    case "caseta":
      return bloqueada
        ? { texto: "Nadie contestó. La casa recibe sus entregas en la caseta, pero tiene la paquetería bloqueada: no la recibas ni dejes pasar.", registro: null }
        : {
            texto: "Nadie contestó. Regla de la casa: el residente recibe su paquete en la caseta. No lo recibas ni dejes pasar. Avisa a la casa y pide al repartidor que espere; si nadie llega, que se lleve el paquete.",
            registro: null,
            avisar: true,
          };
    case "vigilante":
      return { texto: "Nadie contestó, así que la casa no lo autorizó. Regla de la casa: tú decides si pasa.", registro: "Dejar pasar y registrar" };
    default:
      return { texto: `Nadie contestó, así que no está autorizado. ${elegida ? `Regla de la casa: ${no[0].toLowerCase()}${no.slice(1)}` : no}`, registro: null };
  }
}
/** Lo que lee el vigilante si la casa contestó y habló, pero nadie tocó un botón. La regla de «si nadie contesta» no aplica: sí contestaron.
 *  `otraVez`: todavía quedan intentos. */
export const instruccionSinDecidir = (unidad: string, motivo: string, otraVez: boolean) =>
  `La casa ${unidad} contestó, pero no tocó Autorizar ni No autorizar, así que no está autorizado. ${motivo === "entrega" ? "No recibas la entrega ni dejes pasar" : "No dejes pasar"}, aunque te lo hayan dicho al hablar.${otraVez ? " Vuelve a llamar y pide que toquen uno de los dos botones." : ""}`;
/** Entrega que el residente avisó con «Llamar cuando llegue» y todavía se espera. */
export type EntregaAvisada = { id: string; mensajeria: string | null; guia: string | null; fecha_estimada: string | null };
/** Lo que lee el vigilante si la entrega es una de esas: manda lo que el residente pidió para ella, no la regla de la casa. */
export const NO_CONTESTO_AVISADA = "Nadie contestó. El residente avisó esta entrega y pidió: «Llamar cuando llegue. Si no contestas, no se recibe». No la recibas ni dejes pasar.";

/** Primero las que nombran a la misma empresa que escribió la caseta. Solo ordena: cuál es, lo dice el vigilante. */
export function ordenarAvisadas(avisadas: EntregaAvisada[], quienLlega: string): EntregaAvisada[] {
  const limpio = (t: string) => t.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  const llega = limpio(quienLlega);
  const coincide = (e: EntregaAvisada) => {
    const empresa = limpio(e.mensajeria ?? "");
    return empresa.length > 1 && (llega.includes(empresa) || empresa.includes(llega));
  };
  return [...avisadas].sort((a, b) => Number(coincide(b)) - Number(coincide(a)));
}

/** Recordatorio en la pantalla de registro, cuando se llega por una llamada sin respuesta. */
export const RECORDATORIO_REGISTRO = "La casa dejó dicho que tú decidas.";

export type ReglasDeCasa = {
  /** Las tres, siempre: sin elegir viene la inicial, sin quién ni cuándo. */
  reglas: { motivo: Motivo; regla: string; por: string | null; cuando: string | null }[];
  cambios: { motivo: Motivo; regla: string; por: string | null; cuando: string }[];
};

/** Mensajes de un toque. Ninguno autoriza una entrada: para eso están los botones de la llamada. */
export const RAPIDOS: Record<Lado, string[]> = {
  casa: ["Voy para allá", "Dame un momento", "Yo recibo mi paquete en la caseta", "No espero a nadie"],
  caseta: ["¿Puedes venir a la caseta?", "Responde la llamada, por favor", AVISO_RECIBIR],
};

/** Una llamada sigue «llamando» en la base hasta que alguien la cierra; si su tiempo ya pasó, para quien mira es sin respuesta. */
export function estadoVisible(l: { estado: EstadoLlamada; expira_en: string }, ahora: number): EstadoLlamada {
  return l.estado === "llamando" && Date.parse(l.expira_en) <= ahora ? "sin_respuesta" : l.estado;
}
/** Cómo se nombra en las listas. Si la casa habló y no decidió, no fue «sin respuesta». */
export function etiquetaLlamada(l: { estado: EstadoLlamada; expira_en: string; contestada_en: string | null }, ahora: number) {
  const e = estadoVisible(l, ahora);
  return e === "sin_respuesta" && l.contestada_en ? { texto: "Contestó sin decidir", tono: "ambar" } : ESTADO_LLAMADA[e];
}
