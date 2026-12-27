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

/** Marca o desmarca a un residente como miembro del comité: ve el reporte financiero (solo lectura) en su aplicación. */
export async function alternarComite(id: string, comite: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("inscripciones").update({ comite }).eq("id", id).eq("condominio_id", condominioId).eq("rol", "residente");
  if (error) volver("error", "No se pudo cambiar el comité.");
  revalidatePath(RUTA);
  volver("ok", comite ? "Ahora es miembro del comité: verá el reporte financiero en su aplicación." : "Ya no es miembro del comité.");
}

/** Nombra o quita al Secretario: autoriza el convenio de pago de la casa del Presidente, nada más. La base solo se lo permite al superadministrador. */
export async function alternarSecretario(id: string, secretario: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("inscripciones").update({ secretario }).eq("id", id).eq("condominio_id", condominioId).eq("rol", "residente");
  if (error) volver("error", "Solo el superadministrador puede nombrar o quitar al Secretario.");
  revalidatePath(RUTA);
  volver("ok", secretario ? "Nombrado Secretario: autoriza el convenio de pago de la casa del Presidente." : "Ya no es Secretario.");
}

/** Nombra o quita al Presidente (administrador que además aprueba y paga gastos). La base solo se lo permite al superadministrador. */
export async function alternarPresidente(id: string, presidente: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("inscripciones").update({ presidente }).eq("id", id).eq("condominio_id", condominioId).eq("rol", "administrador");
  if (error) volver("error", "Solo el superadministrador puede nombrar o quitar al Presidente.");
  revalidatePath(RUTA);
  volver("ok", presidente ? "Nombrado Presidente: ya puede aprobar y pagar gastos." : "Ya no es Presidente; sigue como administrador.");
}
