"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/configuracion";
const TIPOS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX = 1024 * 1024;

const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Firmas de archivo: no basta con confiar en el tipo que declara el navegador. */
function firmaValida(b: Uint8Array, tipo: string) {
  if (tipo === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (tipo === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
}

async function borrarAnterior(supabase: Awaited<ReturnType<typeof contextoAdmin>>["supabase"], condominioId: string) {
  const { data } = await supabase.from("condominios").select("logo_ruta").eq("id", condominioId).maybeSingle();
  if (data?.logo_ruta) await supabase.storage.from("logos").remove([data.logo_ruta]);
}

export async function subirLogo(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const archivo = formData.get("logo");
  if (!(archivo instanceof File) || archivo.size === 0) aviso("error", "Elige una imagen.");
  const f = archivo as File;
  const ext = TIPOS[f.type];
  if (!ext) aviso("error", "El logo debe ser PNG, JPG o WebP.");
  if (f.size > MAX) aviso("error", "El logo pesa más de 1 MB. Reduce su tamaño e inténtalo de nuevo.");
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!firmaValida(bytes, f.type)) aviso("error", "El archivo no es una imagen válida.");

  const ruta = `${condominioId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("logos").upload(ruta, bytes, { contentType: f.type, upsert: false });
  if (error) aviso("error", "No se pudo subir el logo.");
  await borrarAnterior(supabase, condominioId);
  const { error: e2 } = await supabase.rpc("guardar_logo", { p_condominio: condominioId, p_ruta: ruta });
  if (e2) {
    await supabase.storage.from("logos").remove([ruta]);
    aviso("error", "No se pudo guardar el logo.");
  }
  revalidatePath("/admin", "layout");
  aviso("ok", "Logo actualizado.");
}

export async function quitarLogo() {
  const { supabase, condominioId } = await contextoAdmin();
  await borrarAnterior(supabase, condominioId);
  await supabase.rpc("guardar_logo", { p_condominio: condominioId, p_ruta: null });
  revalidatePath("/admin", "layout");
  aviso("ok", "Logo eliminado.");
}
