"use server";

import { revalidatePath } from "next/cache";
import { contextoAdmin } from "@/lib/contexto";

/** Marca la alerta SOS como atendida (quién y cuándo los registra la base de datos). */
export async function atenderSOS(id: string) {
  const { supabase } = await contextoAdmin();
  await supabase.from("alertas_sos").update({ atendida: true }).eq("id", id);
  revalidatePath("/admin");
}
