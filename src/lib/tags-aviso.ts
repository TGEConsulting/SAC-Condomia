/** Tags nuevos que el residente agrega a su aviso de pago. El precio lo pone la base (cobranza_reglas); nulo: ese tag no se ofrece. */
export type PreciosTag = { peatonal: number | null; vehicular: number | null };
export type TagsPedidos = { peatonal: number; vehicular: number };

/** Cuántos de cada tipo ofrece el formulario del residente (la base acepta hasta 10). */
export const MAX_TAGS = 5;
export const CLASES_TAG = ["peatonal", "vehicular"] as const;
export const CAMPO_TAG = { peatonal: "tags_peatonales", vehicular: "tags_vehiculares" } as const;
export const NOMBRE_TAG = { peatonal: "Tag peatonal", vehicular: "Tag vehicular" } as const;

export const preciosDe = (fila: { peatonal?: unknown; vehicular?: unknown } | null | undefined): PreciosTag => ({
  peatonal: Number(fila?.peatonal) > 0 ? Number(fila?.peatonal) : null,
  vehicular: Number(fila?.vehicular) > 0 ? Number(fila?.vehicular) : null,
});

export const totalTags = (pedidos: TagsPedidos, precios: PreciosTag) =>
  Math.round(CLASES_TAG.reduce((s, c) => s + pedidos[c] * (precios[c] ?? 0), 0) * 100) / 100;

/** «1 tag peatonal y 2 tags vehiculares»; vacío si no hay ninguno. */
export const textoTags = ({ peatonal, vehicular }: TagsPedidos) =>
  [peatonal > 0 && `${peatonal} ${peatonal === 1 ? "tag peatonal" : "tags peatonales"}`, vehicular > 0 && `${vehicular} ${vehicular === 1 ? "tag vehicular" : "tags vehiculares"}`].filter(Boolean).join(" y ");

/** Lo pedido en una fila de avisos_pago. */
export const tagsDeAviso = (a: { tags_peatonales?: unknown; tags_vehiculares?: unknown }): TagsPedidos => ({ peatonal: Number(a.tags_peatonales) || 0, vehicular: Number(a.tags_vehiculares) || 0 });

/** Cantidades que llegan en un formulario: enteros de 0 a 10. */
export const tagsDeFormulario = (f: FormData): TagsPedidos => {
  const leer = (k: string) => Math.min(10, Math.max(0, Math.floor(Number(f.get(k))) || 0));
  return { peatonal: leer(CAMPO_TAG.peatonal), vehicular: leer(CAMPO_TAG.vehicular) };
};
