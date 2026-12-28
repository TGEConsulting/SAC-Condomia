/** Logo del condominio listo para incrustarse en un archivo (Excel, Word o PDF). WebP no se puede incrustar: en ese caso va solo el nombre. */
export type Logo = { datos: Buffer; ext: "png" | "jpeg"; ancho: number; alto: number };
/** Lo que identifica al condominio en un documento. */
export type Marca = { nombre: string; logo: Logo | null };

/** Ancho y alto leídos del propio archivo, para no deformar el logo. */
export function leerImagen(b: Buffer): Logo | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { datos: b, ext: "png", ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length && b[i] === 0xff) {
      const marca = b[i + 1];
      // SOF0 a SOF15 llevan las medidas (menos DHT, JPG y DAC, que comparten el rango).
      if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) return { datos: b, ext: "jpeg", alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

/** Baja el logo del condominio. Si no hay, no responde a tiempo o su formato no se puede incrustar, el documento sale solo con el nombre. */
export async function cargarMarca(condominio: { nombre: string; logo_url: string | null }): Promise<Marca> {
  let logo: Logo | null = null;
  if (condominio.logo_url) {
    try {
      const r = await fetch(condominio.logo_url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
      if (r.ok) logo = leerImagen(Buffer.from(await r.arrayBuffer()));
      if (logo && (!logo.ancho || !logo.alto)) logo = null;
    } catch {}
  }
  return { nombre: condominio.nombre, logo };
}

/** Medidas del logo dentro de una caja, sin deformarlo ni agrandarlo de más. */
export function medidasLogo(logo: Logo, maxAncho: number, maxAlto: number) {
  const k = Math.min(maxAncho / logo.ancho, maxAlto / logo.alto);
  return { width: Math.round(logo.ancho * k), height: Math.round(logo.alto * k) };
}
