/**
 * Mercado vecinal: venta entre vecinos dentro de cada condominio.
 * El pago es directo entre vecinos (la app no cobra ni toca ese dinero). Publicar es gratis para los residentes:
 * el mercado va incluido en el paquete del condominio. Reglas de acceso en supabase/migrations/mercado_vecinal.sql.
 */

export const CATEGORIAS_MERCADO: Record<string, string> = {
  comida: "Comida",
  reposteria: "Repostería",
  abarrotes: "Abarrotes",
  artesania: "Artesanía",
  servicios: "Servicios",
  otro: "Otro",
};

export const ESTADO_VENDEDOR: Record<string, { etiqueta: string; tono: string }> = {
  solicitud: { etiqueta: "Solicitud en revisión", tono: "ambar" },
  aprobado: { etiqueta: "Aprobado", tono: "verde" },
  rechazado: { etiqueta: "No aprobado", tono: "rojo" },
  pausado: { etiqueta: "En pausa", tono: "ambar" },
  baja: { etiqueta: "Dado de baja", tono: "gris" },
};

export const ESTADO_PEDIDO: Record<string, { etiqueta: string; tono: string }> = {
  nuevo: { etiqueta: "Nuevo", tono: "azul" },
  aceptado: { etiqueta: "Aceptado", tono: "ambar" },
  listo: { etiqueta: "Listo", tono: "ambar" },
  entregado: { etiqueta: "Entregado", tono: "verde" },
  cancelado: { etiqueta: "Cancelado", tono: "gris" },
};

/** Siguiente paso que el vendedor puede dar desde cada estado. */
export const SIGUIENTE_PASO: Record<string, { estado: string; etiqueta: string } | undefined> = {
  nuevo: { estado: "aceptado", etiqueta: "Aceptar pedido" },
  aceptado: { estado: "listo", etiqueta: "Marcar como listo" },
  listo: { estado: "entregado", etiqueta: "Marcar entregado" },
};

export const MOTIVOS_REPORTE: Record<string, string> = {
  no_entregado: "No me entregaron",
  mal_estado: "Producto en mal estado",
  cobro: "Problema con el cobro",
  inapropiado: "Contenido inapropiado",
  otro: "Otro",
};

export const ENTREGA: Record<string, string> = { recoger: "Paso a recoger", domicilio: "Entrega a mi puerta" };
export const FORMA_PAGO: Record<string, string> = { efectivo: "Efectivo al recibir", transferencia: "Transferencia al vendedor" };

/** Un vendedor aprobado por la administración publica sin pagar nada (el mercado va incluido en el paquete). */
export function puedePublicar(v: { estado: string }) {
  return v.estado === "aprobado";
}

/**
 * Reglas que acepta cada vendedor al pedir su alta. BORRADOR: falta que las revise un abogado
 * (ver docs/MERCADO_VECINAL.md). Cambiar el texto no obliga a aceptar de nuevo a quien ya las aceptó.
 */
export const REGLAS_MERCADO = [
  "Vendo bajo mi propia responsabilidad. SAC Condomia y la administración del condominio solo ofrecen el espacio para publicar; no venden, no cobran y no garantizan los productos.",
  "El pago es directo entre vecinos (efectivo o transferencia a mi cuenta). La app no recibe ni guarda ese dinero.",
  "Cumplo con la higiene en la preparación y el manejo de alimentos, e informo ingredientes y alérgenos de lo que vendo.",
  "No vendo bebidas alcohólicas, medicamentos, armas, productos ilegales ni nada que prohíba el reglamento del condominio.",
  "Entrego dentro del condominio, a pie, y respeto el reglamento interno y la convivencia con mis vecinos.",
  "Soy responsable de mis propias obligaciones fiscales por lo que vendo.",
  "La administración puede pausar mi tienda, ocultar productos o darme de baja si recibe reportes o no cumplo estas reglas.",
];
