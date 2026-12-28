"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { rutaValida } from "@/lib/fotos";
import { crearPreferencia } from "@/lib/mercadopago";
import { comisionStripe, crearSesionStripe } from "@/lib/stripe";
import { crearOrdenPaypal } from "@/lib/paypal";
import { cargarConfig, pagosEnLineaHabilitados } from "@/lib/pagos-config";
import { adminClient } from "@/lib/supabase/admin";
import { hoyISO } from "@/lib/fechas";
import { despacharPush } from "@/lib/push";
import { leerRespuestas, type Estructura, type Respuestas } from "@/lib/cuestionarios";

const TIPOS_VISITA = ["unica", "recurrente", "proveedor"];
const MODOS = ["puerta", "vigilancia", "llamar"];
const PRIORIDADES = ["baja", "media", "alta"];

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const esHora = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
/** Horario opcional capturado con dos campos de hora («De» y «A»); acepta también el texto libre anterior. */
function horarioLibre(f: FormData): string | null {
  const de = texto(f, "horario_de").slice(0, 5);
  const a = texto(f, "horario_a").slice(0, 5);
  if (esHora(de) && esHora(a)) return `${de}–${a}`;
  if (esHora(de)) return `desde ${de}`;
  if (esHora(a)) return `– ${a}`;
  return texto(f, "horario").slice(0, 40) || null;
}

export async function avisarVisita(formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const visitante = texto(formData, "visitante");
  const fecha = texto(formData, "fecha");
  const tipo = texto(formData, "tipo");
  const fallo = (m: string): never => redirect(`/residente/visitas?bloqueo=${encodeURIComponent(m)}`);
  if (!visitante || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !TIPOS_VISITA.includes(tipo)) fallo("Escribe el nombre del visitante y la fecha.");
  // Una visita recurrente lleva rango de fechas y horario: el pase sirve todos esos días dentro del horario.
  let rango: { fecha_hasta: string; hora_desde: string; hora_hasta: string } | null = null;
  if (tipo === "recurrente") {
    const hasta = texto(formData, "fecha_hasta");
    const hd = texto(formData, "hora_desde").slice(0, 5);
    const hh = texto(formData, "hora_hasta").slice(0, 5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta) || !esHora(hd) || !esHora(hh)) fallo("Para una visita recurrente indica el rango de fechas y el horario.");
    if (hasta < fecha) fallo("La fecha final debe ser igual o posterior a la inicial.");
    if ((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${fecha}T12:00:00Z`)) / 86400000 > 92) fallo("El rango de una visita recurrente no puede pasar de 3 meses.");
    if (hh <= hd) fallo("La hora de salida debe ser posterior a la de entrada.");
    rango = { fecha_hasta: hasta, hora_desde: hd, hora_hasta: hh };
  }
  const { error } = await supabase.from("visitas").insert({
    condominio_id: condominioId,
    residente_id: user.id,
    unidad,
    visitante,
    tipo,
    fecha,
    horario: rango ? `${rango.hora_desde}–${rango.hora_hasta}` : horarioLibre(formData),
    vehiculo: texto(formData, "vehiculo") || null,
    ...(rango ?? {}),
  });
  if (error?.code === "P0001") fallo(error.message);
  if (error) fallo("No se pudo generar el pase. Intenta de nuevo.");
  revalidatePath("/residente/visitas");
  revalidatePath("/residente");
}

export async function cancelarVisita(id: string) {
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  // Solo se cancela una visita propia que aún no ingresó (RLS permite actualizar a admin/vigilante,
  // por eso la cancelación del residente pasa por esta acción con filtros estrictos).
  await supabase
    .from("visitas")
    .update({ estado: "cancelada" })
    .eq("id", id)
    .eq("residente_id", user.id)
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente");
  revalidatePath("/residente/visitas");
}

export async function avisarPaquete(formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const modo = texto(formData, "modo");
  const fallo = (m: string): never => redirect(`/residente/visitas?paquete_error=${encodeURIComponent(m)}#paquetes`);
  if (!MODOS.includes(modo)) fallo("Elige cómo recibes el paquete.");
  const { error } = await supabase.from("paquetes").insert({
    condominio_id: condominioId,
    residente_id: user.id,
    unidad,
    mensajeria: texto(formData, "mensajeria") || null,
    guia: texto(formData, "guia") || null,
    fecha_estimada: texto(formData, "fecha_estimada") || null,
    modo,
  });
  if (error?.code === "P0001") fallo(error.message);
  if (error) fallo("No se pudo enviar el aviso del paquete. Intenta de nuevo.");
  revalidatePath("/residente/visitas");
  revalidatePath("/residente");
}

type Pantalla = "/residente" | "/residente/visitas";

function trasResponder(volver: Pantalla, fallo: boolean) {
  revalidatePath("/residente");
  revalidatePath("/residente/visitas");
  if (!fallo) return;
  const mensaje = encodeURIComponent("No se pudo guardar tu respuesta. Intenta de nuevo.");
  redirect(volver === "/residente" ? `/residente?error=${mensaje}` : `/residente/visitas?respuesta_error=${mensaje}#por-confirmar`);
}

/** La casa contesta si ya tiene la entrega. Si dice que no, se queda abierta y, si la caseta ya la había registrado, se avisa a la administración. */
export async function responderEntrega(id: string, recibida: boolean, volver: Pantalla) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("residente_responde_entrega", { p_paquete: id, p_recibida: recibida === true });
  if (!error) await despacharPush().catch(() => 0);
  trasResponder(volver, !!error);
}

/** La casa contesta si su visita ya salió o sigue dentro. */
export async function responderVisita(id: string, yaSalio: boolean) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc(yaSalio === true ? "residente_confirma_salida" : "residente_visita_sigue", { p_visita: id });
  if (!error) await despacharPush().catch(() => 0);
  trasResponder("/residente/visitas", !!error);
}

export async function reportarIncidencia(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const categoria = texto(formData, "categoria");
  const prioridad = texto(formData, "prioridad");
  const volver = (clave: "inc_ok" | "inc_error", m: string): never => redirect(`/residente/comunidad?${clave}=${encodeURIComponent(m)}#incidencias`);
  if (!categoria || !PRIORIDADES.includes(prioridad)) volver("inc_error", "Elige la categoría y la prioridad del reporte.");
  const { error } = await supabase.from("incidencias").insert({
    condominio_id: condominioId,
    reportada_por: user.id,
    categoria,
    ubicacion: texto(formData, "ubicacion") || null,
    descripcion: texto(formData, "descripcion") || null,
    prioridad,
    foto_url: rutaValida(texto(formData, "foto"), condominioId),
  });
  revalidatePath("/residente/comunidad");
  revalidatePath("/residente");
  if (error) volver("inc_error", "No se pudo enviar el reporte. Intenta de nuevo.");
  volver("inc_ok", "Reporte enviado. Aquí mismo verás su seguimiento.");
}

/** El residente responde en el seguimiento de su propia incidencia. */
export async function responderIncidencia(incidenciaId: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const cuerpo = texto(formData, "cuerpo").slice(0, 2000);
  if (!cuerpo) return;
  const { error } = await supabase.from("incidencia_comentarios").insert({ incidencia_id: incidenciaId, condominio_id: condominioId, user_id: user.id, cuerpo, interno: false });
  revalidatePath("/residente/comunidad");
  if (error) redirect(`/residente/comunidad?inc_error=${encodeURIComponent("No se pudo enviar tu mensaje. Intenta de nuevo.")}#incidencias`);
}

export async function solicitarReservacion(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const area = texto(formData, "area");
  const fecha = texto(formData, "fecha");
  const fallo = (m: string): never => redirect(`/residente/comunidad?reserva_error=${encodeURIComponent(m)}#reservaciones`);
  if (!area || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) fallo("Elige el área y la fecha que quieres apartar.");
  const de = texto(formData, "horario_de").slice(0, 5);
  const a = texto(formData, "horario_a").slice(0, 5);
  if (esHora(de) && esHora(a) && a <= de) fallo("La hora final debe ser posterior a la de inicio.");
  const { data: valida } = await supabase.from("areas_reservables").select("id").eq("condominio_id", condominioId).eq("nombre", area).maybeSingle();
  if (!valida) fallo("Esa área ya no está disponible para reservar.");
  const { error } = await supabase.from("reservaciones").insert({
    condominio_id: condominioId,
    residente_id: user.id,
    area,
    fecha,
    horario: horarioLibre(formData),
    // Firma de enterado del reglamento del área; la base la exige si el área tiene reglamento y fija la fecha.
    reglamento_firma: formData.get("enterado") === "on" ? texto(formData, "firma").slice(0, 120) || null : null,
  });
  revalidatePath("/residente/comunidad");
  revalidatePath("/residente");
  if (error) redirect(`/residente/comunidad?reserva_error=${encodeURIComponent(error.code === "P0001" ? error.message : "No se pudo enviar la solicitud. Intenta de nuevo.")}#reservaciones`);
  redirect("/residente/comunidad?reserva_ok=1#reservaciones");
}

/** El residente cancela directamente su apartado (aún sin aprobar). */
export async function cancelarApartado(reservacionId: string) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("cancelar_apartado", { p_id: reservacionId });
  if (!error) await despacharPush();
  for (const ruta of ["/residente/comunidad", "/residente/servicios", "/residente", "/admin/reservaciones", "/admin"]) revalidatePath(ruta);
  if (error) redirect(`/residente/comunidad?reserva_error=${encodeURIComponent(error.code === "P0001" ? error.message : "No se pudo cancelar el apartado. Intenta de nuevo.")}#reservaciones`);
  redirect("/residente/comunidad?reserva_ok=apartado#reservaciones");
}

/** Una reservación aprobada no la cancela el residente: envía la solicitud y el administrador decide. */
export async function solicitarCancelacion(reservacionId: string, formData: FormData) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("solicitar_cancelacion_reservacion", { p_id: reservacionId, p_motivo: texto(formData, "motivo") || null });
  if (!error) await despacharPush();
  revalidatePath("/residente/comunidad");
  if (error) redirect(`/residente/comunidad?reserva_error=${encodeURIComponent(error.code === "P0001" ? error.message : "No se pudo enviar la solicitud. Intenta de nuevo.")}#reservaciones`);
  redirect("/residente/comunidad?reserva_ok=cancelacion#reservaciones");
}

/** El residente avisa que ya entregó el área; el administrador revisa y autoriza el reembolso. */
export async function reportarEntrega(reservacionId: string, formData: FormData) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("reportar_entrega_area", { p_id: reservacionId, p_nota: texto(formData, "nota") || null });
  if (!error) await despacharPush();
  for (const ruta of ["/residente/comunidad", "/admin/reservaciones"]) revalidatePath(ruta);
  if (error) redirect(`/residente/comunidad?reserva_error=${encodeURIComponent(error.code === "P0001" ? error.message : "No se pudo reportar la entrega. Intenta de nuevo.")}#reservaciones`);
  redirect("/residente/comunidad?reserva_ok=entrega#reservaciones");
}

export async function votar(encuestaId: string, opcion: number) {
  const { supabase, user } = await contextoRol(["residente"]);
  const { error } = await supabase
    .from("encuesta_votos")
    .upsert({ encuesta_id: encuestaId, user_id: user.id, opcion }, { onConflict: "encuesta_id,user_id", ignoreDuplicates: true });
  revalidatePath("/residente/comunidad");
  if (error) redirect(`/residente/comunidad?error=${encodeURIComponent("No se pudo registrar tu voto. Intenta de nuevo.")}`);
}

export async function confirmarLectura(comunicadoId: string) {
  const { supabase, user } = await contextoRol(["residente"]);
  const { error } = await supabase
    .from("comunicado_lecturas")
    .upsert({ comunicado_id: comunicadoId, user_id: user.id }, { onConflict: "comunicado_id,user_id", ignoreDuplicates: true });
  revalidatePath("/residente/comunidad");
  if (error) redirect(`/residente/comunidad?error=${encodeURIComponent("No se pudo confirmar la lectura. Intenta de nuevo.")}`);
}

/** Crea el pago y manda al residente al proveedor elegido, usando las cuentas de SU condominio. El monto sale siempre de la base de datos. */
export async function iniciarPago(cuotaId: string, proveedor: "mercadopago" | "stripe" | "paypal" = "mercadopago") {
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  if (!pagosEnLineaHabilitados()) redirect("/residente/perfil?pago=no_disponible");
  if (!["mercadopago", "stripe", "paypal"].includes(proveedor)) redirect("/residente/perfil?pago=error");
  const acceso = await cargarConfig(condominioId, proveedor);
  if (!acceso) redirect("/residente/perfil?pago=no_disponible");
  // Solo los propietarios pagan en línea
  const { data: contacto } = await supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad ?? "" });
  if (((contacto ?? []) as { tipo: string }[])[0]?.tipo !== "propietario") redirect("/residente/perfil?pago=solo_propietarios");

  // Solo cuotas de la unidad del residente, en su condominio y aún sin pagar
  const { data: cuota } = await supabase
    .from("cuotas")
    .select("id, concepto, monto, recargo, monto_pagado, estado")
    .eq("id", cuotaId)
    .eq("condominio_id", condominioId)
    .eq("unidad", unidad ?? "")
    .maybeSingle();
  const saldo = cuota ? Math.round((Number(cuota.monto) + Number(cuota.recargo) - Number(cuota.monto_pagado)) * 100) / 100 : 0;
  if (!cuota || cuota.estado === "pagada" || cuota.estado === "cancelada" || saldo <= 0) redirect("/residente/perfil?pago=invalida");

  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  // En Stripe el residente paga también la comisión, de modo que al condominio le llegue la cuota completa
  const comision = proveedor === "stripe" ? comisionStripe(saldo, acceso.cfg as Parameters<typeof comisionStripe>[1]) : 0;
  const db = adminClient();
  const { data: pago } = await db
    .from("pagos")
    .insert({ condominio_id: condominioId, cuota_id: cuota.id, user_id: user.id, monto: saldo, proveedor, comision })
    .select("id")
    .single();
  if (!pago) redirect("/residente/perfil?pago=error");

  if (proveedor === "paypal") {
    const orden = await crearOrdenPaypal({ pagoId: pago.id, titulo: `${cuota.concepto} · ${condominio.nombre} · Unidad ${unidad}`, monto: saldo, origen }, acceso as Parameters<typeof crearOrdenPaypal>[1]);
    if (!orden) {
      await db.from("pagos").update({ estado: "revisar", detalle: "No se pudo crear la orden en PayPal" }).eq("id", pago.id);
      redirect("/residente/perfil?pago=error");
    }
    await db.from("pagos").update({ paypal_order_id: orden.id }).eq("id", pago.id);
    redirect(orden.url);
  }

  if (proveedor === "stripe") {
    const sesion = await crearSesionStripe(
      { pagoId: pago.id, titulo: `${cuota.concepto} · ${condominio.nombre} · Unidad ${unidad}${comision > 0 ? " (incluye comisión de Stripe)" : ""}`, monto: Math.round((saldo + comision) * 100) / 100, correo: user.email, origen },
      acceso.cfg as Parameters<typeof crearSesionStripe>[1],
    );
    if (!sesion) {
      await db.from("pagos").update({ estado: "revisar", detalle: "No se pudo crear la sesión en Stripe" }).eq("id", pago.id);
      redirect("/residente/perfil?pago=error");
    }
    await db.from("pagos").update({ stripe_session_id: sesion.id }).eq("id", pago.id);
    redirect(sesion.url);
  }

  const pref = await crearPreferencia(
    { pagoId: pago.id, titulo: `${cuota.concepto} · ${condominio.nombre} · Unidad ${unidad}`, monto: saldo, correo: user.email, origen, condominioId },
    acceso.cfg as Parameters<typeof crearPreferencia>[1],
  );
  if (!pref) {
    await db.from("pagos").update({ estado: "revisar", detalle: "No se pudo crear la preferencia en Mercado Pago" }).eq("id", pago.id);
    redirect("/residente/perfil?pago=error");
  }
  await db.from("pagos").update({ mp_preference_id: pref.id }).eq("id", pago.id);
  redirect(pref.url);
}

export async function responderCuestionario(id: string, formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const volver = (m: string): never => redirect(`/residente/cuestionario/${id}?error=${encodeURIComponent(m)}`);
  const { data: c } = await supabase.from("cuestionarios").select("estructura, abierto, cierra_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c || !c.abierto || (c.cierra_en && c.cierra_en < hoyISO())) volver("Esta encuesta ya está cerrada.");
  const leido = leerRespuestas(c!.estructura as Estructura, formData);
  if ("error" in leido) volver(leido.error);
  const { error } = await supabase.from("cuestionario_respuestas").insert({
    cuestionario_id: id,
    condominio_id: condominioId,
    user_id: user.id,
    unidad: String(formData.get("p1") ?? "").trim().slice(0, 20) || unidad,
    respuestas: (leido as { respuestas: Respuestas }).respuestas,
  });
  if (error && error.code === "23505") volver("Ya respondiste esta encuesta. ¡Gracias!");
  if (error && error.message.includes("limite_unidad")) volver("Tu casa ya alcanzó el máximo de 2 respuestas para esta encuesta. ¡Gracias!");
  if (error) volver("No se pudo guardar tu respuesta. Intenta de nuevo.");
  revalidatePath("/residente/comunidad");
  redirect("/residente/comunidad?cuestionario_ok=1");
}
