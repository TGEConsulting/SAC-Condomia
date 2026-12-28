import { POR_REGLA } from "@/lib/interfon";

/** Cómo se recibe una entrega que avisó el residente. */
export const MODO_ENTREGA: Record<string, string> = {
  puerta: "Entrega en la puerta",
  vigilancia: "Atiende en vigilancia",
  llamar: "Llamar al llegar",
};

/**
 * Si el residente autorizó la entrega y su modo. Con aviso del residente siempre está autorizada; si la registró la caseta,
 * el vigilante lo indica (`autorizada`). Las registradas en caseta antes de preguntarlo (`autorizada` null) no tienen modo.
 * Con `interfon_regla_id`, la casa no contestó la llamada y se registró por su regla: nadie la autorizó.
 */
export function autorizacionEntrega(p: { origen?: string | null; modo?: string | null; autorizada?: boolean | null; interfon_regla_id?: string | null }) {
  const sinDato = p.origen !== "aviso" && p.autorizada == null;
  const autorizada = p.origen === "aviso" || p.autorizada === true;
  return {
    autorizada,
    porRegla: !!p.interfon_regla_id,
    texto: p.interfon_regla_id ? POR_REGLA : autorizada ? "Autorizada por el residente" : sinDato ? "Sin autorización del residente" : "No autorizada por el residente",
    modo: sinDato ? "Recibida en caseta" : (MODO_ENTREGA[p.modo ?? ""] ?? "Sin indicar"),
  };
}

/** Etiqueta de una entrega que se cerró sola; nulo si la cerró una persona. */
export function cierreEntrega(p: { estado: string; cierre_automatico?: boolean | null }) {
  if (!p.cierre_automatico) return null;
  return p.estado === "entregado" ? { texto: "Cerrada sin confirmar", tono: "gris" } : { texto: "Venció sin llegar", tono: "gris" };
}
