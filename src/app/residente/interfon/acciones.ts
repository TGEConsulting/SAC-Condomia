"use server";

import { after } from "next/server";
import { contextoRol } from "@/lib/contexto";
import { despacharPush } from "@/lib/push";
import { mensajeDeError } from "@/app/interfon/datos";
import type { EstadoLlamada } from "@/lib/interfon";

export type Respuesta = { resultado: "ok" | "ya_respondida" | "cancelada" | "tarde"; estado: EstadoLlamada } | { error: string };

export async function responderLlamada(id: string, autoriza: boolean): Promise<Respuesta> {
  const { supabase } = await contextoRol(["residente"]);
  if (typeof autoriza !== "boolean") return { error: "Falta la respuesta." };
  const { data, error } = await supabase.rpc("interfon_responder", { p_llamada: id, p_autoriza: autoriza });
  if (error) return { error: mensajeDeError(error, "No se pudo enviar tu respuesta. Intenta de nuevo.") };
  after(() => despacharPush().catch(() => 0));
  return data as Respuesta;
}

export async function enviarDesdeCasa(unidad: string, texto: string): Promise<string | null> {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("interfon_enviar", { p_condominio: condominioId, p_unidad: String(unidad), p_de: "casa", p_texto: String(texto) });
  if (error) return mensajeDeError(error, "No se pudo enviar. Intenta de nuevo.");
  after(() => despacharPush().catch(() => 0));
  return null;
}

export async function leerEnCasa(unidad: string): Promise<void> {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  await supabase.rpc("interfon_leer", { p_condominio: condominioId, p_unidad: String(unidad), p_de: "casa" });
}
