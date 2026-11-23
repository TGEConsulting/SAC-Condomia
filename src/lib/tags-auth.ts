import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/** Exige sesión y rol administrador en la inscripción activa. Devuelve null si no está autorizado. */
export async function autorizarAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const id = (await cookies()).get("inscripcion_activa")?.value;
  if (!id) return null;
  const { data: ins } = await supabase
    .from("inscripciones")
    .select("condominio_id, rol")
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("estado", "activo")
    .single();
  if (!ins || ins.rol !== "administrador") return null;
  return { supabase, user, condominioId: ins.condominio_id as string };
}

export interface TagAcceso {
  id: string;
  condominio_id: string;
  unidad: string;
  user_id: string | null;
  nombre_residente: string;
  card_no: string;
  tipo: "peatonal" | "vehicular";
  employee_no: string;
  estado: "activo" | "suspendido" | "inactivo";
  sincronizado_hikvision: boolean;
  error_sincronizacion: string | null;
}

/** El tag de Hikvision: de 1 a 20 caracteres alfanuméricos. */
export const CARD_NO_VALIDO = /^[A-Za-z0-9]{1,20}$/;
export const TIPOS_TAG = ["peatonal", "vehicular"] as const;

/** Puertas del controlador por tipo de tag (HIKVISION_PUERTAS_PEATONAL / _VEHICULAR, ej. "1,2"). */
export function puertasDeTipo(tipo: TagAcceso["tipo"]): number[] {
  const crudo = process.env[tipo === "vehicular" ? "HIKVISION_PUERTAS_VEHICULAR" : "HIKVISION_PUERTAS_PEATONAL"] ?? "1";
  const n = crudo.split(",").map((x) => Number(x.trim())).filter((x) => Number.isInteger(x) && x > 0);
  return n.length ? n : [1];
}

export const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
