"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { modulosDePlan, PLANES_CONDOMINIO } from "@/lib/modulos";

const RUTA = "/maestro/pruebas";

function volver(tipo: "ok" | "error", mensaje: string): never {
  redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
}

async function exigirSuperadmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  if (!data?.es_superadmin) redirect("/panel");
  return { supabase, user };
}

/** Duración, plan y apertura de la prueba gratis. Aplica a las altas nuevas; las que ya empezaron conservan su plazo. */
export async function guardarConfigPrueba(formData: FormData) {
  const { supabase, user } = await exigirSuperadmin();
  const dias = Number(formData.get("dias"));
  const plan = String(formData.get("plan") ?? "");
  if (!Number.isInteger(dias) || dias < 1 || dias > 90) volver("error", "Los días de prueba deben ser un número entero entre 1 y 90.");
  if (!PLANES_CONDOMINIO.includes(plan)) volver("error", "Elige un plan válido para la prueba.");
  const { error } = await supabase
    .from("prueba_config")
    .update({ dias, plan, modulos: modulosDePlan(plan), abierta: formData.get("abierta") === "on", actualizado_en: new Date().toISOString(), actualizado_por: user.id })
    .eq("id", true);
  if (error) volver("error", "No se pudo guardar. Intenta de nuevo.");
  revalidatePath(RUTA);
  revalidatePath("/prueba");
  volver("ok", `Prueba guardada: ${dias} días, plan ${plan}.`);
}

/** El condominio ya es cliente: su prueba deja de vencer. Si ya estaba suspendido, se reactiva en Condominios. */
export async function marcarCliente(id: string) {
  const { supabase } = await exigirSuperadmin();
  const { error } = await supabase.from("altas_prueba").update({ estado: "convertida" }).eq("id", id).in("estado", ["activa", "vencida"]);
  if (error) volver("error", "No se pudo marcar como cliente. Intenta de nuevo.");
  revalidatePath(RUTA);
  volver("ok", "Marcado como cliente: ya no se suspenderá al vencer la prueba.");
}
