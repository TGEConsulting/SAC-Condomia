"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/configuracion";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Agrega un lugar que los residentes pueden reservar (salón, alberca, asador…). */
export async function agregarArea(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim().replace(/\s+/g, " ");
  if (nombre.length < 2 || nombre.length > 60) aviso("error", "Escribe el nombre del lugar (de 2 a 60 letras).");
  const { error } = await supabase.from("areas_reservables").insert({ condominio_id: condominioId, nombre });
  if (error) aviso("error", error.code === "23505" ? "Ese lugar ya está en la lista." : "No se pudo agregar el lugar.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", `Se agregó «${nombre}».`);
}

/** Quita un lugar de la lista. Las reservaciones ya hechas se conservan. */
export async function quitarArea(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("areas_reservables").delete().eq("id", id).eq("condominio_id", condominioId);
  if (error) aviso("error", "No se pudo quitar el lugar.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", "Lugar quitado de la lista.");
}
