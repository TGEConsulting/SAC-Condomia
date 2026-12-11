/** Frecuencias del programa de gastos: cada cuántos meses se paga. */
export const FRECUENCIAS: Record<number, string> = {
  1: "Mensual",
  2: "Bimestral",
  3: "Trimestral",
  4: "Cuatrimestral",
  6: "Semestral",
  12: "Anual",
};

export const frecuenciaValida = (n: number) => n in FRECUENCIAS;

/** Meses entre dos meses «AAAA-MM» (b − a). */
const mesesEntre = (a: string, b: string) => {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
};

/**
 * ¿Toca pagar este gasto programado en el mes «AAAA-MM»?
 * Sin mes de inicio, toca todos los meses. Con él, toca ese mes y cada `cada` meses después.
 */
export function tocaEnMes(cada: number, mesInicio: string | null, mes: string) {
  if (!mesInicio) return cada <= 1;
  const d = mesesEntre(mesInicio.slice(0, 7), mes);
  return d >= 0 && d % Math.max(1, cada) === 0;
}
