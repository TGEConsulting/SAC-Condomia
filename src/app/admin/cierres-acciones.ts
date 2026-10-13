"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/finanzas/cierres";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const mensajeDe = (e: { code?: string; message: string } | null) => (e && e.code === "P0001" ? e.message : "No se pudo completar la operación.");
const periodoOk = (p: string) => /^\d{4}-\d{2}-01$/.test(p);

export async function cerrarPeriodo(periodo: string) {
  const { supabase, condominioId } = await contextoAdmin();
  if (!periodoOk(periodo)) aviso("error", "Periodo inválido.");
  const { error } = await supabase.rpc("cerrar_periodo", { p_condominio: condominioId, p_periodo: periodo });
  revalidatePath(RUTA);
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", "Periodo cerrado.");
}

export async function reabrirPeriodo(periodo: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  if (!periodoOk(periodo)) aviso("error", "Periodo inválido.");
  const motivo = String(formData.get("motivo") ?? "").trim();
  const { error } = await supabase.rpc("reabrir_periodo", { p_condominio: condominioId, p_periodo: periodo, p_motivo: motivo });
  revalidatePath(RUTA);
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", "Periodo reabierto.");
}
