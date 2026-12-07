"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rutaValida } from "@/lib/fotos";
import { leerFiscales, leerProveedor, type DatosFiscales } from "@/lib/proveedores";

const RUTA = "/admin/proveedores";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

const DOCUMENTOS = ["constancia_fiscal", "opinion_cumplimiento", "caratula_bancaria"] as const;

/** Guarda los datos fiscales y bancarios. Un documento solo se reemplaza si se subió uno nuevo. */
async function guardarFiscales(supabase: SupabaseClient, condominioId: string, proveedorId: string, datos: DatosFiscales, formData: FormData) {
  const documentos: Record<string, string> = {};
  for (const k of DOCUMENTOS) {
    const ruta = rutaValida(String(formData.get(k) ?? ""), condominioId);
    if (ruta) documentos[k] = ruta;
  }
  const { error } = await supabase
    .from("proveedores_fiscales")
    .upsert({ proveedor_id: proveedorId, condominio_id: condominioId, ...datos, ...documentos, actualizado_en: new Date().toISOString() }, { onConflict: "proveedor_id" });
  return !error;
}

export async function crearProveedor(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const d = leerProveedor(formData);
  if ("error" in d) aviso("error", d.error);
  const fiscales = leerFiscales(formData);
  if ("error" in fiscales) aviso("error", fiscales.error);
  const { data, error } = await supabase
    .from("proveedores_autorizados")
    .insert({ condominio_id: condominioId, ...(d as object), estado: "autorizado", registrado_por: user.id, aprobado_por: user.id, aprobado_en: new Date().toISOString() })
    .select("id")
    .single();
  revalidatePath(RUTA);
  if (error || !data) aviso("error", "No se pudo dar de alta al proveedor.");
  if (!(await guardarFiscales(supabase, condominioId, data!.id, fiscales as DatosFiscales, formData)))
    aviso("error", "El proveedor quedó autorizado, pero no se guardaron sus datos fiscales y bancarios. Ábrelo en Editar y vuelve a guardarlos.");
  aviso("ok", "Proveedor autorizado.");
}

export async function actualizarProveedor(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const d = leerProveedor(formData);
  if ("error" in d) aviso("error", d.error);
  const fiscales = leerFiscales(formData);
  if ("error" in fiscales) aviso("error", fiscales.error);
  const { data, error } = await supabase.from("proveedores_autorizados").update(d as object).eq("id", id).eq("condominio_id", condominioId).select("id");
  revalidatePath(RUTA);
  if (error || !data?.length) aviso("error", "No se pudo guardar.");
  if (!(await guardarFiscales(supabase, condominioId, id, fiscales as DatosFiscales, formData))) aviso("error", "Se guardó el proveedor, pero no sus datos fiscales y bancarios. Inténtalo de nuevo.");
  aviso("ok", "Proveedor actualizado.");
}

export async function cambiarEstadoProveedor(id: string, estado: "autorizado" | "suspendido") {
  const { supabase, user, condominioId } = await contextoAdmin();
  const cambios = estado === "autorizado" ? { estado, aprobado_por: user.id, aprobado_en: new Date().toISOString() } : { estado };
  await supabase.from("proveedores_autorizados").update(cambios).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", estado === "autorizado" ? "Proveedor autorizado." : "Proveedor suspendido: ya no podrá entrar.");
}

export async function eliminarProveedor(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("proveedores_autorizados").delete().eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Proveedor eliminado del catálogo.");
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Código del QR de un proveedor: empieza con P y no se confunde con los pases de visita (6 caracteres). */
const nuevoCodigo = () => "P" + Array.from({ length: 9 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

/** Asigna (o renueva) el QR de acceso de un proveedor autorizado y lo liga a su usuario de la app, para que lo vea en su Inicio. */
export async function asignarQrProveedor(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const usuario = String(formData.get("user_id") ?? "").trim() || null;
  if (usuario) {
    const { data: ins } = await supabase.from("inscripciones").select("id").eq("condominio_id", condominioId).eq("user_id", usuario).eq("rol", "proveedor").eq("estado", "activo").maybeSingle();
    if (!ins) aviso("error", "Ese usuario no tiene el rol de proveedor activo en este condominio.");
  }
  const { data, error } = await supabase.from("proveedores_autorizados").update({ user_id: usuario, codigo_qr: nuevoCodigo() }).eq("id", id).eq("condominio_id", condominioId).select("id");
  revalidatePath(RUTA);
  if (error?.code === "23505") aviso("error", "Ese usuario ya tiene un QR asignado en otro proveedor del catálogo.");
  if (error || !data?.length) aviso("error", "No se pudo asignar el QR.");
  aviso("ok", usuario ? "QR asignado. El proveedor ya lo ve en su Inicio." : "QR generado. Imprímelo o compártelo con el proveedor.");
}

export async function quitarQrProveedor(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("proveedores_autorizados").update({ user_id: null, codigo_qr: null }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo quitar el QR.");
  aviso("ok", "QR retirado: ya no sirve para entrar.");
}
