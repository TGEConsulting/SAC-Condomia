"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/usuarios";
const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Revoca el acceso de un usuario a este condominio (pierde el rol de inmediato; se puede reactivar). */
export async function revocarAcceso(id: string) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const { data: ins } = await supabase.from("inscripciones").select("user_id, rol, estado").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!ins) volver("error", "No se encontró el usuario.");
  if (ins!.user_id === user.id) volver("error", "No puedes revocar tu propio acceso.");
  if (ins!.rol === "administrador") {
    const { count } = await supabase.from("inscripciones").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("rol", "administrador").eq("estado", "activo");
    if ((count ?? 0) <= 1) volver("error", "Debe quedar al menos un administrador activo.");
  }
  const { error } = await supabase.from("inscripciones").update({ estado: "revocado" }).eq("id", id).eq("condominio_id", condominioId);
  if (error) volver("error", "No se pudo revocar el acceso.");
  revalidatePath(RUTA);
  volver("ok", "Acceso revocado. El usuario ya no puede entrar a este condominio.");
}

/** Devuelve el acceso a un usuario revocado. */
export async function reactivarAcceso(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("inscripciones").update({ estado: "activo" }).eq("id", id).eq("condominio_id", condominioId).eq("estado", "revocado");
  if (error) volver("error", "No se pudo reactivar el acceso.");
  revalidatePath(RUTA);
  volver("ok", "Acceso reactivado.");
}

/** Cancela una invitación que aún no se ha usado: el código deja de servir. */
export async function revocarInvitacion(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("invitaciones").delete().eq("id", id).eq("condominio_id", condominioId).is("usada_por", null);
  if (error) volver("error", "No se pudo cancelar la invitación.");
  revalidatePath(RUTA);
  volver("ok", "Invitación cancelada: el código ya no sirve.");
}
