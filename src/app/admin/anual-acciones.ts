"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";

const RUTA = "/admin/cobranza/anual";
const volver = (anio: number | null, tipo: "ok" | "error", mensaje: string): never =>
  redirect(`${RUTA}?${anio ? `anio=${anio}&` : ""}${tipo}=${encodeURIComponent(mensaje)}`);
/** Solo se muestran los mensajes que levantó nuestra propia lógica (código P0001). */
const motivoDe = (e: { code?: string; message: string }) => (e.code === "P0001" ? e.message : "No se pudo completar la operación.");

function refrescar() {
  revalidatePath("/admin/cobranza", "layout");
  revalidatePath("/admin/finanzas");
}

/** Descuentos por pagar el año completo. 0 apaga el de ese mes. No cambia los pagos anuales ya registrados. */
export async function guardarReglaAnual(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const leer = (k: string) => {
    const t = String(formData.get(k) ?? "").trim();
    return t === "" ? NaN : Number(t);
  };
  const enero = leer("enero");
  const febrero = leer("febrero");
  if (![enero, febrero].every((n) => n >= 0 && n <= 50)) volver(null, "error", "Escribe descuentos entre 0 y 50 %.");
  const { error } = await supabase.from("cobranza_reglas").upsert({ condominio_id: condominioId, anual_desc_enero: enero, anual_desc_febrero: febrero }, { onConflict: "condominio_id" });
  refrescar();
  if (error) volver(null, "error", "No se pudo guardar la regla.");
  volver(null, "ok", "Regla de pago anual guardada.");
}

/** Aparta el saldo a favor de la casa y deja las cuotas de ese año con el descuento incluido. */
export async function registrarPagoAnual(unidad: string, anio: number, mes: number) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.rpc("registrar_pago_anual", { p_condominio: condominioId, p_unidad: unidad, p_anio: anio, p_mes: mes });
  refrescar();
  if (error) volver(anio, "error", motivoDe(error));
  volver(anio, "ok", `Año ${anio} registrado como pagado para la casa ${unidad}.`);
}

export async function cancelarPagoAnual(id: string, anio: number, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const { data, error } = await supabase.rpc("cancelar_pago_anual", { p_id: id, p_motivo: String(formData.get("motivo") ?? "") });
  refrescar();
  if (error) volver(anio, "error", motivoDe(error));
  volver(anio, "ok", `Pago anual cancelado. ${mxn(Number(data))} regresaron a saldo a favor de la casa.`);
}
