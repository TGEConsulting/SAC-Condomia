/** Cuotas con el vencimiento efectivo: el fondo de reserva vence al llegar sus fechas de bloqueo (columna calculada `vence_efectiva`). */
export const COLUMNA_VENCE_EFECTIVA = "vence_efectiva";

export function conVenceEfectivo<T extends { vence: string; vence_efectiva?: string | null }>(filas: T[] | null | undefined): T[] {
  return (filas ?? []).map((f) => ({ ...f, vence: f.vence_efectiva ?? f.vence }));
}
