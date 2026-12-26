"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { asegurarClabe, configSpei } from "@/lib/spei";

/** El propietario pide su CLABE fija para pagar cuotas por SPEI. Se crea una sola vez por unidad. */
export async function obtenerMiClabe() {
  const { supabase, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  const volver = (m: string): never => redirect(`/residente/spei?error=${encodeURIComponent(m)}`);
  if (!unidad) volver("Tu cuenta no tiene una unidad asignada.");
  if (!(await configSpei(condominioId))) volver("El pago por SPEI con CLABE propia aún no está disponible en tu condominio.");
  const { data: contacto } = await supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad });
  if (((contacto ?? []) as { tipo: string }[])[0]?.tipo !== "propietario") volver("La CLABE para pagar cuotas solo está disponible para los propietarios.");
  const r = await asegurarClabe(condominioId, unidad!, condominio.nombre);
  revalidatePath("/residente/spei");
  if (!r?.clabe) volver("No se pudo obtener tu CLABE en este momento. Intenta de nuevo más tarde.");
  redirect("/residente/spei");
}
