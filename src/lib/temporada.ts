import { hoyISO } from "./fechas";

/** Temporada navideña: adornos en toda la aplicación (fechas en hora de México, ambas incluidas). */
export const NAVIDAD = { desde: "2026-12-01", hasta: "2026-12-31" };

export function esNavidad(): boolean {
  const hoy = hoyISO();
  return hoy >= NAVIDAD.desde && hoy <= NAVIDAD.hasta;
}

/** Condominios cuyo logo se cambia por el árbol navideño durante la temporada. */
const CON_ARBOL = /bosque de ahuehuetes/i;

export function logoNavideno(nombreCondominio: string): boolean {
  return esNavidad() && CON_ARBOL.test(nombreCondominio);
}

/** Diciembre de cualquier año (hora de México): fondo navideño detrás de las pantallas de celular vistas en computadora. */
export function esDiciembre(): boolean {
  return hoyISO().slice(5, 7) === "12";
}
