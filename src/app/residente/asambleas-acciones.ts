"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";

const ruta = (id: string) => `/residente/asambleas?id=${id}`;
const aviso = (id: string, tipo: "ok" | "error", mensaje: string): never => redirect(`${ruta(id)}&${tipo}=${encodeURIComponent(mensaje)}`);
const mensajeDe = (e: { code?: string; message: string } | null) => (e && e.code === "P0001" ? e.message : "No se pudo completar la operación.");

export async function confirmarAsistencia(asambleaId: string, formData: FormData) {
  const { supabase, unidad } = await contextoRol(["residente"]);
  if (!unidad) aviso(asambleaId, "error", "Tu cuenta no tiene una unidad asignada.");
  const { error } = await supabase.rpc("confirmar_asistencia", { p_asamblea: asambleaId, p_unidad: unidad, p_asistente: String(formData.get("asistente") ?? "").slice(0, 80) });
  revalidatePath("/residente/asambleas");
  if (error) aviso(asambleaId, "error", mensajeDe(error));
  aviso(asambleaId, "ok", "Asistencia confirmada para tu unidad.");
}

export async function votarPunto(asambleaId: string, puntoId: string, voto: "favor" | "contra" | "abstencion") {
  const { supabase, unidad } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("votar", { p_punto: puntoId, p_unidad: unidad, p_voto: voto });
  revalidatePath("/residente/asambleas");
  if (error) aviso(asambleaId, "error", mensajeDe(error));
  aviso(asambleaId, "ok", "Tu voto quedó registrado. Puedes cambiarlo mientras la votación siga abierta.");
}
