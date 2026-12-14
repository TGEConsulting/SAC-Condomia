/**
 * Módulos que el Panel maestro puede activar o apagar por condominio.
 * `rutas` son los prefijos de pantalla (administración, residentes y vigilancia) que dependen del módulo.
 * Lo que no está aquí (Resumen, Bitácora, Configuración, Soporte, Notificaciones, Cuenta) siempre está activo.
 * Un módulo que no aparece en `condominios.modulos` se considera activo.
 */
export const MODULOS: { clave: string; etiqueta: string; rutas: string[] }[] = [
  { clave: "visitas", etiqueta: "Visitas", rutas: ["/admin/visitas", "/residente/visitas", "/vigilante/visitas", "/vigilante/validar", "/vigilante/sin-qr"] },
  { clave: "paqueteria", etiqueta: "Entregas / Servicios", rutas: ["/admin/paqueteria", "/vigilante/paquetes", "/vigilante/paquetes-esperados"] },
  { clave: "incidencias", etiqueta: "Incidencias", rutas: ["/admin/incidencias", "/residente/reportar", "/vigilante/incidencias"] },
  { clave: "rondas", etiqueta: "Rondas de vigilancia", rutas: ["/admin/rondas", "/vigilante/ronda"] },
  { clave: "comunicados", etiqueta: "Comunicados", rutas: ["/admin/comunicados"] },
  { clave: "encuestas", etiqueta: "Encuestas", rutas: ["/admin/encuestas", "/residente/cuestionario"] },
  { clave: "servicios", etiqueta: "Programa", rutas: ["/admin/servicios", "/residente/servicios"] },
  { clave: "reservaciones", etiqueta: "Reservaciones", rutas: ["/admin/reservaciones"] },
  { clave: "cobranza", etiqueta: "Cobranza (cuotas, unidades y bloqueos)", rutas: ["/admin/cobranza"] },
  { clave: "gastos", etiqueta: "Gastos", rutas: ["/admin/gastos"] },
  { clave: "finanzas", etiqueta: "Finanzas", rutas: ["/admin/finanzas"] },
  { clave: "estados_bancarios", etiqueta: "Estados del banco", rutas: ["/admin/estados-bancarios", "/residente/estados-bancarios"] },
  { clave: "reportes", etiqueta: "Reporte mensual", rutas: ["/admin/reportes"] },
  { clave: "directorio", etiqueta: "Directorio y usuarios", rutas: ["/admin/directorio", "/admin/usuarios"] },
  { clave: "proveedores", etiqueta: "Proveedores", rutas: ["/admin/proveedores", "/vigilante/proveedores"] },
  { clave: "mantenimiento", etiqueta: "Mantenimiento", rutas: ["/admin/mantenimiento"] },
  { clave: "asambleas", etiqueta: "Asambleas y votaciones", rutas: ["/admin/asambleas", "/residente/asambleas"] },
  { clave: "documentos", etiqueta: "Documentos", rutas: ["/admin/documentos", "/residente/documentos"] },
  { clave: "mercado", etiqueta: "Mercado vecinal", rutas: ["/admin/mercado", "/residente/mercado"] },
];

/**
 * Módulos que están apagados mientras no se enciendan (clave ausente = apagado), para que los condominios que ya
 * existen no lo reciban sin que el superadministrador lo decida. Se enciende al aplicar un plan o en la ficha del condominio.
 * El resto de los módulos se considera activo si no aparece en `condominios.modulos`.
 * La base de datos aplica la misma regla (private.mercado_activo).
 */
const APAGADOS_POR_DEFECTO = ["mercado"];

export const CLAVES_MODULOS = MODULOS.map((m) => m.clave);

/** Módulos que incluye cada plan (coincide con lo que promete la landing). Cada plan incluye los del anterior. */
// El Mercado vecinal va incluido en todos los paquetes (publicar es gratis para los residentes).
const BASICO = ["visitas", "paqueteria", "directorio", "mercado"];
const ESENCIAL = [...BASICO, "proveedores", "incidencias", "comunicados", "encuestas"];
const PRO = [...ESENCIAL, "asambleas", "documentos", "reservaciones", "rondas", "mantenimiento", "servicios"];
const PREMIUM = [...PRO, "cobranza", "finanzas", "gastos", "estados_bancarios", "reportes"];
/** Empresarial = a la medida (varios condominios): incluye todos los módulos. */
export const MODULOS_POR_PLAN: Record<string, string[]> = { basico: BASICO, esencial: ESENCIAL, pro: PRO, premium: PREMIUM, empresarial: CLAVES_MODULOS };
export const PLANES_CONDOMINIO = ["basico", "esencial", "pro", "premium", "empresarial"];

/** Interruptores completos (todos los módulos, sí/no) que corresponden a un plan. */
export function modulosDePlan(plan: string): Record<string, boolean> {
  const incluidos = MODULOS_POR_PLAN[plan] ?? CLAVES_MODULOS;
  return Object.fromEntries(CLAVES_MODULOS.map((k) => [k, incluidos.includes(k)]));
}

export function moduloActivo(modulos: Record<string, boolean> | null | undefined, clave: string) {
  if (APAGADOS_POR_DEFECTO.includes(clave)) return modulos?.[clave] === true;
  return modulos?.[clave] !== false;
}

/** Módulo al que pertenece una ruta (o null si es parte del núcleo, siempre activo). */
export function moduloDeRuta(ruta: string): string | null {
  const m = MODULOS.find((x) => x.rutas.some((r) => ruta === r || ruta.startsWith(`${r}/`)));
  return m?.clave ?? null;
}

export function etiquetaModulo(clave: string) {
  return MODULOS.find((m) => m.clave === clave)?.etiqueta ?? clave;
}
