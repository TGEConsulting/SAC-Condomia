"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const RUTA = "/admin/tags";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Precio de los tags nuevos. Vacío: los residentes no pueden pedir ese tag al avisar un pago. No cambia los avisos ya enviados. */
export async function guardarPreciosTags(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const leer = (k: string) => {
    const t = String(formData.get(k) ?? "").replace(/[$,\s]/g, "");
    return t === "" ? null : Math.round(Number(t) * 100) / 100;
  };
  const peatonal = leer("peatonal");
  const vehicular = leer("vehicular");
  if (![peatonal, vehicular].every((n) => n === null || (n > 0 && n <= 100000))) aviso("error", "Escribe un precio mayor a cero, o deja el campo vacío para no ofrecer ese tag.");
  const { error } = await supabase.from("cobranza_reglas").upsert({ condominio_id: condominioId, precio_tag_peatonal: peatonal, precio_tag_vehicular: vehicular }, { onConflict: "condominio_id" });
  revalidatePath(RUTA);
  revalidatePath("/residente/perfil");
  if (error) aviso("error", "No se pudieron guardar los precios.");
  aviso("ok", peatonal === null && vehicular === null ? "Los residentes ya no ven la opción de pedir tags." : "Precios guardados. Los residentes ya los ven al avisar un pago.");
}
