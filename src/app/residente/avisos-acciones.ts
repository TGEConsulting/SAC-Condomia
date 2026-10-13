"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";

const RUTA = "/residente/perfil";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?aviso_${tipo}=${encodeURIComponent(mensaje)}`);
const TIPOS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf" };
const MAX = 4 * 1024 * 1024;

function firmaValida(b: Uint8Array, tipo: string) {
  if (tipo === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (tipo === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (tipo === "application/pdf") return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
}

/** El residente avisa que ya transfirió: monto, fecha, referencia y comprobante. La administración lo confirma y registra el pago. */
export async function avisarPago(formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) aviso("error", "Tu cuenta no tiene una unidad asignada.");
  const monto = Math.round(Number(String(formData.get("monto") ?? "").replace(/[$,\s]/g, "")) * 100) / 100;
  const fecha = String(formData.get("fecha") ?? "");
  const cuotaId = String(formData.get("cuota") ?? "") || null;
  const referencia = String(formData.get("referencia") ?? "").trim().slice(0, 80) || null;
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 300) || null;
  if (!(monto > 0) || monto > 1000000) aviso("error", "Escribe el monto que transferiste.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha)) || fecha > new Date().toISOString().slice(0, 10)) aviso("error", "Revisa la fecha de la transferencia.");

  let cuota: string | null = null;
  if (cuotaId) {
    const { data } = await supabase.from("cuotas").select("id").eq("id", cuotaId).eq("condominio_id", condominioId).eq("unidad", unidad ?? "").maybeSingle();
    cuota = data?.id ?? null;
  }

  let ruta: string | null = null;
  const archivo = formData.get("comprobante");
  if (archivo instanceof File && archivo.size > 0) {
    const ext = TIPOS[archivo.type];
    if (!ext) aviso("error", "El comprobante debe ser una imagen (PNG, JPG, WebP) o un PDF.");
    if (archivo.size > MAX) aviso("error", "El comprobante pesa más de 4 MB.");
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    if (!firmaValida(bytes, archivo.type)) aviso("error", "El archivo no es válido.");
    ruta = `${condominioId}/avisos/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("evidencias").upload(ruta, bytes, { contentType: archivo.type, upsert: false });
    if (error) aviso("error", "No se pudo subir el comprobante. Inténtalo de nuevo.");
  }

  const { error } = await supabase.from("avisos_pago").insert({ condominio_id: condominioId, unidad, user_id: user.id, cuota_id: cuota, monto, fecha, referencia, nota, comprobante: ruta });
  if (error) {
    if (ruta) await supabase.storage.from("evidencias").remove([ruta]);
    aviso("error", "No se pudo enviar el aviso.");
  }
  revalidatePath(RUTA);
  aviso("ok", "Aviso enviado. La administración lo revisará y registrará tu pago.");
}
