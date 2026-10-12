"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/unidades/directorio";
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

function leer(formData: FormData) {
  const correo = texto(formData, "correo").toLowerCase();
  return {
    unidad: texto(formData, "unidad"),
    nombre: texto(formData, "nombre"),
    tipo: texto(formData, "tipo") === "residente" ? "residente" : "propietario",
    correo: correo || null,
    telefono: texto(formData, "telefono") || null,
    celular: texto(formData, "celular") || null,
    verificado: formData.get("verificado") === "on",
  };
}

const valido = (c: ReturnType<typeof leer>) => c.unidad.length > 0 && c.nombre.length >= 2 && (!c.correo || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.correo));

export async function crearContacto(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const c = leer(formData);
  if (!valido(c)) aviso("error", "Revisa la unidad, el nombre y el correo.");
  const { error } = await supabase.from("contactos_unidad").insert({ condominio_id: condominioId, ...c });
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo agregar el contacto.");
  aviso("ok", "Contacto agregado.");
}

export async function actualizarContacto(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const c = leer(formData);
  if (!valido(c)) aviso("error", "Revisa la unidad, el nombre y el correo.");
  const { error } = await supabase.from("contactos_unidad").update(c).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo guardar el contacto.");
  aviso("ok", "Contacto actualizado.");
}

export async function eliminarContacto(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("contactos_unidad").delete().eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo eliminar el contacto.");
  aviso("ok", "Contacto eliminado.");
}
