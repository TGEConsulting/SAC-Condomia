"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { opcionesInscripcion } from "@/lib/sesion";

/** Fija la inscripción activa de la sesión (validada contra la BD) y entra al panel. */
export async function elegirCondominio(inscripcionId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("inscripciones")
    .select("id, rol")
    .eq("id", inscripcionId)
    .eq("user_id", user.id)
    .eq("estado", "activo")
    .single();
  if (!data) redirect("/seleccionar-condominio");
  await supabase.rpc("registrar_ingreso", { p_inscripcion: inscripcionId });

  (await cookies()).set("inscripcion_activa", inscripcionId, opcionesInscripcion(data.rol));
  redirect("/panel");
}

export async function cerrarSesion() {
  await (await createClient()).auth.signOut();
  (await cookies()).delete("inscripcion_activa");
  redirect("/");
}
