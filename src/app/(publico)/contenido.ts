export const CONTACTO = {
  correo: "tge.consulting@outlook.com",
  whatsappVisible: "442 445 1362",
  whatsappUrl: "https://wa.me/524424451362",
};

/**
 * Datos legales de TGE que se muestran en el aviso de privacidad y en los términos.
 * Mientras un campo esté vacío, el texto usa una redacción general sin ese dato.
 */
export const DATOS_LEGALES = {
  razonSocial: "EDGAR ANTONIO TORRES GUTIERREZ", // persona que opera el negocio «TGE Consulting»
  domicilio: "Sor Juana Inés de la Cruz 148, C.P. 76070, Querétaro, Qro.",
  responsableARCO: "EDGAR ANTONIO TORRES GUTIERREZ",
  jurisdiccion: "Querétaro, Qro., México",
};

/** Cifras originales del prototipo. Pendiente que TGE confirme que puede respaldarlas. */
export const CIFRAS = [
  { valor: "148", etiqueta: "unidades promedio por condominio" },
  { valor: "−60 %", etiqueta: "tiempo de registro de visitas" },
  { valor: "24/7", etiqueta: "operación de vigilancia" },
  { valor: "1 día", etiqueta: "para empezar a operar" },
];

/**
 * Testimonios reales de clientes, con su permiso. Mientras esté vacío, la sección no se muestra.
 * Formato: { texto: "…", autor: "Nombre, cargo, condominio" }
 */
export const TESTIMONIOS: { texto: string; autor: string }[] = [];

export const MODULOS = [
  "Control de visitas con QR",
  "Paquetería con aviso previo",
  "Incidencias con seguimiento",
  "Rondas de vigilancia",
  "Comunicados y confirmación de lectura",
  "Encuestas",
  "Reservaciones de áreas comunes",
  "Cobranza automatizada",
  "Usuarios, roles y unidades",
  "Panel de comité y gastos",
  "Órdenes para proveedores",
  "Bitácora y alerta SOS",
];

export const ROLES = [
  { clave: "Administradores", texto: "Un solo panel para visitas, cobranza, incidencias y comunicados de cada condominio.", tarjeta: "Morosidad del mes" },
  { clave: "Residentes", texto: "Avisa visitas con QR, sigue tus paquetes, reporta incidencias y revisa tu estado de cuenta.", tarjeta: "Tu visita ya ingresó" },
  { clave: "Vigilancia", texto: "Valida pases, registra paquetes, haz rondas y emite alertas desde el celular.", tarjeta: "Paquetes esperados" },
  { clave: "Comité", texto: "Consulta el reporte financiero del condominio y levanta incidencias desde su aplicación de residente.", tarjeta: "Reporte financiero" },
];

export const PASOS = [
  ["Registro", "Damos de alta tu condominio y sus unidades."],
  ["Invitaciones", "Cada persona entra con un código de un solo uso."],
  ["Configuración", "Activas los módulos y las reglas de cobranza."],
  ["Operación", "Tu equipo y tus residentes empiezan a usar la plataforma."],
];

/** Tarjetas de «Una plataforma. Todo lo que necesitas.» (solo lo que SAC Condomia ya hace). */
export const PLATAFORMA = [
  { icono: "comunicacion", color: "#0891b2", titulo: "Comunicación", texto: "Canal oficial para toda la comunidad. Sin grupos de WhatsApp ni avisos perdidos.", puntos: ["Comunicados con imagen y confirmación de lectura", "Encuestas y votaciones digitales", "Notificaciones push al teléfono", "Aviso por correo a todos con un clic"] },
  { icono: "finanzas", color: "#16a34a", titulo: "Control financiero", texto: "Las finanzas del condominio completas, con reportes automáticos.", puntos: ["Cuotas, ingresos y gastos por cuenta", "Recargos y recordatorios automáticos", "Conciliación con el estado de cuenta del banco", "Reporte mensual por correo"] },
  { icono: "seguridad", color: "#dc2626", titulo: "Seguridad y accesos", texto: "Bitácora digital de entradas y salidas, sin cuadernos.", puntos: ["Visitas con pase QR", "Paquetería con aviso previo", "Rondas de vigilancia y alerta SOS", "Registro de visitas y proveedores"] },
  { icono: "incidencias", color: "#d97706", titulo: "Incidencias y mantenimiento", texto: "Reportes de residentes con seguimiento hasta su cierre.", puntos: ["Fotos y comentarios en cada reporte", "Asignación a proveedores", "Órdenes de trabajo con costo y calificación", "Estado visible para el residente"] },
  { icono: "programa", color: "#0284c7", titulo: "Reservaciones y programa", texto: "Áreas comunes y actividades del condominio en un calendario.", puntos: ["Reservaciones con aprobación y límites por unidad", "Calendario de servicios, juntas y reparaciones", "Íconos de color por tipo de actividad", "Recordatorio automático el día anterior"] },
  { icono: "cobranza", color: "#65a30d", titulo: "Cobranza clara", texto: "Cada unidad con su saldo, su historial y su comprobante.", puntos: ["Aviso de pago con comprobante obligatorio", "Bloqueo automático de servicios por adeudo", "Recibos con folio", "Saldos a favor aplicables a cuotas"] },
  { icono: "asambleas", color: "#7c3aed", titulo: "Asambleas y documentos", texto: "Decisiones y reglamentos al alcance de todos los propietarios.", puntos: ["Convocatoria, quórum y asistencia", "Votaciones en línea y presenciales", "Reglamento y documentos del condominio", "Edición de la fecha y hora en cualquier momento"] },
  { icono: "privacidad", color: "#0d9488", titulo: "Privacidad y transparencia", texto: "Información sensible solo para quien debe verla.", puntos: ["Estado de cuenta por unidad", "Estados del banco solo a propietarios que firman el aviso", "Bitácora de auditoría de cambios", "Retención y borrado de datos por política"] },
  { icono: "movil", color: "#ea580c", titulo: "App en el celular", texto: "Se instala desde el navegador, sin pasar por una tienda de apps.", puntos: ["Una vista distinta para cada rol", "Barra inferior con lo más usado", "Modo claro y oscuro", "Residentes y administración siempre conectados"] },
];
