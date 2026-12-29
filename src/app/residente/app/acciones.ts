"use server";

import { contextoRol } from "@/lib/contexto";
import { huellaDeAparato } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

/**
 * ¿Esta cuenta ya recibe avisos en la app desde este mismo celular? Se compara la huella del modelo, igual que para no avisar dos
 * veces. Si el navegador no dice su modelo, basta con que la cuenta tenga la app en algún celular.
 */
export async function appEnEsteCelular(modelo?: string): Promise<boolean> {
  const { user } = await contextoRol(["residente", "administrador", "vigilante", "comite", "proveedor", "contador"]);
  const { data } = await adminClient().from("celulares_app").select("aparato").eq("user_id", user.id);
  if (!data?.length) return false;
  const huella = huellaDeAparato(user.id, modelo);
  return !huella || data.some((c) => c.aparato === huella);
}
