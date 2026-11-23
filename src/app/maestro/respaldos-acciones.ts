"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { generarRespaldo } from "@/lib/respaldo";

const RUTA = "/maestro/respaldos";

/** Genera un respaldo ahora (solo el superadministrador). */
export async function respaldarAhora() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  if (!data?.es_superadmin) redirect("/panel");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) redirect(`${RUTA}?error=${encodeURIComponent("Falta SUPABASE_SERVICE_ROLE_KEY en el servidor.")}`);
  let mensaje: string;
  try {
    const r = await generarRespaldo(adminClient());
    mensaje = `Respaldo ${r.archivo} listo: ${r.tablas} tablas, ${r.filas} registros, ${(r.bytes / 1024).toFixed(0)} KB.`;
  } catch (e) {
    redirect(`${RUTA}?error=${encodeURIComponent(e instanceof Error ? e.message : "No se pudo generar el respaldo.")}`);
  }
  revalidatePath(RUTA);
  redirect(`${RUTA}?ok=${encodeURIComponent(mensaje)}`);
}
