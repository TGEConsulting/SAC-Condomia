"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/configuracion";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Cuota de reservación y parte reembolsable de un lugar. Devuelve null si los montos no son válidos. */
function montos(formData: FormData): { cuota: number; reembolso: number } | null {
  const leer = (k: string, porDefecto: number) => {
    const v = String(formData.get(k) ?? "").trim();
    return v === "" ? porDefecto : Math.round(Number(v) * 100) / 100;
  };
  const cuota = leer("cuota", 3200);
  const reembolso = leer("reembolso", Math.min(2000, cuota));
  if (!Number.isFinite(cuota) || !Number.isFinite(reembolso) || cuota < 0 || cuota > 999999 || reembolso < 0 || reembolso > cuota) return null;
  return { cuota, reembolso };
}

/** Agrega un lugar que los residentes pueden reservar (salón, alberca, asador…). */
export async function agregarArea(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim().replace(/\s+/g, " ");
  if (nombre.length < 2 || nombre.length > 60) aviso("error", "Escribe el nombre del lugar (de 2 a 60 letras).");
  const m = montos(formData);
  if (!m) aviso("error", "Revisa la cuota y el reembolso: el reembolso no puede ser mayor que la cuota.");
  const { error } = await supabase.from("areas_reservables").insert({ condominio_id: condominioId, nombre, ...m! });
  if (error) aviso("error", error.code === "23505" ? "Ese lugar ya está en la lista." : "No se pudo agregar el lugar.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", `Se agregó «${nombre}».`);
}

/** Cambia la cuota de reservación y el reembolso de un lugar. Solo aplica a los apartados nuevos. */
export async function actualizarArea(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const m = montos(formData);
  if (!m) aviso("error", "Revisa la cuota y el reembolso: el reembolso no puede ser mayor que la cuota.");
  const { data, error } = await supabase.from("areas_reservables").update(m!).eq("id", id).eq("condominio_id", condominioId).select("nombre");
  if (error || !data?.length) aviso("error", "No se pudieron guardar los montos.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", `Montos de «${data![0].nombre}» guardados. Aplican a los apartados nuevos.`);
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

/** Liga (o quita) el reglamento que el residente debe firmar de enterado para apartar un lugar. */
export async function asignarReglamento(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const doc = String(formData.get("reglamento") ?? "");
  if (doc) {
    const { data: valido } = await supabase.from("documentos").select("id").eq("id", doc).eq("condominio_id", condominioId).eq("visible_residentes", true).maybeSingle();
    if (!valido) aviso("error", "Ese documento ya no está publicado para los residentes.");
  }
  const { data, error } = await supabase.from("areas_reservables").update({ reglamento_id: doc || null }).eq("id", id).eq("condominio_id", condominioId).select("nombre");
  if (error || !data?.length) aviso("error", "No se pudo guardar el reglamento del lugar.");
  revalidatePath(RUTA);
  revalidatePath("/residente/comunidad");
  aviso("ok", doc ? `Para apartar «${data![0].nombre}» ahora se firma de enterado su reglamento.` : `«${data![0].nombre}» ya no pide firmar reglamento.`);
}
