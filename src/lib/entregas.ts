/** Cómo se recibe una entrega que avisó el residente. */
export const MODO_ENTREGA: Record<string, string> = {
  puerta: "Entrega en la puerta",
  vigilancia: "Atiende en vigilancia",
  llamar: "Llamar al llegar",
};

/** Si la entrega la autorizó el residente (con aviso previo) o la registró la caseta sin aviso, y su modo de entrega. */
export function autorizacionEntrega(p: { origen?: string | null; modo?: string | null }) {
  const autorizada = p.origen === "aviso";
  return {
    autorizada,
    texto: autorizada ? "Autorizada por el residente" : "Sin autorización del residente",
    modo: autorizada ? (MODO_ENTREGA[p.modo ?? ""] ?? "Sin indicar") : "Recibida en caseta",
  };
}
