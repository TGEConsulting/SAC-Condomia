export type TipoComprobante = "image/png" | "image/jpeg" | "image/webp" | "application/pdf";

/** Bytes del inicio que bastan para reconocer el archivo: un PDF puede traer hasta 1 KB antes de su encabezado. */
export const BYTES_TIPO = 1029;

/** Dónde empieza el encabezado «%PDF-», o -1 si no está en el primer KB. */
export function inicioPdf(b: Uint8Array): number {
  for (let i = 0; i <= Math.min(1024, b.length - 5); i++) {
    if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46 && b[i + 4] === 0x2d) return i;
  }
  return -1;
}

/**
 * Tipo real de un comprobante según su contenido. El que declara el teléfono sale de la extensión y a veces no coincide
 * (una captura PNG o WebP guardada como .jpg). Devuelve null si no es PNG, JPG, WebP ni PDF.
 */
export function tipoReal(b: Uint8Array): TipoComprobante | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return inicioPdf(b) >= 0 ? "application/pdf" : null;
}
