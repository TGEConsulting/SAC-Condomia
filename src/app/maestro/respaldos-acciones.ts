"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { generarRespaldo } from "@/lib/respaldo";
import { respaldarEnOneDrive } from "@/lib/respaldo-onedrive";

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

async function soloSuperadmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  if (!data?.es_superadmin) redirect("/panel");
}

/** Corre una tanda del respaldo en OneDrive ahora, con los Excel incluidos. */
export async function respaldarOneDriveAhora() {
  await soloSuperadmin();
  let destino: string;
  try {
    const r = await respaldarEnOneDrive(adminClient(), 50_000, true);
    if (!r) destino = `${RUTA}?error=${encodeURIComponent("OneDrive no está conectado.")}`;
    else if (r.errores.length && !r.excel && !r.archivos) destino = `${RUTA}?error=${encodeURIComponent(r.errores[0])}`;
    else destino = `${RUTA}?ok=${encodeURIComponent(`OneDrive: ${r.excel} libros de Excel y ${r.archivos} archivos copiados.${r.pendientes ? " Quedan archivos por copiar: se siguen subiendo cada noche, o vuelve a presionar el botón." : ""}${r.errores.length ? ` ${r.errores.length} con error.` : ""}`)}`;
  } catch (e) {
    destino = `${RUTA}?error=${encodeURIComponent(e instanceof Error ? e.message : "No se pudo respaldar en OneDrive.")}`;
  }
  revalidatePath(RUTA);
  redirect(destino);
}

/** Olvida la conexión con OneDrive (lo ya copiado se queda en OneDrive). */
export async function desconectarOneDrive() {
  await soloSuperadmin();
  await adminClient().from("onedrive_conexion").delete().eq("id", 1);
  revalidatePath(RUTA);
  redirect(`${RUTA}?ok=${encodeURIComponent("OneDrive desconectado. Lo que ya se copió sigue en tu OneDrive.")}`);
}
