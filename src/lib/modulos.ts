/**
 * Módulos que el Panel maestro puede activar o apagar por condominio.
 * `rutas` son los prefijos de pantalla (administración, residentes y vigilancia) que dependen del módulo.
 * Lo que no está aquí (Resumen, Bitácora, Configuración, Soporte, Notificaciones, Cuenta) siempre está activo.
 * Un módulo que no aparece en `condominios.modulos` se considera activo, salvo los marcados `apagadoSinDato`
 * (módulos nuevos que cada condominio decide prender: no aparecen solos en los condominios que ya existían).
 */
export const MODULOS: { clave: string; etiqueta: string; rutas: string[]; apagadoSinDato?: boolean; piloto?: boolean }[] = [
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
  { clave: "finanzas", etiqueta: "Finanzas", rutas: ["/admin/finanzas", "/admin/presupuesto"] },
  { clave: "estados_bancarios", etiqueta: "Estados del banco", rutas: ["/admin/estados-bancarios", "/residente/estados-bancarios"] },
  { clave: "reportes", etiqueta: "Reporte mensual", rutas: ["/admin/reportes"] },
  { clave: "directorio", etiqueta: "Directorio y usuarios", rutas: ["/admin/directorio", "/admin/usuarios"] },
  { clave: "proveedores", etiqueta: "Proveedores", rutas: ["/admin/proveedores", "/vigilante/proveedores"] },
  { clave: "mantenimiento", etiqueta: "Mantenimiento", rutas: ["/admin/mantenimiento"] },
  { clave: "asambleas", etiqueta: "Asambleas y votaciones", rutas: ["/admin/asambleas", "/residente/asambleas"] },
  // Aparte de Asambleas, porque el video pasa por otro proveedor y gasta sus minutos. Solo cuenta con Asambleas encendido.
  { clave: "asamblea_video", etiqueta: "Videoconferencia en Asambleas", rutas: [], apagadoSinDato: true, piloto: true },
  { clave: "documentos", etiqueta: "Documentos", rutas: ["/admin/documentos", "/residente/documentos"] },
  // Interfón: va desde Pro, pero está en piloto: por ahora ningún plan lo prende solo, se prende por condominio en Panel maestro.
  { clave: "interfon", etiqueta: "Interfón de caseta", rutas: ["/admin/interfon", "/residente/interfon", "/vigilante/interfon"], apagadoSinDato: true, piloto: true },
  // Hablar con la caseta: aparte de las llamadas con botones, porque la conversación pasa por otro proveedor. Solo cuenta con el interfón encendido.
  { clave: "interfon_voz", etiqueta: "Voz del interfón", rutas: [], apagadoSinDato: true, piloto: true },
  { clave: "mercado", etiqueta: "Mercado vecinal", rutas: ["/admin/mercado", "/residente/mercado"], apagadoSinDato: true },
  // Manda a PostHog qué pantallas se abren (sin datos personales; ver lib/uso.ts). Se prende por condominio, cuando su aviso de privacidad ya lo dice.
  { clave: "uso", etiqueta: "Estadísticas de uso (solo las ve el Presidente)", rutas: ["/admin/uso"], apagadoSinDato: true, piloto: true },
];

export const CLAVES_MODULOS = MODULOS.map((m) => m.clave);

/** Módulos que incluye cada plan (coincide con lo que promete la landing). Cada plan incluye los del anterior. */
const BASICO = ["visitas", "paqueteria", "directorio"];
const ESENCIAL = [...BASICO, "proveedores", "incidencias", "comunicados", "encuestas"];
const PRO = [...ESENCIAL, "asambleas", "documentos", "reservaciones", "rondas", "mantenimiento", "servicios", "interfon"];
const PREMIUM = [...PRO, "cobranza", "finanzas", "gastos", "estados_bancarios", "reportes"];
/** Empresarial = a la medida (varios condominios): incluye todos los módulos. */
export const MODULOS_POR_PLAN: Record<string, string[]> = { basico: BASICO, esencial: ESENCIAL, pro: PRO, premium: PREMIUM, empresarial: CLAVES_MODULOS };
export const PLANES_CONDOMINIO = ["basico", "esencial", "pro", "premium", "empresarial"];

/** Interruptores completos (todos los módulos, sí/no) que corresponden a un plan. */
export function modulosDePlan(plan: string): Record<string, boolean> {
  const incluidos = MODULOS_POR_PLAN[plan] ?? CLAVES_MODULOS;
  return Object.fromEntries(MODULOS.map((m) => [m.clave, incluidos.includes(m.clave) && !m.piloto]));
}

const APAGADOS_SIN_DATO = new Set(MODULOS.filter((m) => m.apagadoSinDato).map((m) => m.clave));

export function moduloActivo(modulos: Record<string, boolean> | null | undefined, clave: string) {
  const valor = modulos?.[clave];
  return valor === undefined ? !APAGADOS_SIN_DATO.has(clave) : valor !== false;
}

/** Módulo al que pertenece una ruta (o null si es parte del núcleo, siempre activo). */
export function moduloDeRuta(ruta: string): string | null {
  const m = MODULOS.find((x) => x.rutas.some((r) => ruta === r || ruta.startsWith(`${r}/`)));
  return m?.clave ?? null;
}

export function etiquetaModulo(clave: string) {
  return MODULOS.find((m) => m.clave === clave)?.etiqueta ?? clave;
}
