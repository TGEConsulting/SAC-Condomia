import type { Estructura, Pregunta } from "@/lib/cuestionarios";

export const TITULO_BOSQUE = "Construyamos el Futuro de Nuestro Condominio";

const PROYECTOS = [
  "Vialidades Seguras — Banquetas, avenidas y señalización renovadas",
  "Arbolado Inteligente — Control técnico de árboles y raíces",
  "Escudo Digital — Seguridad, cámaras, malla, accesos y apertura remota de portón",
  "Gran Entrada — Acceso principal, caseta y fachada",
  "Agua Bajo Control — Agua CEA como gasto fijo",
  "Alberca Renovada — Mejora integral de la alberca",
  "Alberca Solar — Calefacción solar para la alberca",
  "Zona de Alegría — Juegos infantiles seguros y renovados",
  "Terraza Verde — Roof garden techado, cómodo y atractivo",
  "Centro de Encuentros — Salón de usos múltiples (palapa) amueblado",
  "Energía Compartida — Paneles solares para iluminación y calentamiento de alberca",
  "Jardines que Ahorran — Riego eficiente y áreas verdes",
  "Luz que Cuida — Iluminación LED y mayor seguridad",
  "Basura Cero Conflictos — Contenedores, horarios y separación",
  "Condominio Conectado — App para reportes, pagos y avisos",
];

const DETALLE_PROYECTO: Record<string, string> = {
  [PROYECTOS[0]]: "Reparación y renivelación de banquetas y guarniciones, repavimentación de avenidas, topes, pintura vial y señalización para peatones y control de velocidad.",
  [PROYECTOS[1]]: "Diagnóstico técnico de los árboles, poda y retiro de ejemplares riesgosos y control de raíces para evitar banquetas levantadas y daños a casas y drenajes.",
  [PROYECTOS[2]]: "Cámaras de videovigilancia, malla electrificada y control de accesos peatonal y vehicular (tags) reforzados, con monitoreo, y apertura remota del portón desde tu casa.",
  [PROYECTOS[3]]: "Renovación del acceso principal: caseta, fachada, jardinería e iluminación, para una mejor imagen y control de entrada.",
  [PROYECTOS[4]]: "El recibo de agua de la CEA se paga como gasto fijo dentro de la cuota, con presupuesto aprobado en asamblea, control de fugas y reporte mensual, en lugar de prorratear cada recibo.",
  [PROYECTOS[5]]: "Mejora integral de la alberca: acabados, equipo de bombeo y filtración, seguridad y área de descanso.",
  [PROYECTOS[6]]: "Calefacción solar para que la alberca esté templada más meses del año, con ahorro frente al gas o la electricidad.",
  [PROYECTOS[7]]: "Juegos infantiles nuevos con piso seguro, sombra y programa de mantenimiento.",
  [PROYECTOS[8]]: "Roof garden techado, cómodo y atractivo, con mobiliario y vegetación para convivir todo el año.",
  [PROYECTOS[9]]: "Salón de usos múltiples (palapa) amueblado, con puertas corredizas, TV y sala.",
  [PROYECTOS[10]]: "Paneles solares para la iluminación de las áreas comunes y el calentamiento de la alberca.",
  [PROYECTOS[11]]: "Riego eficiente (programado o por goteo) y áreas verdes con plantas de bajo consumo de agua.",
  [PROYECTOS[12]]: "Cambio a iluminación LED en calles y áreas comunes, con mayor cobertura nocturna y ahorro de energía.",
  [PROYECTOS[13]]: "Contenedores adecuados con tapa, horarios definidos y separación de residuos para evitar que la basura quede fuera de las casas, los malos olores, las moscas y los animales que rompen las bolsas.",
  [PROYECTOS[14]]: "Aplicación para reportes, pagos, avisos y reservaciones de los residentes.",
};

const SI_NO = ["Sí", "No"];
const sat = (id: string, texto: string): Pregunta => ({ id, texto, tipo: "escala", extremos: ["Muy insatisfecho", "Muy satisfecho"], obligatoria: true });
const unica = (id: string, texto: string, opciones: string[], otro = false, detalles?: Record<string, string>): Pregunta => ({ id, texto, tipo: "unica", opciones, otro, obligatoria: true, detalles });
const multiple = (id: string, texto: string, opciones: string[], max?: number, otro = false, detalles?: Record<string, string>): Pregunta => ({ id, texto, tipo: "multiple", opciones, max, otro, detalles });
const calif = (id: string, texto: string, filas: string[]): Pregunta => ({ id, texto, tipo: "tabla", filas, columnas: ["Calificación"], extremos: ["Muy malo", "Excelente"] });
const importancia = (id: string, texto: string): Pregunta => ({ id, texto, tipo: "escala", extremos: ["Nada importante", "Muy importante"], obligatoria: true });

export const ESTRUCTURA_BOSQUE: Estructura = {
  introduccion:
    "Su opinión es fundamental para definir las inversiones que protegerán el valor de su casa, mejorarán la seguridad y elevarán la calidad de vida de todas las familias. Esta encuesta identifica los proyectos de mejora e inversión más prioritarios para el condominio. Sus respuestas se analizan de forma confidencial y se presentan de manera agregada en la próxima asamblea. Tiempo estimado: 7 minutos.",
  escala: "1 = Muy insatisfecho / Nada importante · 2 = Insatisfecho / Poco importante · 3 = Regular · 4 = Satisfecho / Bastante importante · 5 = Muy satisfecho / Muy importante",
  aviso:
    "La información proporcionada será utilizada exclusivamente para identificar prioridades de mejora, planear proyectos de inversión y dar seguimiento a las necesidades de la comunidad. Los resultados se presentarán de forma agregada, sin identificar respuestas individuales.",
  cierre: "¡Gracias por participar! Su opinión ayuda a construir un condominio más seguro, eficiente, atractivo y con mayor plusvalía.",
  secciones: [
    {
      titulo: "Datos generales",
      preguntas: [
        { id: "p1", texto: "Número de casa", tipo: "texto", obligatoria: true },
        unica("p2", "¿Cuántas personas viven en su casa?", ["1", "2", "3", "4", "5 o más"]),
        unica("p3", "¿En su hogar hay niños, adultos mayores o personas con movilidad reducida?", SI_NO),
        multiple("p4", "¿Utiliza actualmente alguna de estas áreas? Seleccione todas las que apliquen.", ["Alberca", "Juegos infantiles", "Salón de usos múltiples (palapa)", "Roof garden", "Ninguna"]),
      ],
    },
    {
      titulo: "Evaluación de proyectos",
      instruccion: "Califique cada proyecto del 1 al 5 en cada aspecto: 1 = Nada, 5 = Mucho (en «Es prioritario»: 1 = Nada prioritario, 5 = Muy prioritario). Puede dejar en blanco los que no quiera evaluar.",
      preguntas: [
        {
          id: "p_eval",
          texto: "Evaluación de proyectos",
          tipo: "tabla",
          sinNumero: true,
          extremos: ["Nada", "Mucho"],
          detalles: DETALLE_PROYECTO,
          filas: PROYECTOS,
          columnas: ["Mejoraría la seguridad", "Mejoraría la imagen", "Mejoraría su calidad de vida", "Aumentaría el valor de su casa", "Es prioritario"],
        },
      ],
    },
    {
      titulo: "Vialidades y arbolado",
      preguntas: [
        sat("p9", "¿Qué tan satisfecho está con el estado actual de banquetas, avenidas, guarniciones y pavimento?"),
        unica("p10", "¿Con qué frecuencia ha observado banquetas levantadas, grietas o riesgo de tropiezo causado por raíces de árboles?", ["Nunca", "Ocasionalmente", "Frecuentemente", "Muy frecuentemente"]),
        sat("p11", "¿Qué tan satisfecho está con la señalización vial, topes, flechas y señales de velocidad?"),
        unica("p12", "¿Qué mejora vial considera más urgente? Seleccione una.", ["Reparación de banquetas", "Repintado de señalización", "Nuevos topes o reductores de velocidad", "Mejor iluminación", "Señalización para peatones y niños", "Control de velocidad vehicular"], true),
      ],
    },
    {
      titulo: "Seguridad y accesos",
      preguntas: [
        { ...sat("p13", "¿Qué tan seguro se siente dentro del condominio durante el día?"), extremos: ["Nada seguro", "Muy seguro"] },
        { ...sat("p14", "¿Qué tan seguro se siente dentro del condominio durante la noche?"), extremos: ["Nada seguro", "Muy seguro"] },
        calif("p15", "Califique los siguientes servicios del 1 al 5", [
          "Vigilancia y presencia de guardias",
          "Tiempo de respuesta ante incidentes",
          "Tags peatonales",
          "Tags vehiculares",
          "Malla electrificada",
          "Control de visitantes",
          "Aplicación web administrativa",
          "Iluminación nocturna",
        ]),
        unica("p16", "¿Ha tenido problemas con tags, acceso vehicular, acceso peatonal o registro de visitantes en los últimos 6 meses?", SI_NO),
        { id: "p17", texto: "Si respondió «Sí», describa brevemente el problema", tipo: "texto" },
      ],
    },
    {
      titulo: "Agua y facturación",
      preguntas: [
        { ...sat("p18", "Actualmente, el recibo de agua de la CEA se prorratea entre las casas. ¿Qué tan justo considera este esquema?"), extremos: ["Muy injusto", "Muy justo"] },
        unica("p19", "¿Prefiere que el costo del agua se maneje como gasto fijo dentro de la cuota mensual del condominio?", ["Sí", "No", "Tal vez, con condiciones"]),
        multiple("p20", "Si el agua se integra a la cuota, ¿qué debe incluir ese gasto fijo? Seleccione todos los que apliquen.", [
          "Consumo doméstico de las 95 casas",
          "Agua de alberca",
          "Riego de jardines y áreas verdes",
          "Limpieza de áreas comunes",
          "Caseta y vigilancia",
          "Fugas o pérdidas técnicas",
          "Reserva para variaciones tarifarias",
          "Solo áreas comunes; el consumo de cada casa por separado",
        ]),
        unica("p21", "¿Estaría de acuerdo en que la cuota mensual aumente temporalmente para incluir el agua, siempre que se elimine o reduzca el cobro separado por prorrateo?", ["Sí", "No", "Tal vez"]),
        multiple("p22", "¿Qué control considera indispensable antes de aprobar este cambio? Seleccione hasta 3.", [
          "Presupuesto anual de agua aprobado en asamblea",
          "Reporte mensual de consumo y facturación CEA",
          "Detección y reparación de fugas",
          "Regla para excedentes o ahorros",
          "Auditoría anual del gasto de agua",
          "Comparativo contra consumo histórico",
          "Comunicación clara de la nueva cuota",
          "Revisión del reglamento interno",
        ], 3),
      ],
    },
    {
      titulo: "Alberca y calefacción solar",
      preguntas: [
        importancia("p23", "¿Qué tan importante considera que la alberca tenga agua templada durante más meses del año?"),
        { ...importancia("p24", "¿Qué tan prioritario considera instalar calefacción solar para la alberca?"), extremos: ["No prioritario", "Muy prioritario"] },
        multiple("p25", "¿Qué beneficio valora más de un sistema solar para la alberca? Seleccione hasta 2.", [
          "Poder usar la alberca más meses al año",
          "Ahorro en gas o electricidad",
          "Menor impacto ambiental",
          "Mayor atractivo del condominio al vender o rentar",
          "Menores costos de mantenimiento",
          "Uso más confortable para niños y adultos mayores",
        ], 2),
        unica("p26", "¿Estaría dispuesto a apoyar una inversión extraordinaria para instalar calefacción solar en la alberca?", ["Sí", "No", "Tal vez, según costo y ahorro comprobable"]),
        multiple("p27", "¿Qué información necesitaría para aprobar este proyecto? Seleccione hasta 3.", [
          "Cotizaciones de al menos tres proveedores",
          "Dimensionamiento según el volumen de la alberca",
          "Ahorro estimado anual en pesos",
          "Tiempo estimado de recuperación de la inversión",
          "Garantía de equipos e instalación",
          "Impacto visual en techos o roof garden",
          "Plan de mantenimiento",
          "Comparativo contra calentador de gas o eléctrico",
        ], 3),
      ],
    },
    {
      titulo: "Áreas comunes y servicios",
      preguntas: [
        calif("p28", "Califique la limpieza, mantenimiento y funcionamiento del 1 al 5", [
          "Alberca",
          "Juegos infantiles",
          "Salón de usos múltiples (palapa)",
          "Roof garden",
          "Jardines y áreas verdes",
          "Calles, banquetas y estacionamientos",
          "Contenedores o puntos de basura",
          "Limpieza general del condominio",
          "Recolección de basura",
        ]),
        multiple("p29", "¿Cuáles son los principales problemas que ha observado relacionados con la basura? Seleccione hasta 3.", [
          "Basura que se deja fuera de las casas",
          "Malos olores",
          "Moscas y otras plagas",
          "Animales sueltos que rompen las bolsas",
          "Contenedores insuficientes",
          "Contenedores sucios o malolientes",
          "Basura sacada fuera de horario",
          "Mala separación de residuos",
          "Recolección tardía",
          "No he tenido problemas",
        ], 3, true),
      ],
    },
    {
      titulo: "Administración y comunicación",
      preguntas: [
        sat("p30", "¿Qué tan satisfecho está con la comunicación de la administración sobre mantenimientos, reglamentos, cuotas, incidencias y proyectos?"),
        sat("p31", "Cuando reporta un problema, ¿qué tan satisfecho está con la atención y el seguimiento recibido?"),
        unica("p32", "¿Qué canal prefiere para recibir avisos importantes? Seleccione uno.", ["Aplicación web administrativa", "WhatsApp oficial", "Correo electrónico", "Carteles físicos", "Asambleas"], true),
      ],
    },
    {
      titulo: "Prioridades de inversión",
      preguntas: [
        multiple("p5", "Si el condominio pudiera invertir durante el próximo año, ¿cuáles serían los tres proyectos que más aumentarían el valor de su casa y mejorarían su calidad de vida? Seleccione máximo 3.", PROYECTOS, 3, true, DETALLE_PROYECTO),
        unica("p6", "¿Qué proyecto considera que más aumentaría el valor de su casa al venderla o rentarla? Seleccione uno.", PROYECTOS, true, DETALLE_PROYECTO),
        unica("p7", "¿Qué proyecto mejoraría más su día a día y el de su familia? Seleccione uno.", PROYECTOS, true, DETALLE_PROYECTO),
        unica("p8", "¿Qué proyecto considera más urgente, aunque no sea el más visible o atractivo? Seleccione uno.", PROYECTOS, true, DETALLE_PROYECTO),
      ],
    },
    {
      titulo: "Disposición a invertir",
      preguntas: [
        unica("p33", "¿Estaría dispuesto a participar en una cuota extraordinaria para ejecutar los proyectos más votados?", ["Sí", "No", "Tal vez, según costo y proyecto"]),
        unica("p34", "Si la cuota extraordinaria se pagara en mensualidades, ¿qué esquema le parecería más viable?", ["6 meses", "12 meses", "18 meses", "24 meses", "Pago único", "No participaría"]),
        unica("p35", "¿Qué monto mensual adicional máximo consideraría razonable para una mejora mayor?", ["Hasta $500 MXN", "Hasta $1,000 MXN", "Hasta $1,500 MXN", "Hasta $2,000 MXN", "Más de $2,000 MXN", "No aplicaría"]),
        multiple("p36", "¿Qué condición haría más aceptable una inversión extraordinaria? Seleccione hasta 2.", [
          "Cotizaciones competitivas y transparentes",
          "Ejecución por etapas",
          "Prioridad a seguridad",
          "Prioridad a banquetas y arbolado",
          "Prioridad a amenities",
          "Ahorro comprobable en luz o agua",
          "Garantía de obra",
          "Informe mensual de avance",
          "Asamblea para aprobar el presupuesto final",
        ], 2),
        {
          id: "p39",
          texto: "¿Estarías de acuerdo en restringir amenidades a casas con adeudo? Califica cada una de 1 a 5.",
          tipo: "tabla",
          extremos: ["Nada de acuerdo", "Totalmente de acuerdo"],
          columnas: ["De acuerdo"],
          filas: [
            "Alberca",
            "Salón de usos múltiples (palapa)",
            "Roof garden",
            "Reservaciones de esas áreas",
            "Tags vehiculares o de invitados, y pases QR para visitas",
            "Notificación de Vigilancia: visitas y paquetería",
            "Recolección de basura",
            "Jardinería",
            "Estados de cuenta bancarios",
          ],
        },
      ],
    },
    {
      titulo: "Comentarios finales",
      preguntas: [
        { id: "p37", texto: "¿Qué proyecto cree que daría el mayor beneficio a la comunidad?", tipo: "texto" },
        { id: "p38", texto: "¿Tiene alguna otra sugerencia para mejorar el condominio?", tipo: "texto" },
      ],
    },
  ],
};
