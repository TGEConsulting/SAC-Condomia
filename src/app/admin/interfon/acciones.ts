"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mensajeDeError } from "@/app/interfon/datos";
import { contextoAdmin } from "@/lib/contexto";
import { REGLAS_SIN_RESPUESTA, esRegla } from "@/lib/interfon";

const RUTA = "/admin/interfon";

/** Qué hace la caseta cuando nadie contesta. La base vuelve a comprobar que sea la administración del condominio. */
export async function guardarRegla(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const regla = formData.get("regla");
  if (!esRegla(regla)) redirect(`${RUTA}?error=${encodeURIComponent("Elige una regla.")}`);
  const { error } = await supabase.rpc("interfon_guardar_regla", { p_condominio: condominioId, p_regla: regla });
  if (error) redirect(`${RUTA}?error=${encodeURIComponent(mensajeDeError(error, "No se pudo guardar la regla. Intenta de nuevo."))}`);
  revalidatePath(RUTA);
  redirect(`${RUTA}?ok=${encodeURIComponent(`Regla guardada: ${REGLAS_SIN_RESPUESTA[regla].titulo.toLowerCase()}.`)}`);
}
