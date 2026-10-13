"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/documentos";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const TIPOS: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const CATEGORIAS = ["reglamento", "acta", "contrato", "informe", "otro"];
const MAX = 10 * 1024 * 1024;

function firmaValida(b: Uint8Array, tipo: string) {
  if (tipo === "application/pdf") return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  if (tipo === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (tipo === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
}

export async function subirDocumento(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const titulo = String(formData.get("titulo") ?? "").trim();
  const categoria = CATEGORIAS.includes(String(formData.get("categoria"))) ? String(formData.get("categoria")) : "otro";
  const archivo = formData.get("archivo");
  if (titulo.length < 3) aviso("error", "Escribe el nombre del documento.");
  if (!(archivo instanceof File) || archivo.size === 0) aviso("error", "Elige el archivo.");
  const f = archivo as File;
  const ext = TIPOS[f.type];
  if (!ext) aviso("error", "El documento debe ser PDF o imagen (PNG, JPG, WebP).");
  if (f.size > MAX) aviso("error", "El archivo pesa más de 10 MB.");
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!firmaValida(bytes, f.type)) aviso("error", "El archivo no es válido.");
  const ruta = `${condominioId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("documentos").upload(ruta, bytes, { contentType: f.type, upsert: false });
  if (error) aviso("error", "No se pudo subir el documento.");
  const { error: e2 } = await supabase.from("documentos").insert({ condominio_id: condominioId, titulo, categoria, ruta, visible_residentes: formData.get("visible") === "on", subido_por: user.id });
  if (e2) {
    await supabase.storage.from("documentos").remove([ruta]);
    aviso("error", "No se pudo guardar el documento.");
  }
  revalidatePath(RUTA);
  aviso("ok", "Documento subido.");
}

export async function alternarVisible(id: string, visible: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("documentos").update({ visible_residentes: visible }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", visible ? "Ahora lo ven los residentes." : "Ahora solo lo ve la administración.");
}

export async function eliminarDocumento(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("documentos").select("ruta").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (data?.ruta) await supabase.storage.from("documentos").remove([data.ruta]);
  await supabase.from("documentos").delete().eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Documento eliminado.");
}
