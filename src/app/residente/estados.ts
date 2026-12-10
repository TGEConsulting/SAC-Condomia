/** Textos y tonos de los estados, iguales en todas las pantallas del residente. */
export const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export const RESERVA: Record<string, { texto: string; tono: string }> = {
  solicitada: { texto: "Apartado", tono: "ambar" },
  aprobada: { texto: "Reservado", tono: "verde" },
  rechazada: { texto: "Rechazada", tono: "rojo" },
  cancelada: { texto: "Cancelada", tono: "gris" },
};
export const estadoReserva = (e: string) => RESERVA[e] ?? { texto: mayuscula(e.replace(/_/g, " ")), tono: "gris" };

export const PAQUETE: Record<string, { texto: string; tono: string }> = {
  esperado: { texto: "Esperado", tono: "ambar" },
  recibido: { texto: "Recibido", tono: "azul" },
  entregado: { texto: "Entregado", tono: "verde" },
  no_recibido: { texto: "No recibido", tono: "rojo" },
};
export const estadoPaquete = (e: string) => PAQUETE[e] ?? { texto: mayuscula(e.replace(/_/g, " ")), tono: "gris" };
