/** Mercado vecinal: catálogos y reglas compartidos por las pantallas de residente y de administración. */

export const TIPOS_ANUNCIO = [
  { clave: "vendo", etiqueta: "Vendo" },
  { clave: "regalo", etiqueta: "Regalo" },
  { clave: "servicio", etiqueta: "Ofrezco servicio" },
  { clave: "busco", etiqueta: "Busco" },
] as const;

export const RUBROS_ANUNCIO = [
  { clave: "hogar", etiqueta: "Hogar y muebles" },
  { clave: "electronica", etiqueta: "Electrónica" },
  { clave: "ropa", etiqueta: "Ropa y accesorios" },
  { clave: "ninos", etiqueta: "Niños y bebés" },
  { clave: "comida", etiqueta: "Comida casera" },
  { clave: "servicios", etiqueta: "Servicios" },
  { clave: "mascotas", etiqueta: "Mascotas (accesorios)" },
  { clave: "otros", etiqueta: "Otros" },
] as const;

export const MAX_FOTOS_ANUNCIO = 3;
export const DIAS_VIGENCIA_ANUNCIO = 30;

export const etiquetaTipo = (c: string) => TIPOS_ANUNCIO.find((t) => t.clave === c)?.etiqueta ?? c;
export const etiquetaRubro = (c: string) => RUBROS_ANUNCIO.find((r) => r.clave === c)?.etiqueta ?? c;
export const esTipo = (c: string) => TIPOS_ANUNCIO.some((t) => t.clave === c);
export const esRubro = (c: string) => RUBROS_ANUNCIO.some((r) => r.clave === c);

/** Lo que acepta quien publica. El trato y el pago son directos entre vecinos: la app no cobra ni intermedia. */
export const REGLAS_MERCADO = [
  "El trato, la entrega y el pago son directos entre vecinos. SAC Condomia no cobra, no recibe pagos y no intermedia.",
  "El condominio y su administración no se hacen responsables de lo que se ofrece ni de los tratos.",
  "No se permite ofrecer armas, alcohol, tabaco, medicamentos, animales en venta, rifas o apuestas, ni contenido ofensivo o engañoso.",
  "La administración puede ocultar cualquier anuncio que no cumpla estas reglas o el reglamento del condominio.",
];

/**
 * Número de WhatsApp en dígitos (10 dígitos de México, o con lada de país hasta 13).
 * Devuelve null si no parece un teléfono.
 */
export function normalizarWhatsapp(texto: string): string | null {
  const d = texto.replace(/\D/g, "");
  if (d.length === 10) return d;
  if (d.length >= 11 && d.length <= 13) return d;
  return null;
}

/** Dirección de WhatsApp; a los números de 10 dígitos se les agrega la lada de México (52). */
export function enlaceWhatsapp(numero: string, mensaje: string) {
  const n = numero.length === 10 ? `52${numero}` : numero;
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`;
}

export function enlaceLlamada(numero: string) {
  return `tel:${numero.length === 10 ? numero : `+${numero}`}`;
}

/** Días que le quedan a un anuncio (0 si ya venció). */
export function diasRestantes(venceEn: string, ahora = Date.now()) {
  return Math.max(0, Math.ceil((Date.parse(venceEn) - ahora) / 86400000));
}
