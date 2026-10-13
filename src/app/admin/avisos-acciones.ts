"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/cobranza/avisos";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const mensajeDe = (e: { code?: string; message: string } | null) => (e && e.code === "P0001" ? e.message : "No se pudo completar la operación.");
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Confirma el aviso del residente y registra el pago con folio. */
export async function aprobarAviso(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const monto = Number(texto(formData, "monto"));
  const { data, error } = await supabase.rpc("resolver_aviso_pago", {
    p_aviso: id,
    p_aprobar: true,
    p_motivo: null,
    p_cuota: texto(formData, "cuota") || null,
    p_monto: monto > 0 ? monto : null,
    p_cuenta: texto(formData, "cuenta") || null,
  });
  revalidatePath(RUTA);
  revalidatePath("/admin/cobranza");
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", `Pago registrado con folio ${data}. Se avisó al residente.`);
}

export async function rechazarAviso(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const { error } = await supabase.rpc("resolver_aviso_pago", { p_aviso: id, p_aprobar: false, p_motivo: texto(formData, "motivo") });
  revalidatePath(RUTA);
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", "Aviso rechazado. Se avisó al residente.");
}
