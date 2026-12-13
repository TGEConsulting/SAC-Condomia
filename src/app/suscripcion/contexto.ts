import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Administrador del condominio activo, aunque el condominio esté suspendido: así puede pagar su suscripción
 * para reactivarlo. No usa contextoAdmin porque ese saca de la app a los condominios suspendidos.
 */
export async function contextoSuscripcion() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = (await cookies()).get("inscripcion_activa")?.value;
  if (!id) redirect("/seleccionar-condominio");
  const { data: ins } = await supabase
    .from("inscripciones")
    .select("condominio_id, rol, condominios(nombre, plan, estatus)")
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("estado", "activo")
    .single();
  if (!ins || ins.rol !== "administrador") redirect("/panel");
  const condominio = ins.condominios as unknown as { nombre: string; plan: string; estatus: string };
  return { user, condominioId: ins.condominio_id as string, condominio };
}
