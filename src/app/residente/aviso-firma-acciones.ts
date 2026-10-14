"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";

const RUTA = "/residente/aviso";
const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** El residente firma digitalmente el aviso de privacidad vigente de su condominio. */
export async function firmarAviso(formData: FormData) {
  const { supabase, unidad } = await contextoRol(["residente"]);
  if (!unidad) volver("error", "Tu cuenta no tiene una unidad asignada.");
  const aviso = String(formData.get("aviso") ?? "");
  const firma = String(formData.get("firma") ?? "");
  const telefono = String(formData.get("telefono") ?? "").trim();
  if (formData.get("acepto") !== "on") volver("error", "Marca la casilla para confirmar que leíste y aceptas el aviso.");
  if (!firma.startsWith("data:image/png;base64,")) volver("error", "Dibuja tu firma en el recuadro.");
  if (telefono && !/^[0-9+()\-\s.]{7,25}$/.test(telefono)) volver("error", "Revisa el teléfono: usa solo dígitos.");
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const { error } = await supabase.rpc("firmar_aviso", { p_aviso: aviso, p_unidad: unidad, p_firma: firma, p_telefono: telefono, p_ip: ip, p_agente: h.get("user-agent") ?? "" });
  if (error) volver("error", "No se pudo registrar tu firma. Intenta de nuevo.");
  revalidatePath("/residente", "layout");
  volver("ok", "Firma registrada. Gracias: ya puedes recibir y consultar los estados de cuenta del banco.");
}
