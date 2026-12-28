"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { motivoDe } from "@/lib/convenios";
import { enviarAvisosConvenio } from "@/lib/convenios-correo";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

const RUTA = "/residente/convenio";
const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

async function origen() {
  const h = await headers();
  return { p_ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "", p_agente: h.get("user-agent") ?? "" };
}
function terminar(id: string | null) {
  after(async () => {
    if (id) await enviarAvisosConvenio(adminClient(), id).catch(() => null);
    await despacharPush().catch(() => 0);
  });
  revalidatePath("/residente", "layout");
}

/** El propietario firma su solicitud. El adeudo que vio viaja con ella: si ya cambió, la base no la acepta. */
export async function pedirConvenio(formData: FormData) {
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) volver("error", "Tu cuenta no tiene una casa asignada.");
  if (formData.get("acepto") !== "on") volver("error", "Marca la casilla para reconocer el adeudo y aceptar el plan.");
  const { error } = await supabase.rpc("solicitar_convenio", {
    p_condominio: condominioId,
    p_unidad: unidad,
    p_num: Math.trunc(Number(formData.get("pagos"))) || null,
    p_dia: Math.trunc(Number(formData.get("dia"))) || null,
    p_adeudo: Number(formData.get("adeudo")),
    p_firma: String(formData.get("firma") ?? ""),
    ...(await origen()),
  });
  if (error) volver("error", motivoDe(error, "No se pudo enviar tu convenio. Intenta de nuevo."));
  terminar(null);
  volver("ok", "Convenio enviado. Te avisamos en cuanto lo revisen.");
}

/** Contesta el plan que le propusieron: con su firma queda autorizado. */
export async function contestarPropuesta(id: string, acepta: boolean, formData: FormData) {
  const { supabase } = await contextoRol(["residente"]);
  if (acepta && formData.get("acepto") !== "on") volver("error", "Marca la casilla para aceptar el plan.");
  const { error } = await supabase.rpc("responder_convenio", { p_id: id, p_acepta: acepta, p_firma: acepta ? String(formData.get("firma") ?? "") : null, ...(await origen()) });
  if (error) volver("error", motivoDe(error, "No se pudo guardar tu respuesta. Intenta de nuevo."));
  terminar(id);
  volver("ok", acepta ? "Convenio firmado y autorizado. Tus servicios se reactivan con el primer pago." : "Listo: no aceptaste ese plan. Puedes pedir otro.");
}

export async function retirarConvenio(id: string) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("cancelar_convenio", { p_id: id, p_motivo: null });
  if (error) volver("error", motivoDe(error, "No se pudo retirar la solicitud."));
  terminar(null);
  volver("ok", "Retiraste tu solicitud.");
}
