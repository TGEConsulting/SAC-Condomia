"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/encuestas";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

export async function crearEncuestaAdmin(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const pregunta = String(formData.get("pregunta") ?? "").trim().slice(0, 300);
  const opciones = String(formData.get("opciones") ?? "")
    .split("\n")
    .map((o) => o.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 6);
  if (!pregunta) aviso("error", "Escribe la pregunta.");
  if (opciones.length < 2) aviso("error", "Escribe al menos 2 opciones, una por línea.");
  const { error } = await supabase.from("encuestas").insert({ condominio_id: condominioId, creada_por: user.id, pregunta, opciones });
  if (error) aviso("error", "No se pudo publicar la encuesta.");
  revalidatePath(RUTA);
  aviso("ok", "Encuesta publicada. Los residentes ya pueden votar.");
}

export async function cerrarEncuestaAdmin(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("encuestas").update({ abierta: false }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Encuesta cerrada.");
}
