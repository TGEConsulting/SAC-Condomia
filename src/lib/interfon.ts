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
  /** Nadie contestó y se registró por la regla de la casa: cuál y cuándo. La llamada sigue «sin respuesta». */
  regla_aplicada: string | null;
  regla_usada_en: string | null;
  /** La casa dijo que no y luego, al llamar a la caseta, lo cambió a sí: cuándo fue ese primer «no». */
  no_antes_en: string | null;
  creado_en: string;
};
/** Columnas de `Llamada`, para pedirlas por nombre. */
export const COLUMNAS_LLAMADA = "id, unidad, visitante, motivo, estado, intentos, expira_en, contestada_en, respondida_en, usada_en, regla_aplicada, regla_usada_en, no_antes_en, creado_en";

/** `audio` es la ruta en el bucket interfon_audios cuando es un mensaje de voz. */
export type Mensaje = { id: string; de: Lado; texto: string; leido_en: string | null; creado_en: string; audio?: string | null; segundos?: number | null };
export const COLUMNAS_MENSAJE = "id, de, texto, leido_en, creado_en, audio, segundos";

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
 *  Ninguna regla autoriza por la casa. Va con supabase/migrations/interfon_reglas_casa.sql e interfon_reglas_pasar.sql. */
export type Motivo = "visita" | "entrega" | "servicio";
export type ReglaCasa = "no_entra" | "pasar" | "caseta" | "puerta" | "vigilante";
export const TIPOS_REGLA: { motivo: Motivo; titulo: string }[] = [
  { motivo: "visita", titulo: "Visitas" },
  { motivo: "entrega", titulo: "Paquetes y entregas" },
  { motivo: "servicio", titulo: "Proveedores y servicios" },
];
const NOMBRE_REGLA: Record<ReglaCasa, string> = {
  no_entra: "No dejar pasar",
  pasar: "Dejar pasar",
  caseta: "Recibirlo en caseta (lo recibe el residente)",
  puerta: "Entregar en la puerta de mi casa",
  vigilante: "Que decida el vigilante",
};
export const esReglaCasa = (r: unknown): r is ReglaCasa => typeof r === "string" && Object.hasOwn(NOMBRE_REGLA, r);
/** La que vale mientras la casa no elija. */
export const REGLA_INICIAL: ReglaCasa = "no_entra";
/** Las que son para un solo tipo de llegada; las demás, para todos. «Recibirlo en caseta»: el residente lo recibe ahí y nadie entra.
 *  «Entregar en la puerta»: el repartidor entra a dejarlo. «Dejar pasar» es para visitas y proveedores. */
const SOLO_PARA: Partial<Record<ReglaCasa, Motivo[]>> = { pasar: ["visita", "servicio"], caseta: ["entrega"], puerta: ["entrega"] };
export const reglasPara = (motivo: Motivo) => (Object.keys(NOMBRE_REGLA) as ReglaCasa[]).filter((r) => SOLO_PARA[r]?.includes(motivo) ?? true);
/** Como la lee quien no vive en la casa. */
export const nombreReglaAjena = (r: string, motivo: Motivo) => nombreRegla(r, motivo).replace("mi casa", "la casa");
/** La base todavía puede traer una opción retirada («preguntar a la administración»): no vale, y en el historial se dice así. */
export const nombreRegla = (r: string, motivo: Motivo) => (!esReglaCasa(r) ? "Opción retirada" : r === "no_entra" && motivo === "entrega" ? "No recibirlo" : NOMBRE_REGLA[r]);

/** Lo que lee la caseta de una casa bloqueada por adeudo. La base tampoco deja llamarle (interfon_sin_llamar_adeudo.sql). */
export const CASA_BLOQUEADA = "Está en «Unidades bloqueadas»: no se le llama. Sus visitas, proveedores y entregas se atienden solo si el residente acude a la caseta.";

/** La regla que manda en una llamada sin respuesta, y si la casa la eligió o es la inicial. `bloqueada`: la casa está en «Unidades bloqueadas». */
export type ReglaVigente = { regla: ReglaCasa; elegida: boolean; bloqueada: boolean };

/** El aviso que la caseta manda a la casa, con un toque, para que reciba ahí su paquete. */
export const AVISO_RECIBIR = "Tu repartidor te espera en la caseta. Recibe ahí tu paquete.";

/** Lo que lee el vigilante cuando nadie contestó, el texto del botón para registrar si la regla lo permite, y si toca avisar a la casa. */
export function instruccionCaseta({ regla, elegida, bloqueada }: ReglaVigente, motivo: string): { texto: string; registro: string | null; avisar?: boolean } {
  const no = motivo === "entrega" ? "No recibas la entrega." : "No dejes pasar.";
  // A una casa bloqueada no se le llama. Esto solo se ve si quedó bloqueada después de la llamada: ninguna regla suya aplica.
  if (bloqueada) {
    return {
      texto: `Nadie contestó. La regla de esta casa no aplica por ahora, porque está en «Unidades bloqueadas». ${motivo === "entrega" ? "No recibas la entrega ni dejes pasar" : "No dejes pasar"}, y no vuelvas a llamar. Se atiende solo si el residente acude a la caseta.`,
      registro: null,
    };
  }
  switch (regla) {
    case "caseta":
      return {
        texto: "Nadie contestó. Regla de la casa: el residente recibe su paquete en la caseta. No lo recibas ni dejes pasar. Avisa a la casa y pide al repartidor que espere; si nadie llega, que se lleve el paquete.",
        registro: null,
        avisar: true,
      };
    case "pasar":
      return {
        texto: `Nadie contestó. Regla de la casa: ${motivo === "servicio" ? "sus proveedores pueden pasar" : "sus visitas pueden pasar"}. Toma su identificación y su placa, y registra la entrada.`,
        registro: "Dejar pasar y registrar",
      };
    case "puerta":
      return {
        texto: "Nadie contestó. Regla de la casa: el repartidor entrega en la puerta de la casa. Toma su identificación y su placa, regístralo y déjalo pasar. Tú no recibes el paquete.",
        registro: "Dejar pasar y registrar",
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
export const recordatorioRegistro = (regla: ReglaCasa, motivo: string) =>
  regla === "pasar"
    ? `La casa dejó dicho que ${motivo === "servicio" ? "sus proveedores pueden pasar" : "sus visitas pueden pasar"}.`
    : regla === "puerta"
      ? "La casa dejó dicho que le entreguen en la puerta de su casa."
      : "La casa dejó dicho que tú decidas.";
/** Cómo se nombra, en las bitácoras y en las listas, lo que se registró sin que nadie contestara. */
export const POR_REGLA = "Nadie contestó: por regla de la casa";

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

/** Cada vez que la casa llama a la caseta por una llamada anterior. Va con supabase/migrations/interfon_casa_llama.sql. */
export type EstadoDevolucion = "llamando" | "contestada" | "sin_respuesta" | "cancelada" | "se_fue" | "ocupada";
export type Devolucion = {
  id: string;
  llamada_id: string;
  unidad: string;
  estado: EstadoDevolucion;
  /** Fin de la espera; ya contestada, fin del tiempo para hablar y decidir. */
  expira_en: string;
  contestada_en: string | null;
  /** Cuándo colgó la caseta. La casa todavía puede decidir hasta `expira_en`. */
  terminada_en: string | null;
  respuesta: "autorizada" | "no_autorizada" | null;
  creado_en: string;
};
export const COLUMNAS_DEVOLUCION = "id, llamada_id, unidad, estado, expira_en, contestada_en, terminada_en, respuesta, creado_en";
/** Cuánto después de que dejó de sonar la caseta puede llamar la casa, y cuántas veces por visita. Deben coincidir con la migración. */
export const VENTANA_CASA_MS = 30 * 60_000;
export const MAX_DEVOLUCIONES = 3;

/** ¿La casa puede llamar a la caseta por esta llamada? Solo si nadie contestó, la caseta la canceló o dijeron que no, y nadie ha entrado por la regla. */
export function puedeLlamarCaseta(l: { estado: EstadoLlamada; expira_en: string; regla_usada_en: string | null }, ahora: number) {
  const e = estadoVisible(l, ahora);
  return !l.regla_usada_en && (e === "sin_respuesta" || e === "cancelada" || e === "no_autorizada") && ahora < Date.parse(l.expira_en) + VENTANA_CASA_MS;
}

const YA_SE_FUE: Record<string, string> = { visita: "tu visita ya se fue", entrega: "el repartidor ya se fue", servicio: "tu proveedor ya se fue" };
/** Lo que lee la casa cuando su llamada a la caseta terminó sin hablar. */
export const textoSinHablar = (estado: EstadoDevolucion, motivo: string) =>
  estado === "se_fue"
    ? `La caseta avisa que ${YA_SE_FUE[motivo] ?? "ya se fue"}.`
    : estado === "ocupada"
      ? "La caseta no puede contestar ahora. Intenta en un momento o escríbele aquí abajo."
      : "La caseta no contestó. Escríbele aquí abajo: lo verá en cuanto regrese.";

/** Cómo se nombra en las listas y en la bitácora una llamada de la casa. */
export function nombreDevolucion(d: { estado: EstadoDevolucion; expira_en: string }, ahora: number) {
  const e = d.estado === "llamando" && Date.parse(d.expira_en) <= ahora ? "sin_respuesta" : d.estado;
  return { llamando: "llamando", contestada: "contestada", sin_respuesta: "nadie contestó", cancelada: "la casa colgó", se_fue: "la caseta avisó que ya se fue", ocupada: "la caseta no pudo contestar" }[e];
}
