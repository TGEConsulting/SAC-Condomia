/**
 * Zonas de Querétaro que atiende Condomia. Cada una tiene su página para que quien busque
 * «administración de condominios en …» llegue directo. No poner cifras ni clientes sin confirmarlos.
 */
export const ZONAS = [
  {
    slug: "juriquilla",
    nombre: "Juriquilla",
    lugar: "al norte de la ciudad de Querétaro",
    texto: "Juriquilla reúne fraccionamientos cerrados, privadas y torres de departamentos, muchos con casa club, áreas verdes amplias y caseta de vigilancia. Son condominios donde el mantenimiento de las áreas comunes y el control de accesos pesan tanto como la cobranza.",
  },
  {
    slug: "zibata",
    nombre: "Zibatá",
    lugar: "en El Marqués, al nororiente de Querétaro",
    texto: "Zibatá es una comunidad planeada, formada por muchos condominios que conviven dentro de un mismo desarrollo. Cada uno tiene sus propias cuotas, su reglamento y su comité, y necesita llevar sus cuentas en orden desde que se entrega la primera casa.",
  },
  {
    slug: "el-refugio",
    nombre: "El Refugio",
    lugar: "al nororiente de la ciudad de Querétaro",
    texto: "El Refugio creció con privadas y condominios de casas y departamentos, la mayoría con acceso controlado y áreas comunes compartidas. Con tantas familias en cada privada, la comunicación con los residentes y el seguimiento de los reportes hacen la diferencia.",
  },
  {
    slug: "el-mirador",
    nombre: "El Mirador",
    lugar: "en El Marqués, al oriente de Querétaro",
    texto: "El Mirador agrupa privadas y condominios horizontales con caseta y áreas comunes. Son comunidades grandes, donde cobrar a tiempo y coordinar a la vigilancia requiere reglas claras e iguales para todos.",
  },
  {
    slug: "centro-sur",
    nombre: "Centro Sur",
    lugar: "al sur de la ciudad de Querétaro",
    texto: "Centro Sur concentra torres de departamentos y condominios verticales junto a oficinas y comercios. En un edificio, los elevadores, las bombas, la seguridad y los contratos de servicio exigen un programa de mantenimiento que no falle.",
  },
] as const;

export type Zona = (typeof ZONAS)[number];
export const rutaZona = (slug: string) => `/administracion-condominios/${slug}`;
