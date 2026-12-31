/** Lo que comparten las pantallas de Asambleas: quién cuenta como presente y cómo se nombra a cada quien en la videoconferencia. */

export type Asistencia = { unidad: string; asistente?: string | null; presencial: boolean; conectada_en?: string | null };

/**
 * Casas que cuentan para el quórum. En una Asamblea con videoconferencia, confirmar desde la app no basta: cuenta la casa que se
 * registró en persona, la que entró al video y la que votó. En las demás Asambleas, como siempre, cuenta toda casa que confirmó.
 */
export const presentesDe = <T extends Asistencia>(asistencia: T[] | null | undefined, video: boolean): T[] =>
  (asistencia ?? [])
    .filter((x) => !video || x.presencial || !!x.conectada_en)
    .sort((x, y) => x.unidad.localeCompare(y.unidad, "es", { numeric: true }));

/** Porcentaje de casas presentes, con un decimal. */
export const porcentaje = (presentes: number, total: number) => (total ? Math.round((presentes / total) * 1000) / 10 : 0);

export const VOTO: Record<string, string> = { favor: "A favor", contra: "En contra", abstencion: "Abstención" };

/**
 * Nombre de una persona en la videoconferencia. Sale de su identidad, que firma el servidor («mesa-…» o «casa-104-…»): nadie puede
 * cambiarse el nombre. A los vecinos se les muestra el número de casa, no el nombre de la persona.
 */
export function etiquetaDe(identidad: string): string {
  const casa = /^casa-(.+)-[0-9a-f]{8}$/.exec(identidad)?.[1];
  return casa ? `Casa ${casa}` : identidad.startsWith("mesa-") ? "Administración" : "Participante";
}
