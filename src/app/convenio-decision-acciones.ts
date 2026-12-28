"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { motivoDe } from "@/lib/convenios";
import { enviarAvisosConvenio } from "@/lib/convenios-correo";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

const rutaDe = (id: string, regreso: string) => (regreso.startsWith("/residente/") ? "/residente/convenio/secretario" : `/admin/cobranza/convenios/${id}`);

function terminar(id: string) {
  after(async () => {
    await enviarAvisosConvenio(adminClient(), id).catch(() => null);
    await despacharPush().catch(() => 0);
  });
  revalidatePath("/admin/cobranza", "layout");
  revalidatePath("/residente", "layout");
}

const HECHO: Record<string, string> = {
  autorizado: "Convenio autorizado. El bloqueo se quita cuando se registre el primer pago.",
  contrapropuesta: "Propuesta enviada. Queda autorizada en cuanto la casa la firme.",
  rechazado: "Convenio rechazado. La casa ya recibió el motivo.",
};

/** Decisión del Presidente o del Secretario. Quién puede decidir y con qué requisitos lo revisa la base. */
export async function resolverConvenio(id: string, decision: "autorizar" | "proponer" | "rechazar", regreso: string, formData: FormData) {
  const { supabase } = await contextoRol(["administrador", "residente"]);
  const ruta = rutaDe(id, regreso);
  const texto = (k: string) => String(formData.get(k) ?? "").trim() || null;
  const numero = (k: string) => (texto(k) ? Math.trunc(Number(texto(k))) || null : null);
  const { data, error } = await supabase.rpc("resolver_convenio", { p_id: id, p_decision: decision, p_motivo: texto("motivo"), p_num: numero("pagos"), p_dia: numero("dia"), p_revision_legal: texto("revision_legal"), p_acuerdo: texto("acuerdo") });
  if (error) redirect(`${ruta}?error=${encodeURIComponent(motivoDe(error, "No se pudo guardar la decisión."))}`);
  terminar(id);
  redirect(`${ruta}?ok=${encodeURIComponent(HECHO[data as string] ?? "Listo.")}`);
}

/** Cancelar uno abierto, o reactivar uno sin cumplir porque el pago se registró tarde. */
export async function cerrarOReabrirConvenio(id: string, que: "cancelar" | "reactivar", regreso: string, formData: FormData) {
  const { supabase } = await contextoRol(["administrador", "residente"]);
  const { error } = await supabase.rpc(que === "cancelar" ? "cancelar_convenio" : "reactivar_convenio", { p_id: id, p_motivo: String(formData.get("motivo") ?? "").trim() || null });
  if (error) redirect(`${rutaDe(id, regreso)}?error=${encodeURIComponent(motivoDe(error, `No se pudo ${que} el convenio.`))}`);
  terminar(id);
  redirect(`${rutaDe(id, regreso)}?ok=${encodeURIComponent(que === "cancelar" ? "Convenio cancelado." : "Convenio reactivado: está vigente otra vez.")}`);
}
