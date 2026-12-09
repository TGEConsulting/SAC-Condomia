/**
 * Textos del sitio de Condomia, la empresa de administración de condominios que opera SAC Condomia.
 * Todo lo que aquí se promete debe poder cumplirse: antes de agregar cifras, clientes o testimonios, confirmarlos.
 */

export const SERVICIOS = [
  {
    icono: "finanzas",
    titulo: "Finanzas y cobranza",
    texto: "Llevamos las cuentas del condominio y cobramos las cuotas con reglas claras, iguales para todos.",
    puntos: ["Presupuesto anual y cuotas", "Cobranza con recordatorios y recargos", "Conciliación con el estado de cuenta del banco", "Informe mensual de ingresos y egresos"],
  },
  {
    icono: "mantenimiento",
    titulo: "Mantenimiento y proveedores",
    texto: "Programamos los servicios, pedimos cotizaciones y damos seguimiento hasta que el trabajo queda bien.",
    puntos: ["Programa de mantenimiento preventivo", "Órdenes de trabajo con costo y evidencia", "Atención de reportes de residentes", "Evaluación de proveedores"],
  },
  {
    icono: "seguridad",
    titulo: "Seguridad y accesos",
    texto: "Coordinamos a la vigilancia y dejamos registro de quién entra, quién sale y qué pasó en cada turno.",
    puntos: ["Visitas con pase QR", "Paquetería con aviso al residente", "Rondas y bitácora de vigilancia", "Control de tags y accesos"],
  },
  {
    icono: "asambleas",
    titulo: "Asambleas y reglamento",
    texto: "Preparamos las asambleas, registramos los acuerdos y aplicamos el reglamento sin distinciones.",
    puntos: ["Convocatorias, quórum y asistencia", "Votaciones y actas", "Aplicación del reglamento y multas", "Resguardo de documentos del condominio"],
  },
  {
    icono: "comunicacion",
    titulo: "Atención a residentes",
    texto: "Un solo canal oficial para avisos, dudas y reportes, en lugar de grupos de mensajes que nadie controla.",
    puntos: ["Comunicados con confirmación de lectura", "Encuestas a la comunidad", "Reservación de áreas comunes", "Seguimiento visible de cada reporte"],
  },
  {
    icono: "comite",
    titulo: "Acompañamiento al comité",
    texto: "El comité decide con información: ve los números, autoriza gastos y revisa el avance cuando quiere.",
    puntos: ["Panel de comité siempre disponible", "Gastos con autorización previa", "Fondo de reserva y proyectos por separado", "Entrega ordenada al cambiar de mesa directiva"],
  },
];

/** Compromisos que el condominio puede comprobar por su cuenta en la aplicación. */
export const COMPROMISOS = [
  { titulo: "Cada gasto con su comprobante", texto: "Ningún egreso aparece en el informe sin la factura o el recibo que lo respalda." },
  { titulo: "El saldo es el del banco", texto: "El saldo que reportamos se concilia con el estado de cuenta bancario, no con una hoja de cálculo." },
  { titulo: "Cada casa ve su estado de cuenta", texto: "Cargos, pagos, recargos y saldo a favor, con recibo foliado de cada pago." },
  { titulo: "Los reportes no se pierden", texto: "Toda incidencia queda registrada, con responsable y con su estado a la vista de quien la reportó." },
];

/** Secuencia real de arranque: por eso va numerada. */
export const PROCESO = [
  { titulo: "Diagnóstico", texto: "Revisamos con el comité las cuentas, los contratos, los adeudos y el estado de las instalaciones." },
  { titulo: "Propuesta", texto: "Entregamos por escrito los servicios, los honorarios y lo que haremos en los primeros meses." },
  { titulo: "Entrega-recepción", texto: "Recibimos saldos, documentos y pendientes de la administración anterior, y lo dejamos asentado." },
  { titulo: "Puesta en marcha", texto: "Damos de alta las casas, invitamos a los residentes a la aplicación y capacitamos a la vigilancia." },
  { titulo: "Informe mensual", texto: "Cada mes el comité y los propietarios consultan ingresos, egresos y saldos sin tener que pedirlos." },
];

export const PARA_QUIEN = [
  { titulo: "Comités y mesas directivas", texto: "Que quieren dejar de perseguir a su administrador para saber en qué se gastó el dinero." },
  { titulo: "Condominios que se administran solos", texto: "Vecinos que llevan las cuentas en su tiempo libre y necesitan orden sin perder el control." },
  { titulo: "Desarrolladoras e inmobiliarias", texto: "Que entregan un condominio nuevo y quieren arrancarlo con reglas y cuentas claras desde el primer día." },
];

export const PREGUNTAS = [
  {
    pregunta: "¿Cómo sé en qué se gasta el dinero del condominio?",
    respuesta: "El comité y los propietarios autorizados consultan en la aplicación los ingresos, los egresos con su comprobante y el saldo conciliado con el banco. No hace falta pedirnos el informe: está disponible todo el tiempo.",
  },
  {
    pregunta: "¿Cuánto cuesta la administración?",
    respuesta: "Depende del número de casas o departamentos y de los servicios que necesite el condominio. Después del diagnóstico entregamos una propuesta por escrito con los honorarios detallados.",
  },
  {
    pregunta: "¿Los residentes tienen que instalar algo?",
    respuesta: "No. SAC Condomia se abre desde el navegador del celular o la computadora y, si quieren, se agrega a la pantalla de inicio como cualquier aplicación. Cada persona entra con una invitación de un solo uso.",
  },
  {
    pregunta: "¿Qué pasa con la información si cambiamos de administrador?",
    respuesta: "La información es del condominio. Las cuentas, los documentos y el historial quedan a disposición del comité para entregarlos a quien siga.",
  },
  {
    pregunta: "Ya tenemos administrador. ¿Podemos usar solo la aplicación?",
    respuesta: "Sí. SAC Condomia también se contrata por separado para administradoras y condominios que quieren operar con la misma herramienta.",
  },
];

/** Informe de ejemplo que se muestra en la portada. Las cifras son ilustrativas y deben sumar. */
export const INFORME_EJEMPLO = {
  saldoInicial: 184320,
  ingresos: [
    ["Cuotas ordinarias", 186000],
    ["Fondo de reserva", 26400],
  ] as [string, number][],
  egresos: [
    ["Vigilancia", 78000],
    ["Jardinería y limpieza", 31500],
    ["Mantenimiento", 42450],
    ["Luz y agua de áreas comunes", 20000],
  ] as [string, number][],
};
