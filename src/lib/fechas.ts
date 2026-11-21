const ZONA = "America/Mexico_City";

/** Fecha de hoy (AAAA-MM-DD) en hora de México. */
export function hoyISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

/** Marca de tiempo ISO de hace n días. */
export function haceDias(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

export function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", { timeZone: ZONA, day: "2-digit", month: "2-digit", year: "numeric" });
}

export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", { timeZone: ZONA, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Últimos n meses como "AAAA-MM", del más antiguo al actual. */
export function ultimosMeses(n: number): string[] {
  const [a, m] = hoyISO().split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export function nombreMes(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("es-MX", { month: "short", timeZone: "UTC" });
}

/** Hora actual en milisegundos (para páginas del servidor que miden antigüedad). */
export const ahoraMs = () => Date.now();
