export const CONTACTO = {
  correo: "tge.consulting@outlook.com",
  whatsappVisible: "442 445 1362",
  whatsappUrl: "https://wa.me/524424451362",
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
  { clave: "Comité", texto: "Aprueba gastos, consulta indicadores financieros y lanza encuestas.", tarjeta: "Gastos por aprobar" },
];

export const PASOS = [
  ["Registro", "Damos de alta tu condominio y sus unidades."],
  ["Invitaciones", "Cada persona entra con un código de un solo uso."],
  ["Configuración", "Activas los módulos y las reglas de cobranza."],
  ["Operación", "Tu equipo y tus residentes empiezan a usar la plataforma."],
];
