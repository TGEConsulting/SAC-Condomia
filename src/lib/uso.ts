import { hoyISO } from "./fechas";

/**
 * Estadísticas de uso (PostHog). Esta es la lista cerrada de lo que puede salir de Condomia: el grupo y el nombre fijo
 * de la pantalla. Nunca sale la dirección real, porque puede llevar el número de casa, un folio o un código.
 * Una pantalla que no está aquí no se registra. Al crear una pantalla nueva se agrega aquí; pruebas/uso lo revisa.
 */
export const GRUPOS_USO = {
  residentes: "Residentes",
  administracion: "Administración",
  vigilancia: "Vigilancia",
  otros: "Contador y proveedores",
} as const;
export type GrupoUso = keyof typeof GRUPOS_USO;

/** Evento único que se manda a PostHog. */
export const EVENTO_USO = "pantalla_vista";

/** Dirección de la pantalla (lo variable va como «:x») → nombre para el Presidente. */
export const PANTALLAS: Record<string, string> = {
  "/residente": "Inicio",
  "/residente/app": "Descargar la app",
  "/residente/asambleas": "Asambleas",
  "/residente/aviso": "Avisar un pago",
  "/residente/comite": "Reporte financiero",
  "/residente/comunidad": "Comunidad",
  "/residente/convenio": "Convenio de pago",
  "/residente/convenio/secretario": "Convenio de pago (Secretario)",
  "/residente/cuestionario/:x": "Encuesta",
  "/residente/documentos": "Documentos",
  "/residente/estados-bancarios": "Estados del banco",
  "/residente/interfon": "Interfón",
  "/residente/interfon/:x": "Llamada de la caseta",
  "/residente/interfon/llamadas": "Llamadas anteriores",
  "/residente/interfon/reglas": "Reglas de la casa",
  "/residente/mercado": "Mercado vecinal",
  "/residente/notificaciones": "Notificaciones",
  "/residente/perfil": "Cuenta",
  "/residente/recibo/:x": "Recibo de pago",
  "/residente/reportar": "Reportar una incidencia",
  "/residente/servicios": "Programa",
  "/residente/visitas": "Visitas",

  "/admin": "Resumen",
  "/admin/asambleas": "Asambleas",
  "/admin/asambleas/:x": "Asamblea",
  "/admin/asambleas/:x/acta": "Acta de asamblea",
  "/admin/auditoria": "Bitácora",
  "/admin/cobranza": "Cobranza",
  "/admin/cobranza/:x": "Cuota",
  "/admin/cobranza/automatizada": "Recordatorios y recargos",
  "/admin/cobranza/avisos": "Avisos de pago",
  "/admin/cobranza/bloqueadas": "Unidades bloqueadas",
  "/admin/cobranza/convenios": "Convenios de pago",
  "/admin/cobranza/convenios/:x": "Convenio de pago",
  "/admin/cobranza/convenios/nuevo": "Nuevo convenio",
  "/admin/cobranza/estados": "Estados de cuenta",
  "/admin/cobranza/recibo/:x": "Recibo de pago",
  "/admin/cobranza/reporte": "Reporte de cobranza",
  "/admin/cobranza/unidad/:x": "Cuenta de una casa",
  "/admin/cobranza/unidades": "Unidades y cuotas",
  "/admin/comunicados": "Comunicados",
  "/admin/configuracion": "Configuración",
  "/admin/consolidado": "Mis condominios",
  "/admin/directorio": "Directorio",
  "/admin/documentos": "Documentos",
  "/admin/encuestas": "Encuestas",
  "/admin/encuestas/:x/capturar": "Capturar encuesta",
  "/admin/encuestas/:x/editar": "Editar encuesta",
  "/admin/encuestas/:x/vista-previa": "Vista previa de encuesta",
  "/admin/estados-bancarios": "Estados del banco",
  "/admin/estados-bancarios/firmas": "Firmas de estados del banco",
  "/admin/finanzas": "Finanzas",
  "/admin/finanzas/cierres": "Cierres de mes",
  "/admin/finanzas/conciliacion": "Conciliación",
  "/admin/finanzas/cuentas": "Cuentas del banco",
  "/admin/finanzas/fondos": "Fondos",
  "/admin/finanzas/ingresos": "Otros ingresos",
  "/admin/gastos": "Gastos",
  "/admin/gastos/:x/dividir": "Dividir un gasto",
  "/admin/gastos/categorias": "Categorías de gasto",
  "/admin/gastos/presupuesto": "Presupuesto de gastos",
  "/admin/gastos/programa": "Gastos programados",
  "/admin/incidencias": "Incidencias",
  "/admin/interfon": "Interfón",
  "/admin/interfon/mensajes/:x": "Mensajes de la caseta",
  "/admin/mantenimiento": "Mantenimiento",
  "/admin/mercado": "Mercado vecinal",
  "/admin/notificaciones": "Notificaciones",
  "/admin/paqueteria": "Entregas / Servicios",
  "/admin/presupuesto": "Presupuesto",
  "/admin/proveedores": "Proveedores",
  "/admin/reportes": "Reportes",
  "/admin/reportes/cartera": "Recuperación de cartera",
  "/admin/reportes/cartera/anual": "Recuperación de cartera anual",
  "/admin/reportes/residentes": "Informe para residentes",
  "/admin/reservaciones": "Reservaciones",
  "/admin/rondas": "Rondas",
  "/admin/servicios": "Programa",
  "/admin/soporte": "Soporte",
  "/admin/tags": "Tags de acceso",
  "/admin/uso": "Uso de la aplicación",
  "/admin/usuarios": "Usuarios",
  "/admin/visitas": "Visitas",

  "/vigilante": "Inicio",
  "/vigilante/bitacora": "Bitácora",
  "/vigilante/bloqueadas": "Casas con restricción",
  "/vigilante/cuenta": "Cuenta",
  "/vigilante/incidencias": "Incidencias",
  "/vigilante/interfon": "Interfón",
  "/vigilante/interfon/llamada/:x": "Llamada a una casa",
  "/vigilante/interfon/mensajes/:x": "Mensajes con una casa",
  "/vigilante/notificaciones": "Notificaciones",
  "/vigilante/paquetes": "Paquetes",
  "/vigilante/paquetes-esperados": "Paquetes esperados",
  "/vigilante/proveedores": "Proveedores",
  "/vigilante/proveedores/nuevo": "Nuevo proveedor",
  "/vigilante/ronda": "Ronda",
  "/vigilante/salidas": "Salidas",
  "/vigilante/sin-qr": "Visita sin QR",
  "/vigilante/validar": "Validar un pase",
  "/vigilante/visitas": "Visitas",

  "/contador": "Contador: inicio",
  "/contador/cartera": "Contador: recuperación de cartera",
  "/contador/cartera/anual": "Contador: recuperación de cartera anual",
  "/contador/estado-cuenta": "Contador: estado de cuenta bancario",
  "/admin/reportes/estado-cuenta": "Estado de cuenta bancario",
  "/contador/cobranza": "Contador: cobranza",
  "/contador/finanzas": "Contador: finanzas",
  "/contador/gastos": "Contador: gastos",
  "/contador/programa": "Contador: programa",
  "/proveedor": "Proveedor: inicio",
  "/proveedor/cuenta": "Proveedor: cuenta",
  "/proveedor/historial": "Proveedor: historial",
  "/proveedor/notificaciones": "Proveedor: notificaciones",
  "/proveedor/ordenes": "Proveedor: órdenes",
};

/** Clave de la lista que corresponde a una dirección, o null si no está. Lo que devuelve es siempre un texto de la lista. */
export function pantallaDeRuta(ruta: string): string | null {
  if (Object.hasOwn(PANTALLAS, ruta)) return ruta;
  const partes = ruta.split("/");
  return (
    Object.keys(PANTALLAS).find((clave) => {
      const p = clave.split("/");
      return clave.includes(":x") && p.length === partes.length && p.every((x, i) => (x === ":x" ? partes[i] !== "" : x === partes[i]));
    }) ?? null
  );
}

const GUARDADO = "uso:aparato";

/**
 * Identificador al azar de este aparato, para contar aparatos y no personas. Cambia cada mes y no se guarda en la base de
 * Condomia: no hay forma de saber de quién es. Null si el navegador no deja guardar (entonces no se registra nada).
 */
export function aparatoDelMes(guardar: Pick<Storage, "getItem" | "setItem">, mes = hoyISO().slice(0, 7), azar: () => string = () => crypto.randomUUID()): string | null {
  try {
    const [m, id] = (guardar.getItem(GUARDADO) ?? "").split("|");
    if (m === mes && id) return id;
    const nuevo = azar();
    guardar.setItem(GUARDADO, `${mes}|${nuevo}`);
    return nuevo;
  } catch {
    return null;
  }
}
