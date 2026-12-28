/** Cuotas con el vencimiento efectivo: el fondo de reserva vence al llegar sus fechas de bloqueo (columna calculada `vence_efectiva`). */
export const COLUMNA_VENCE_EFECTIVA = "vence_efectiva";

export function conVenceEfectivo<T extends { vence: string; vence_efectiva?: string | null }>(filas: T[] | null | undefined): T[] {
  return (filas ?? []).map((f) => ({ ...f, vence: f.vence_efectiva ?? f.vence }));
}

/** En mora: la cuota no se pagó antes de terminar su mes de pago (el mes en que vence). Dentro de ese mes, aunque ya pasó el día de vencimiento, la unidad sigue al corriente. */
export function vencioSuMes(vence: string, hoy: string): boolean {
  return vence.slice(0, 7) < hoy.slice(0, 7);
}
