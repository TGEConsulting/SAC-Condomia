import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "evidencias";

/** La ruta debe vivir en la carpeta del condominio activo y no escapar de ella. */
export function rutaValida(ruta: string, condominioId: string): string | null {
  const limpia = ruta.trim();
  if (!limpia || limpia.includes("..") || !limpia.startsWith(`${condominioId}/`)) return null;
  return limpia;
}

/** Enlaces temporales (1 h). Solo funcionan para quien ya puede ver la fila que referencia el archivo. */
export async function urlsFirmadas(
  supabase: SupabaseClient,
  rutas: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unicas = [...new Set(rutas.filter((r): r is string => !!r))];
  const mapa = new Map<string, string>();
  if (!unicas.length) return mapa;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(unicas, 3600);
  data?.forEach((d) => {
    if (d.path && d.signedUrl) mapa.set(d.path, d.signedUrl);
  });
  return mapa;
}

/** Enlace público de la imagen de un comunicado (bucket público: los correos necesitan una dirección que no caduque). */
export function urlImagenComunicado(ruta: string | null | undefined): string | null {
  if (!ruta) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/comunicados/${ruta.split("/").map(encodeURIComponent).join("/")}`;
}
