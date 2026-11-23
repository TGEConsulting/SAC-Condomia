"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

import { CLAVES_MODULOS, modulosDePlan, PLANES_CONDOMINIO } from "@/lib/modulos";

const ROLES = ["administrador", "vigilante", "residente", "comite", "proveedor", "contador"];
const PLANES = PLANES_CONDOMINIO;

async function exigirSuperadmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase
    .from("perfiles")
    .select("es_superadmin")
    .eq("id", user.id)
    .single();
  if (!data?.es_superadmin) redirect("/panel");
  return supabase;
}

export async function crearCondominio(formData: FormData) {
  const supabase = await exigirSuperadmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  const plan = String(formData.get("plan") ?? "esencial");
  const unidades = Math.max(0, Number(formData.get("unidades") ?? 0) | 0);
  if (!nombre || !PLANES.includes(plan)) return;
  await supabase.from("condominios").insert({ nombre, plan, unidades, modulos: modulosDePlan(plan) });
  revalidatePath("/maestro");
}

/** Cambia el plan y deja los módulos tal como los incluye ese plan (después se pueden ajustar uno por uno). */
export async function cambiarPlan(id: string, formData: FormData) {
  const plan = String(formData.get("plan") ?? "");
  if (!PLANES.includes(plan)) return;
  const supabase = await exigirSuperadmin();
  await supabase.from("condominios").update({ plan, modulos: modulosDePlan(plan) }).eq("id", id);
  revalidatePath("/maestro");
  revalidatePath(`/maestro/condominios/${id}`);
}

export async function cambiarEstatus(id: string, estatus: "activo" | "suspendido") {
  const supabase = await exigirSuperadmin();
  await supabase.from("condominios").update({ estatus }).eq("id", id);
  revalidatePath("/maestro");
  revalidatePath(`/maestro/condominios/${id}`);
}

export async function alternarModulo(id: string, modulo: string, activo: boolean) {
  if (!CLAVES_MODULOS.includes(modulo)) return;
  const supabase = await exigirSuperadmin();
  const { data } = await supabase.from("condominios").select("modulos").eq("id", id).single();
  if (!data) return;
  await supabase
    .from("condominios")
    .update({ modulos: { ...(data.modulos as Record<string, boolean>), [modulo]: activo } })
    .eq("id", id);
  revalidatePath(`/maestro/condominios/${id}`);
}

export async function crearInvitacion(id: string, formData: FormData) {
  const supabase = await exigirSuperadmin();
  const rol = String(formData.get("rol") ?? "");
  const unidad = String(formData.get("unidad") ?? "").trim() || null;
  if (!ROLES.includes(rol)) return;
  await supabase.from("invitaciones").insert({ condominio_id: id, rol, unidad });
  revalidatePath(`/maestro/condominios/${id}`);
}

export async function revocarInscripcion(inscripcionId: string) {
  const supabase = await exigirSuperadmin();
  await supabase.from("inscripciones").update({ estado: "revocado" }).eq("id", inscripcionId);
  revalidatePath("/maestro/inscripciones");
}

export async function cambiarTicket(id: string, estado: "abierto" | "en_proceso" | "resuelto") {
  const supabase = await exigirSuperadmin();
  await supabase.from("tickets").update({ estado }).eq("id", id);
  revalidatePath("/maestro/soporte");
}

export async function atenderDemo(id: string) {
  const supabase = await exigirSuperadmin();
  await supabase.from("solicitudes_demo").update({ atendida: true }).eq("id", id);
  revalidatePath("/maestro/demos");
}

export async function guardarPlan(id: string | null, formData: FormData) {
  const supabase = await exigirSuperadmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (nombre.length < 2) return;
  const crudo = String(formData.get("precio") ?? "").trim();
  const precio = crudo === "" ? null : Number(crudo);
  if (precio !== null && !(precio >= 0)) return;
  const fila = {
    nombre,
    precio_mensual: precio,
    nota: String(formData.get("nota") ?? "").trim(),
    puntos: String(formData.get("puntos") ?? "")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean),
    destacado: formData.get("destacado") === "on",
    activo: formData.get("activo") === "on",
    orden: Number(formData.get("orden")) | 0,
  };
  if (id) await supabase.from("planes").update(fila).eq("id", id);
  else await supabase.from("planes").insert(fila);
  revalidatePath("/maestro/planes");
  revalidatePath("/");
}

export async function guardarPolitica(clave: string, formData: FormData) {
  const supabase = await exigirSuperadmin();
  const dias = Math.max(1, Math.min(3650, Number(formData.get("dias")) | 0));
  const activa = formData.get("activa") === "on";
  // Activar un borrado permanente exige confirmación explícita
  if (activa && formData.get("confirmo") !== "on") return;
  await supabase.from("politica_retencion").update({ dias, activa }).eq("clave", clave);
  revalidatePath("/maestro/retencion");
}
