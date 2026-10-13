"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { leerProveedor } from "@/lib/proveedores";

const RUTA = "/admin/proveedores";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

export async function crearProveedor(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const d = leerProveedor(formData);
  if ("error" in d) aviso("error", d.error);
  const { error } = await supabase.from("proveedores_autorizados").insert({ condominio_id: condominioId, ...(d as object), estado: "autorizado", registrado_por: user.id, aprobado_por: user.id, aprobado_en: new Date().toISOString() });
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo dar de alta al proveedor.");
  aviso("ok", "Proveedor autorizado.");
}

export async function actualizarProveedor(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const d = leerProveedor(formData);
  if ("error" in d) aviso("error", d.error);
  const { error } = await supabase.from("proveedores_autorizados").update(d as object).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo guardar.");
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
