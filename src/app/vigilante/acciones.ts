"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { rutaValida } from "@/lib/fotos";

const POR_VIGILANTE = ["vigilante"] as const;
const PUNTOS_RONDA = [
  "Acceso principal",
  "Estacionamiento",
  "Áreas comunes",
  "Perímetro",
  "Cuarto de máquinas",
];

export async function buscarCodigo(formData: FormData) {
  const codigo = String(formData.get("codigo") ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  redirect(codigo ? `/vigilante/validar?codigo=${codigo}` : "/vigilante/validar");
}

export async function registrarEntrada(id: string) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  // Un pase solo sirve una vez y únicamente el día para el que fue emitido.
  const { data } = await supabase
    .from("visitas")
    .update({ estado: "ingreso", ingreso_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente")
    .eq("fecha", hoyISO())
    .select("id");
  revalidatePath("/vigilante/bitacora");
  redirect(data?.length ? "/vigilante/validar?ok=1" : "/vigilante/validar?error=1");
}

export async function visitaSinQr(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const visitante = String(formData.get("visitante") ?? "").trim();
  const unidad = String(formData.get("unidad") ?? "").trim();
  if (!visitante || !unidad) return;
  await supabase.from("visitas").insert({
    condominio_id: condominioId,
    registrada_por: user.id,
    unidad,
    visitante,
    vehiculo: String(formData.get("vehiculo") ?? "").trim() || null,
    tipo: "unica",
    fecha: hoyISO(),
    estado: "ingreso",
    ingreso_en: new Date().toISOString(),
  });
  revalidatePath("/vigilante/bitacora");
  redirect("/vigilante/sin-qr?ok=1");
}

export async function registrarLlegada(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const foto = rutaValida(String(formData.get("foto") ?? ""), condominioId);
  await supabase
    .from("paquetes")
    .update({ estado: "recibido", llegada_en: new Date().toISOString(), ...(foto ? { foto_url: foto } : {}) })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "esperado");
  revalidatePath("/vigilante/paquetes");
  revalidatePath("/vigilante");
}

/** Modo «llamar»: si el residente no contesta, el paquete no se recibe. */
export async function noContesto(id: string) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  await supabase
    .from("paquetes")
    .update({ estado: "no_recibido", llegada_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "esperado")
    .eq("modo", "llamar");
  revalidatePath("/vigilante/paquetes");
  revalidatePath("/vigilante");
}

export async function iniciarRonda() {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const { data: abierta } = await supabase
    .from("rondas")
    .select("id")
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null)
    .limit(1);
  if (!abierta?.length) {
    await supabase.from("rondas").insert({
      condominio_id: condominioId,
      vigilante_id: user.id,
      puntos: PUNTOS_RONDA.map((nombre) => ({ nombre, ok: false })),
    });
  }
  revalidatePath("/vigilante/ronda");
}

export async function alternarPunto(rondaId: string, indice: number) {
  const { supabase, user } = await contextoRol([...POR_VIGILANTE]);
  const { data } = await supabase
    .from("rondas")
    .select("puntos")
    .eq("id", rondaId)
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null)
    .single();
  if (!data) return;
  const puntos = data.puntos as { nombre: string; ok: boolean }[];
  if (!puntos[indice]) return;
  puntos[indice] = { ...puntos[indice], ok: !puntos[indice].ok };
  await supabase.from("rondas").update({ puntos }).eq("id", rondaId).eq("vigilante_id", user.id);
  revalidatePath("/vigilante/ronda");
}

export async function cerrarRonda(rondaId: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const fotos = ["foto1", "foto2"]
    .map((k) => rutaValida(String(formData.get(k) ?? ""), condominioId))
    .filter((r): r is string => !!r);
  await supabase
    .from("rondas")
    .update({
      fotos,
      firma: rutaValida(String(formData.get("firma") ?? ""), condominioId),
      cerrada_en: new Date().toISOString(),
      novedad: String(formData.get("novedad") ?? "").trim() || null,
    })
    .eq("id", rondaId)
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null);
  revalidatePath("/vigilante/ronda");
  revalidatePath("/vigilante/bitacora");
  redirect("/vigilante");
}

export async function emitirSOS() {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  await supabase
    .from("alertas_sos")
    .insert({ condominio_id: condominioId, emitida_por: user.id, mensaje: "Alerta SOS desde vigilancia" });
  revalidatePath("/vigilante");
  redirect("/vigilante?sos=1");
}
