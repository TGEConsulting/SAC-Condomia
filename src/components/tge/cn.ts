/**
 * Une clases de Tailwind, ignorando vacíos. TGE UI usa clsx + tailwind-merge; aquí, sin esas librerías,
 * no se quitan duplicados: si una pantalla necesita otro padding o color, que no repita uno que ya trae el componente.
 */
export function cn(...clases: (string | false | null | undefined)[]) {
  return clases.filter(Boolean).join(" ");
}
