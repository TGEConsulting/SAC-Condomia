"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

import { CLAVES_MODULOS, modulosDePlan, PLANES_CONDOMINIO } from "@/lib/modulos";
import { ajustarPrecio, ajustarPreciosDelPlan, cancelarAhora, cancelarAlFinal } from "@/lib/suscripciones";
import { ajustarPreciosMercado } from "@/lib/mercado-suscripcion";

const ROLES = ["administrador", "vigilante", "residente", "comite", "proveedor", "contador"];
const PLANES = PLANES_CONDOMINIO;

/** Regresa a la pantalla con el resultado en la dirección (?ok=… o ?error=…), que la página muestra con <Aviso>. */
function volver(ruta: string, tipo: "ok" | "error", mensaje: string): never {
  redirect(`${ruta}?${tipo}=${encodeURIComponent(mensaje)}`);
}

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
  if (!nombre || !PLANES.includes(plan)) volver("/maestro", "error", "Escribe el nombre y elige un plan válido.");
  const { error } = await supabase.from("condominios").insert({ nombre, plan, unidades, modulos: modulosDePlan(plan) });
  if (error) volver("/maestro", "error", "No se pudo crear el condominio. Intenta de nuevo.");
  revalidatePath("/maestro");
  volver("/maestro", "ok", `Condominio «${nombre}» creado.`);
}

/** Cambia el plan y deja los módulos tal como los incluye ese plan (después se pueden ajustar uno por uno). */
export async function cambiarPlan(id: string, formData: FormData) {
  const plan = String(formData.get("plan") ?? "");
  const ruta = `/maestro/condominios/${id}`;
  if (!PLANES.includes(plan)) volver(ruta, "error", "Elige un plan válido.");
  const supabase = await exigirSuperadmin();
  const { error } = await supabase.from("condominios").update({ plan, modulos: modulosDePlan(plan) }).eq("id", id);
  if (error) volver(ruta, "error", "No se pudo aplicar el plan. Intenta de nuevo.");
  // Si el condominio paga suscripción, el cobro sigue al nuevo plan desde el siguiente periodo.
  const cobro = await ajustarPrecio(id);
  revalidatePath("/maestro");
  revalidatePath(ruta);
  const nota =
    cobro === "ajustado"
      ? " La suscripción se cobrará con el precio del nuevo plan desde el siguiente periodo."
      : cobro === "a_la_medida"
        ? " Ojo: el nuevo plan no tiene precio, así que la suscripción sigue cobrando el precio anterior. Cancélala si ya no aplica."
        : cobro === "error"
          ? " No se pudo ajustar la suscripción en Stripe; vuelve a aplicar el plan para reintentar."
          : "";
  volver(ruta, cobro === "error" ? "error" : "ok", `Plan aplicado: los módulos quedaron como los incluye el plan.${nota}`);
}

export async function cambiarEstatus(id: string, estatus: "activo" | "suspendido") {
  const supabase = await exigirSuperadmin();
  const { error } = await supabase.from("condominios").update({ estatus }).eq("id", id);
  if (error) volver("/maestro", "error", "No se pudo cambiar el estatus del condominio.");
  revalidatePath("/maestro");
  revalidatePath(`/maestro/condominios/${id}`);
  volver("/maestro", "ok", estatus === "activo" ? "Condominio reactivado." : "Condominio suspendido.");
}

export async function alternarModulo(id: string, modulo: string, activo: boolean) {
  const ruta = `/maestro/condominios/${id}`;
  if (!CLAVES_MODULOS.includes(modulo)) volver(ruta, "error", "Módulo desconocido.");
  const supabase = await exigirSuperadmin();
  const { data } = await supabase.from("condominios").select("modulos").eq("id", id).single();
  if (!data) volver(ruta, "error", "No se encontró el condominio.");
  const { error } = await supabase
    .from("condominios")
    .update({ modulos: { ...(data.modulos as Record<string, boolean>), [modulo]: activo } })
    .eq("id", id);
  if (error) volver(ruta, "error", "No se pudo cambiar el módulo. Intenta de nuevo.");
  revalidatePath(ruta);
}

export async function crearInvitacion(id: string, formData: FormData) {
  const supabase = await exigirSuperadmin();
  const rol = String(formData.get("rol") ?? "");
  const unidad = String(formData.get("unidad") ?? "").trim() || null;
  const ruta = `/maestro/condominios/${id}`;
  if (!ROLES.includes(rol)) volver(ruta, "error", "Elige un rol válido.");
  const { error } = await supabase.from("invitaciones").insert({ condominio_id: id, rol, unidad });
  if (error) volver(ruta, "error", "No se pudo generar el código. Intenta de nuevo.");
  revalidatePath(ruta);
  volver(ruta, "ok", "Código de invitación generado.");
}

export async function revocarInscripcion(inscripcionId: string) {
  const supabase = await exigirSuperadmin();
  const { error } = await supabase.from("inscripciones").update({ estado: "revocado" }).eq("id", inscripcionId);
  if (error) volver("/maestro/inscripciones", "error", "No se pudo revocar el acceso. Intenta de nuevo.");
  revalidatePath("/maestro/inscripciones");
  volver("/maestro/inscripciones", "ok", "Acceso revocado.");
}

export async function cambiarTicket(id: string, estado: "abierto" | "en_proceso" | "resuelto") {
  const supabase = await exigirSuperadmin();
  const { error } = await supabase.from("tickets").update({ estado }).eq("id", id);
  if (error) volver("/maestro/soporte", "error", "No se pudo cambiar el estado del ticket.");
  revalidatePath("/maestro/soporte");
}

export async function atenderDemo(id: string) {
  const supabase = await exigirSuperadmin();
  const { error } = await supabase.from("solicitudes_demo").update({ atendida: true }).eq("id", id);
  if (error) volver("/maestro/demos", "error", "No se pudo marcar la solicitud como atendida.");
  revalidatePath("/maestro/demos");
}

export async function guardarPlan(id: string | null, formData: FormData) {
  const supabase = await exigirSuperadmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (nombre.length < 2) volver("/maestro/planes", "error", "El nombre del plan debe tener al menos 2 letras.");
  const crudo = String(formData.get("precio") ?? "").trim();
  const precio = crudo === "" ? null : Number(crudo);
  if (precio !== null && !(precio >= 0)) volver("/maestro/planes", "error", "El precio debe ser un número igual o mayor que cero.");
  const crudoAnual = String(formData.get("precio_anual") ?? "").trim();
  const precioAnual = crudoAnual === "" ? null : Number(crudoAnual);
  if (precioAnual !== null && !(precioAnual >= 0)) volver("/maestro/planes", "error", "El precio anual debe ser un número igual o mayor que cero.");
  const clave = String(formData.get("clave") ?? "");
  if (clave && !PLANES.includes(clave)) volver("/maestro/planes", "error", "Elige un paquete de módulos válido.");
  const fila = {
    nombre,
    clave: clave || null,
    precio_mensual: precio,
    precio_anual: precioAnual,
    nota: String(formData.get("nota") ?? "").trim(),
    puntos: String(formData.get("puntos") ?? "")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean),
    destacado: formData.get("destacado") === "on",
    activo: formData.get("activo") === "on",
    orden: Number(formData.get("orden")) | 0,
  };
  const { error } = id ? await supabase.from("planes").update(fila).eq("id", id) : await supabase.from("planes").insert(fila);
  if (error) volver("/maestro/planes", "error", error.code === "23505" ? "Ese paquete ya está ligado a otro plan." : "No se pudo guardar el plan. Intenta de nuevo.");
  // Las suscripciones vivas de este paquete se cobran con el nuevo precio desde su siguiente periodo.
  const cobro = clave ? await ajustarPreciosDelPlan(clave) : { ajustadas: 0, errores: 0 };
  revalidatePath("/maestro/planes");
  revalidatePath("/");
  if (cobro.errores) volver("/maestro/planes", "error", `Plan «${nombre}» guardado, pero ${cobro.errores} suscripción(es) no se pudieron ajustar en Stripe. Guarda de nuevo para reintentar.`);
  volver("/maestro/planes", "ok", `Plan «${nombre}» guardado.${cobro.ajustadas ? ` ${cobro.ajustadas} suscripción(es) se cobrarán con el nuevo precio desde su siguiente periodo.` : ""}`);
}

export async function guardarPolitica(clave: string, formData: FormData) {
  const supabase = await exigirSuperadmin();
  const dias = Math.max(1, Math.min(3650, Number(formData.get("dias")) | 0));
  const activa = formData.get("activa") === "on";
  // Activar un borrado permanente exige confirmación explícita
  if (activa && formData.get("confirmo") !== "on")
    volver("/maestro/retencion", "error", `No se guardó «${clave}»: para activar el borrado automático marca «Entiendo que el borrado es permanente».`);
  const { error } = await supabase.from("politica_retencion").update({ dias, activa }).eq("clave", clave);
  if (error) volver("/maestro/retencion", "error", "No se pudo guardar la política. Intenta de nuevo.");
  revalidatePath("/maestro/retencion");
  volver("/maestro/retencion", "ok", `Política «${clave}» guardada: ${dias} días, ${activa ? "activa" : "desactivada"}.`);
}

/** Suscripción de un condominio desde el Panel maestro: cancelar al final del periodo, reanudar o cancelar ya. */
export async function gestionarSuscripcion(id: string, accion: "al_final" | "reanudar" | "ahora") {
  await exigirSuperadmin();
  const ruta = `/maestro/condominios/${id}`;
  const r = accion === "ahora" ? await cancelarAhora(id) : await cancelarAlFinal(id, accion === "al_final");
  revalidatePath("/maestro");
  revalidatePath(ruta);
  if (!r.ok) volver(ruta, "error", r.error);
  volver(
    ruta,
    "ok",
    accion === "ahora" ? "Suscripción cancelada: el condominio quedó suspendido." : accion === "al_final" ? "La suscripción termina al final del periodo pagado." : "La suscripción sigue activa.",
  );
}

/** Precio mensual (sin IVA) de la suscripción que paga cada vecino vendedor para publicar en el Mercado vecinal. */
export async function guardarPrecioMercado(formData: FormData) {
  const supabase = await exigirSuperadmin();
  const crudo = String(formData.get("precio") ?? "").trim();
  const precio = crudo === "" ? null : Number(crudo);
  if (precio !== null && !(precio > 0)) volver("/maestro/planes", "error", "El precio del Mercado vecinal debe ser mayor que cero, o vacío para «por definir».");
  const { error } = await supabase
    .from("mercado_config")
    .update({ precio_mensual: precio, nota: String(formData.get("nota") ?? "").trim().slice(0, 200), actualizado_en: new Date().toISOString() })
    .eq("id", true);
  if (error) volver("/maestro/planes", "error", "No se pudo guardar el precio del Mercado vecinal.");
  // Las suscripciones vivas de los vendedores se cobran con el nuevo precio desde su siguiente mes.
  const cobro = await ajustarPreciosMercado();
  revalidatePath("/maestro/planes");
  if (cobro.errores) volver("/maestro/planes", "error", `Precio guardado, pero ${cobro.errores} suscripción(es) de vendedores no se pudieron ajustar en Stripe. Guarda de nuevo para reintentar.`);
  volver(
    "/maestro/planes",
    "ok",
    precio === null ? "Mercado vecinal: precio «por definir». Nadie puede pagar la suscripción todavía." : `Mercado vecinal: precio guardado.${cobro.ajustadas ? ` ${cobro.ajustadas} suscripción(es) se cobrarán con el nuevo precio desde su siguiente mes.` : ""}`,
  );
}
