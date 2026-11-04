import type { Estructura, Pregunta, Seccion } from "@/lib/cuestionarios";

export const TITULO_BOSQUE = "Construyamos el Futuro de Nuestro Condominio";

/** Cada proyecto tiene su propia sección con entre 3 y 5 preguntas (ver `validarSeccionesDeProyecto`). */
const PROYECTOS = [
  "Vialidades Seguras — Banquetas, avenidas y señalización renovadas",
  "Arbolado Inteligente — Control técnico de árboles y raíces",
  "Escudo Digital — Seguridad, cámaras, malla, accesos y apertura remota de portón",
  "Gran Entrada — Acceso principal, caseta y fachada",
  "Agua Bajo Control — Agua CEA como gasto fijo",
  "Alberca Renovada — Mejora integral de la alberca",
  "Zona de Alegría — Juegos infantiles seguros y renovados",
  "Terraza Verde — Roof garden techado, cómodo y atractivo",
  "Centro de Encuentros — Salón de usos múltiples (palapa) amueblado",
  "Energía Solar — Paneles solares para iluminación de áreas comunes y calefacción de la alberca",
  "Jardines que Ahorran — Riego eficiente y áreas verdes",
  "Luz que Cuida — Iluminación LED y mayor seguridad",
  "Basura Cero Conflictos — Contenedores, horarios y separación",
  "Condominio Conectado — App para reportes, pagos y avisos",
  "Red Hidráulica Nueva — Renovación del sistema hidráulico para evitar fugas",
];

const DETALLES = [
  "Reparación y renivelación de banquetas y guarniciones, repavimentación de avenidas, topes, pintura vial y señalización para peatones y control de velocidad.",
  "Diagnóstico técnico de los árboles, poda y retiro de ejemplares riesgosos y control de raíces para evitar banquetas levantadas y daños a casas y drenajes.",
  "Cámaras de videovigilancia, malla electrificada y control de accesos peatonal y vehicular (tags) reforzados, con monitoreo, y apertura remota del portón desde tu casa.",
  "Renovación del acceso principal: caseta, fachada, jardinería e iluminación, para una mejor imagen y control de entrada.",
  "El recibo de agua de la CEA se paga como gasto fijo dentro de la cuota, con presupuesto aprobado en asamblea, control de fugas y reporte mensual, en lugar de prorratear cada recibo.",
  "Mejora integral de la alberca: acabados, equipo de bombeo y filtración, seguridad y área de descanso.",
  "Juegos infantiles nuevos con piso seguro, sombra y programa de mantenimiento.",
  "Roof garden techado, cómodo y atractivo, con mobiliario y vegetación para convivir todo el año.",
  "Salón de usos múltiples (palapa) amueblado, con puertas corredizas, TV y sala.",
  "Paneles solares para la iluminación de las áreas comunes y para calentar la alberca, con ahorro frente al gas o la electricidad y agua templada más meses del año.",
  "Riego eficiente (programado o por goteo) y áreas verdes con plantas de bajo consumo de agua.",
  "Cambio a iluminación LED en calles y áreas comunes, con mayor cobertura nocturna y ahorro de energía.",
  "Contenedores adecuados con tapa, horarios definidos y separación de residuos para evitar que la basura quede fuera de las casas, los malos olores, las moscas y los animales que rompen las bolsas.",
  "Aplicación para reportes, pagos, avisos y reservaciones de los residentes.",
  "Renovación del sistema hidráulico del condominio (tuberías y conexiones) para evitar más fugas, ya que el actual es deficiente por el daño de las raíces de los árboles.",
];
const DETALLE_PROYECTO: Record<string, string> = Object.fromEntries(PROYECTOS.map((p, i) => [p, DETALLES[i]]));

const SI_NO = ["Sí", "No"];
const SI_TAL_NO = ["Sí", "Tal vez", "No"];
const FRECUENCIA = ["Nunca", "Ocasionalmente", "Frecuentemente", "Muy frecuentemente"];
const USO = ["Nunca", "Algunas veces al año", "Una vez al mes", "Una vez a la semana", "Casi todos los días"];

const sat = (id: string, texto: string): Pregunta => ({ id, texto, tipo: "escala", extremos: ["Muy insatisfecho", "Muy satisfecho"], obligatoria: true });
const unica = (id: string, texto: string, opciones: string[], otro = false, detalles?: Record<string, string>): Pregunta => ({ id, texto, tipo: "unica", opciones, otro, obligatoria: true, detalles });
const multiple = (id: string, texto: string, opciones: string[], max?: number, otro = false, detalles?: Record<string, string>): Pregunta => ({ id, texto, tipo: "multiple", opciones, max, otro, detalles });
const calif = (id: string, texto: string, filas: string[]): Pregunta => ({ id, texto, tipo: "tabla", filas, columnas: ["Calificación"], extremos: ["Muy malo", "Excelente"] });
const importancia = (id: string, texto: string): Pregunta => ({ id, texto, tipo: "escala", extremos: ["Nada importante", "Muy importante"], obligatoria: true });
const escala = (id: string, texto: string, extremos: [string, string]): Pregunta => ({ id, texto, tipo: "escala", extremos, obligatoria: true });

/** Sección dedicada a un proyecto: lleva su nombre y su descripción como introducción. */
const proyecto = (i: number, preguntas: Pregunta[]): Seccion => ({
  titulo: `Proyecto: ${PROYECTOS[i].split(" — ")[0]}`,
  instruccion: DETALLES[i],
  preguntas,
});

export const ESTRUCTURA_BOSQUE: Estructura = {
  minutos: 15,
  introduccion:
    "Su opinión es fundamental para definir las inversiones que protegerán el valor de su casa, mejorarán la seguridad y elevarán la calidad de vida de todas las familias. Esta encuesta identifica los proyectos de mejora e inversión más prioritarios para el condominio. Cada proyecto tiene su propia sección con pocas preguntas. Sus respuestas se analizan de forma confidencial y se presentan de manera agregada en la próxima asamblea.",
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

    // ---------- Una sección por proyecto (3 a 5 preguntas cada una) ----------
    proyecto(0, [
      sat("p9", "¿Qué tan satisfecho está con el estado actual de banquetas, avenidas, guarniciones y pavimento?"),
      sat("p11", "¿Qué tan satisfecho está con la señalización vial, topes, flechas y señales de velocidad?"),
      unica("p40", "¿Con qué frecuencia ha visto situaciones de riesgo vial (exceso de velocidad, peatones o niños cruzando sin protección)?", FRECUENCIA),
      unica("p12", "¿Qué mejora vial considera más urgente? Seleccione una.", ["Reparación de banquetas", "Repintado de señalización", "Nuevos topes o reductores de velocidad", "Mejor iluminación", "Señalización para peatones y niños", "Control de velocidad vehicular"], true),
    ]),
    proyecto(1, [
      unica("p10", "¿Con qué frecuencia ha observado banquetas levantadas, grietas o riesgo de tropiezo causado por raíces de árboles?", FRECUENCIA),
      sat("p41", "¿Qué tan satisfecho está con la poda y el mantenimiento actual de los árboles?"),
      unica("p42", "¿Ha tenido daños o riesgos por árboles o raíces en su casa o vehículo (bardas, drenaje, cocheras, ramas)?", ["Sí, con daños en mi propiedad", "Sí, hubo riesgo pero sin daños", "No", "No sé"]),
      importancia("p43", "¿Qué tan importante es contar con un diagnóstico técnico y un plan de manejo de los árboles?"),
    ]),
    proyecto(2, [
      {
        id: "p13",
        texto: "¿Qué tan seguro se siente dentro del condominio? Califique de 1 a 5.",
        tipo: "tabla",
        extremos: ["Nada seguro", "Muy seguro"],
        filas: ["Durante el día", "Durante la noche"],
        columnas: ["Seguridad"],
      },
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
      importancia("p44", "¿Qué tan importante sería poder abrir el portón de forma remota desde su casa?"),
    ]),
    proyecto(3, [
      sat("p45", "¿Qué tan satisfecho está con la imagen y el funcionamiento actual del acceso principal, la caseta y la fachada?"),
      unica("p46", "¿Qué aspecto del acceso principal considera más importante mejorar? Seleccione uno.", ["Imagen y fachada", "Funcionamiento de la caseta y control de entrada", "Iluminación y jardinería", "Fluidez vehicular (filas de entrada y salida)", "Seguridad de la caseta"], true),
      importancia("p47", "¿Qué tan importante es que el acceso principal mejore la imagen y el valor de las casas?"),
    ]),
    proyecto(4, [
      escala("p18", "Actualmente, el recibo de agua de la CEA se prorratea entre las casas. ¿Qué tan justo considera este esquema?", ["Muy injusto", "Muy justo"]),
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
    ]),
    proyecto(14, [
      unica("p70", "¿Con qué frecuencia ha observado o sufrido fugas de agua, baja presión o encharcamientos por tuberías dañadas (en su casa o en áreas comunes)?", FRECUENCIA),
      sat("p71", "¿Qué tan satisfecho está con la presión y el suministro de agua que recibe en su casa?"),
      unica("p72", "¿Considera que el sistema hidráulico actual está dañado por las raíces de los árboles?", ["Sí, claramente", "Posiblemente", "No", "No sé"]),
      importancia("p73", "¿Qué tan importante es renovar el sistema hidráulico para evitar más fugas?"),
      unica("p74", "¿Estaría de acuerdo en renovarlo por etapas (por zonas) para reducir costos y molestias?", ["Sí", "Tal vez, según costo", "No"]),
    ]),
    proyecto(5, [
      sat("p48", "¿Qué tan satisfecho está con el estado actual de la alberca (limpieza, acabados, equipo y seguridad)?"),
      multiple("p49", "¿Qué mejoras necesita más la alberca? Seleccione hasta 3.", [
        "Acabados y recubrimiento",
        "Bomba y filtración",
        "Seguridad (cercado y accesos)",
        "Área de descanso y sombra",
        "Baños y regaderas",
        "Iluminación",
      ], 3, true),
      unica("p50", "¿Con qué frecuencia usa la alberca su familia?", USO),
    ]),
    proyecto(6, [
      sat("p51", "¿Qué tan satisfecho está con los juegos infantiles actuales (estado y seguridad)?"),
      multiple("p52", "¿Qué necesitan más los juegos infantiles? Seleccione hasta 3.", [
        "Piso seguro",
        "Juegos nuevos",
        "Sombra",
        "Bancas y vigilancia para adultos",
        "Iluminación",
        "Mantenimiento y limpieza",
      ], 3, true),
      unica("p53", "¿Con qué frecuencia usan los juegos infantiles en su familia?", USO),
    ]),
    proyecto(7, [
      sat("p54", "¿Qué tan satisfecho está con el roof garden actual?"),
      multiple("p55", "¿Qué debe tener un roof garden techado, cómodo y atractivo? Seleccione hasta 3.", [
        "Techo o estructura que lo cubra",
        "Mobiliario cómodo",
        "Plantas y jardinería",
        "Iluminación",
        "Asadores o cocineta",
        "Sonido o pantalla",
      ], 3, true),
      unica("p56", "¿Con qué frecuencia usa el roof garden su familia?", USO),
    ]),
    proyecto(8, [
      sat("p57", "¿Qué tan satisfecho está con el salón de usos múltiples actual?"),
      multiple("p58", "¿Qué equipamiento valora más en el salón (palapa)? Seleccione hasta 3.", [
        "Mobiliario y sala",
        "Puertas corredizas",
        "TV",
        "Cocineta o barra",
        "Ventilación o aire acondicionado",
        "Baños",
      ], 3, true),
      unica("p59", "¿Con qué frecuencia usa o reserva el salón?", ["Nunca", "Una o dos veces al año", "Varias veces al año", "Una vez al mes o más"]),
    ]),
    proyecto(9, [
      importancia("p23", "¿Qué tan importante considera que la alberca tenga agua templada durante más meses del año?"),
      { ...importancia("p24", "¿Qué tan prioritario considera instalar paneles solares para la iluminación de áreas comunes y el calentamiento de la alberca?"), extremos: ["No prioritario", "Muy prioritario"] },
      multiple("p25", "¿Qué beneficio valora más de un sistema solar? Seleccione hasta 2.", [
        "Poder usar la alberca más meses al año",
        "Ahorro en gas o electricidad de la alberca",
        "Ahorro en la iluminación de áreas comunes",
        "Menor impacto ambiental",
        "Mayor atractivo del condominio al vender o rentar",
        "Menores costos de mantenimiento",
      ], 2),
      unica("p26", "¿Estaría dispuesto a apoyar una inversión extraordinaria para instalar paneles solares?", ["Sí", "No", "Tal vez, según costo y ahorro comprobable"]),
      multiple("p27", "¿Qué información necesitaría para aprobar este proyecto? Seleccione hasta 3.", [
        "Cotizaciones de al menos tres proveedores",
        "Dimensionamiento según el volumen de la alberca y la iluminación",
        "Ahorro estimado anual en pesos",
        "Tiempo estimado de recuperación de la inversión",
        "Garantía de equipos e instalación",
        "Impacto visual en techos o roof garden",
        "Plan de mantenimiento",
        "Comparativo contra calentador de gas o eléctrico",
      ], 3),
    ]),
    proyecto(10, [
      sat("p60", "¿Qué tan satisfecho está con el estado de los jardines y áreas verdes?"),
      unica("p61", "¿Con qué frecuencia ha observado desperdicio de agua en el riego (agua en banquetas, riego a mediodía, fugas)?", FRECUENCIA),
      importancia("p62", "¿Qué tan importante es reducir el consumo de agua en jardines con riego eficiente y plantas de bajo consumo?"),
    ]),
    proyecto(11, [
      sat("p63", "¿Qué tan satisfecho está con la iluminación nocturna actual de calles y áreas comunes?"),
      unica("p64", "¿Hay zonas oscuras o con luminarias fundidas que le preocupen?", ["Sí, varias", "Sí, algunas", "No", "No sé"]),
      importancia("p65", "¿Qué tan importante es cambiar a iluminación LED para ahorrar energía y mejorar la seguridad?"),
    ]),
    proyecto(12, [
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
      sat("p66", "¿Qué tan satisfecho está con la recolección de basura (frecuencia y puntualidad)?"),
      unica("p67", "¿Cómo prefiere que se maneje la basura? Seleccione una.", ["Contenedores comunes con tapa", "Recolección puerta por puerta en horario fijo", "Puntos de acopio por zona"], true),
      escala("p68", "¿Qué tan dispuesto estaría a separar residuos (orgánico y reciclable) si se instalan contenedores?", ["Nada dispuesto", "Muy dispuesto"]),
    ]),
    proyecto(13, [
      sat("p30", "¿Qué tan satisfecho está con la comunicación de la administración sobre mantenimientos, reglamentos, cuotas, incidencias y proyectos?"),
      sat("p31", "Cuando reporta un problema, ¿qué tan satisfecho está con la atención y el seguimiento recibido?"),
      unica("p32", "¿Qué canal prefiere para recibir avisos importantes? Seleccione uno.", ["Aplicación web administrativa", "WhatsApp oficial", "Correo electrónico", "Carteles físicos", "Asambleas"], true),
      unica("p69", "¿Usaría una aplicación para reportes, pagos, avisos y reservaciones?", SI_TAL_NO),
    ]),

    // ---------- Secciones generales ----------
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
            "Tags vehiculares",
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

/** Cada sección «Proyecto: …» debe tener entre 3 y 5 preguntas. Devuelve los problemas encontrados. */
export function validarSeccionesDeProyecto(e: Estructura): string[] {
  return e.secciones
    .filter((s) => s.titulo.startsWith("Proyecto: "))
    .filter((s) => s.preguntas.length < 3 || s.preguntas.length > 5)
    .map((s) => `${s.titulo}: ${s.preguntas.length} preguntas (debe tener de 3 a 5)`);
}
