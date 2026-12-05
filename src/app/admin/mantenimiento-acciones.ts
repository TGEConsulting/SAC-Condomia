"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";

const base = "/admin/mantenimiento";
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const numero = (f: FormData, k: string) => {
  const n = Number(texto(f, k).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const aviso = (vista: string, tipo: "ok" | "error", mensaje: string): never => redirect(`${base}?vista=${vista}&${tipo}=${encodeURIComponent(mensaje)}`);
const CATEGORIAS = ["alberca", "elevador", "bomba", "jardin", "seguridad", "electrico", "otro"];

export async function crearOrden(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const titulo = texto(formData, "titulo");
  const fecha = texto(formData, "fecha_programada");
  if (titulo.length < 3) aviso("ordenes", "error", "Escribe qué hay que hacer.");
  await supabase.from("ordenes_trabajo").insert({
    condominio_id: condominioId,
    titulo,
    descripcion: texto(formData, "descripcion") || null,
    prioridad: ["baja", "media", "alta"].includes(texto(formData, "prioridad")) ? texto(formData, "prioridad") : "media",
    activo_id: texto(formData, "activo") || null,
    incidencia_id: texto(formData, "incidencia") || null,
    fecha_programada: fechaOk(fecha) ? fecha : null,
    proveedor: texto(formData, "proveedor") || null,
    costo_estimado: numero(formData, "costo_estimado"),
    creado_por: user.id,
  });
  revalidatePath(base);
  aviso("ordenes", "ok", "Orden de trabajo creada.");
}

export async function cambiarEstadoOrden(id: string, estado: "abierta" | "en_proceso" | "cancelada") {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("ordenes_trabajo").update({ estado }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(base);
  aviso("ordenes", "ok", estado === "en_proceso" ? "Orden en proceso." : estado === "cancelada" ? "Orden cancelada." : "Orden reabierta.");
}

/** Cierra la orden con el costo real y la calificación del proveedor; opcionalmente deja el gasto listo para aprobación del Presidente. */
export async function cerrarOrden(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const { data: o } = await supabase.from("ordenes_trabajo").select("id, titulo, proveedor, gasto_id").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!o) aviso("ordenes", "error", "Orden no encontrada.");
  const costo = numero(formData, "costo_real");
  const cal = Number(texto(formData, "calificacion"));
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  let gastoId = o!.gasto_id as string | null;
  if (formData.get("gasto") === "on" && costo && !gastoId) {
    const { data: g } = await supabase
      .from("gastos")
      .insert({ condominio_id: condominioId, solicitado_por: user.id, concepto: o!.titulo, monto: costo, fecha: hoy, proveedor: o!.proveedor })
      .select("id")
      .single();
    gastoId = g?.id ?? null;
  }
  await supabase
    .from("ordenes_trabajo")
    .update({ estado: "hecha", fecha_cierre: hoy, costo_real: costo, calificacion: cal >= 1 && cal <= 5 ? cal : null, comentario_cierre: texto(formData, "comentario") || null, gasto_id: gastoId })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  revalidatePath(base);
  aviso("ordenes", "ok", gastoId && formData.get("gasto") === "on" ? "Orden cerrada. El gasto quedó pendiente de aprobación del Presidente." : "Orden cerrada.");
}

export async function crearActivo(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const nombre = texto(formData, "nombre");
  if (nombre.length < 2) aviso("activos", "error", "Escribe el nombre del activo.");
  const f = texto(formData, "fecha_instalacion");
  await supabase.from("activos").insert({
    condominio_id: condominioId,
    nombre,
    ubicacion: texto(formData, "ubicacion") || null,
    categoria: CATEGORIAS.includes(texto(formData, "categoria")) ? texto(formData, "categoria") : "otro",
    proveedor: texto(formData, "proveedor") || null,
    fecha_instalacion: fechaOk(f) ? f : null,
    notas: texto(formData, "notas") || null,
  });
  revalidatePath(base);
  aviso("activos", "ok", "Activo agregado.");
}

export async function alternarActivo(id: string, activo: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("activos").update({ activo }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(base);
  aviso("activos", "ok", activo ? "Activo reactivado." : "Activo dado de baja.");
}

export async function crearProgramado(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const titulo = texto(formData, "titulo");
  const cada = Number(texto(formData, "cada_dias"));
  const proxima = texto(formData, "proxima");
  if (titulo.length < 3 || !(cada >= 1) || !fechaOk(proxima)) aviso("programados", "error", "Revisa el nombre, cada cuántos días y la próxima fecha.");
  await supabase.from("mantenimientos_programados").insert({
    condominio_id: condominioId,
    titulo,
    descripcion: texto(formData, "descripcion") || null,
    activo_id: texto(formData, "activo") || null,
    cada_dias: Math.min(1095, Math.round(cada)),
    proxima,
    proveedor: texto(formData, "proveedor") || null,
  });
  revalidatePath(base);
  aviso("programados", "ok", "Mantenimiento programado. La orden se crea sola cuando toca.");
}

export async function alternarProgramado(id: string, activo: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("mantenimientos_programados").update({ activo }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(base);
  aviso("programados", "ok", activo ? "Programa reactivado." : "Programa pausado.");
}
