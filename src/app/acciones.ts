"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_CASETA, esCelularDeCaseta, opcionesCaseta } from "@/lib/huella";
import { COOKIE_CELULAR, opcionesInscripcion } from "@/lib/sesion";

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

  const galletas = await cookies();
  if (await esCelularDeCaseta(supabase, user.id, data.rol)) galletas.set(COOKIE_CASETA, "1", opcionesCaseta);
  galletas.set("inscripcion_activa", inscripcionId, opcionesInscripcion(data.rol));
  redirect("/panel");
}

export async function cerrarSesion() {
  const supabase = await createClient();
  const galletas = await cookies();
  // En la app para celular: sin sesión ya no deben llegarle los avisos de esta cuenta.
  const celular = galletas.get(COOKIE_CELULAR)?.value;
  if (celular) await supabase.rpc("quitar_celular", { p_registro: celular });
  galletas.delete(COOKIE_CELULAR);
  await supabase.auth.signOut();
  galletas.delete("inscripcion_activa");
  redirect("/");
}
