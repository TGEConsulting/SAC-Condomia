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
