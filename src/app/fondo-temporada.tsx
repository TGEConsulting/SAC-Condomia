import { esDiciembre } from "@/lib/temporada";

/**
 * Fondo de temporada para los roles con diseño de celular (residente, vigilancia, proveedor):
 * en computadora la pantalla es una columna angosta y, durante diciembre, el resto se llena con la imagen navideña.
 * En teléfono no se muestra ni se descarga.
 */
export function FondoTemporada() {
  if (!esDiciembre()) return null;
  return <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 hidden bg-navy bg-cover bg-center md:block md:bg-[url(/fondos/navidad.jpg)]" />;
}
