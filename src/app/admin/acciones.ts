"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { enviarPendientes } from "@/lib/recordatorios";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";
import { rutaValida, urlImagenComunicado } from "@/lib/fotos";
import { correoConfigurado, enviarCorreosEnLote, plantillaComunicado } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";

const ROLES = ["administrador", "vigilante", "residente", "comite", "proveedor", "contador"];
const ESTADOS_INCIDENCIA = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];

/** Los comunicados programados salen con el envío automático diario de las 9:00 hora de México (15:00 UTC, ver vercel.json). */
const HORA_PROGRAMADA_UTC = "15:00:00Z";

export async function publicarComunicado(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/comunicados?${tipo}=${encodeURIComponent(mensaje)}`);
  const titulo = String(formData.get("titulo") ?? "").trim();
  if (!titulo) return;
  const fecha = String(formData.get("programar") ?? "").trim();
  if (fecha && (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha)))) volver("error", "Revisa la fecha de envío.");
  if (fecha && fecha <= hoyISO()) volver("error", "La fecha de envío debe ser a partir de mañana. Para enviarlo hoy, deja la fecha vacía.");
  // Protección contra doble envío: el mismo título no se publica dos veces en un minuto.
  const { data: reciente } = await supabase.from("comunicados").select("id").eq("condominio_id", condominioId).eq("titulo", titulo).gte("creado_en", new Date(Date.now() - 60_000).toISOString()).limit(1);
  if (reciente?.length) return;
  const { error } = await supabase.from("comunicados").insert({
    condominio_id: condominioId,
    autor_id: user.id,
    titulo,
    cuerpo: String(formData.get("cuerpo") ?? "").trim() || null,
    imagen_ruta: rutaValida(String(formData.get("imagen") ?? ""), condominioId),
    confirmar_lectura: formData.get("confirmar") === "on",
    ...(fecha ? { programado_para: `${fecha}T${HORA_PROGRAMADA_UTC}`, programado_correo: formData.get("programar_correo") === "on" } : {}),
  });
  if (error) volver("error", "No se pudo guardar el comunicado. Intenta de nuevo.");
  if (fecha) {
    revalidatePath("/admin/comunicados");
    volver("ok", `Comunicado programado para el ${fechaCorta(`${fecha}T12:00:00Z`)} a las 9:00 a. m. Hasta entonces solo lo ve la administración.`);
  }
  // Aviso dentro de la aplicación (y push al teléfono si está configurado)
  await supabase.rpc("notificar", { p_condominio: condominioId, p_titulo: `Nuevo comunicado: ${titulo}`, p_cuerpo: null, p_url: "/residente/comunidad", p_unidad: null });
  await despacharPush().catch(() => 0);
  revalidatePath("/admin/comunicados");
  revalidatePath("/admin");
}

/** Cancela un comunicado programado que aún no sale: se borra y nadie lo recibe. */
export async function cancelarComunicadoProgramado(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("comunicados").delete().eq("id", id).eq("condominio_id", condominioId).not("programado_para", "is", null).select("id");
  revalidatePath("/admin/comunicados");
  redirect(`/admin/comunicados?${data?.length ? `ok=${encodeURIComponent("Envío cancelado. El comunicado se borró.")}` : `error=${encodeURIComponent("Ese comunicado ya se envió o ya no existe.")}`}`);
}

/** Un mismo comunicado no se puede enviar por correo más de una vez por minuto. */
const ESPERA_ENVIO_MS = 60_000;

/** Envía (o reenvía) un comunicado por correo a todos los usuarios activos del condominio. */
export async function enviarComunicadoPorCorreo(id: string) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const db = adminClient();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/comunicados?${tipo}=${encodeURIComponent(mensaje)}`);
  if (!correoConfigurado()) volver("error", "El envío de correos no está configurado.");
  const { data: c } = await db.from("comunicados").select("titulo, cuerpo, imagen_ruta, correo_enviado_en, programado_para").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) volver("error", "El comunicado ya no existe.");
  if (c!.programado_para) volver("error", "Este comunicado está programado: se enviará solo en su fecha.");
  const previo = c!.correo_enviado_en as string | null;

  // Se reclama el envío antes de mandar: con un doble clic solo uno pasa. Debe haber pasado al menos un minuto del envío anterior.
  const limite = new Date(Date.now() - ESPERA_ENVIO_MS).toISOString();
  const consulta = db.from("comunicados").update({ correo_enviado_en: new Date().toISOString() }).eq("id", id).eq("condominio_id", condominioId);
  const { data: reclamado } = await (previo ? consulta.eq("correo_enviado_en", previo).lte("correo_enviado_en", limite) : consulta.is("correo_enviado_en", null)).select("id");
  if (!reclamado?.length) {
    const falta = previo ? Math.max(1, Math.ceil((ESPERA_ENVIO_MS - (Date.now() - Date.parse(previo))) / 1000)) : 0;
    volver("error", falta ? `Este comunicado se envió hace menos de un minuto. Espera ${falta} segundo${falta === 1 ? "" : "s"} para reenviarlo.` : "Este comunicado ya se está enviando.");
  }

  // La notificación dentro de la app solo sale la primera vez; los reenvíos son solo por correo.
  if (!previo) {
    await supabase.rpc("notificar", { p_condominio: condominioId, p_titulo: c!.titulo, p_cuerpo: c!.cuerpo ? c!.cuerpo.slice(0, 140) : "Entra a la aplicación para leer el comunicado.", p_url: "/residente/comunidad", p_unidad: null });
    await despacharPush().catch(() => 0);
  }
  const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("estado", "activo");
  const ids = [...new Set((insc ?? []).map((i) => i.user_id))];
  const { data: perfiles } = ids.length ? await db.from("perfiles").select("nombre, correo").in("id", ids) : { data: [] };
  const correos = (perfiles ?? [])
    .filter((p) => p.correo)
    .map((p) => {
      const m = plantillaComunicado({ condominio: condominio.nombre, nombre: p.nombre ?? "", titulo: c!.titulo, cuerpo: c!.cuerpo, imagenUrl: urlImagenComunicado(c!.imagen_ruta) });
      return { para: p.correo as string, asunto: m.asunto, html: m.html };
    });
  const { enviados } = await enviarCorreosEnLote(correos, await responderA(condominioId));
  if (enviados === 0) {
    // Nada salió: se devuelve la marca anterior para poder intentarlo de nuevo.
    await db.from("comunicados").update({ correo_enviado_en: previo }).eq("id", id);
    volver("error", "No se pudo enviar el correo. Intenta de nuevo en un momento.");
  }
  revalidatePath("/admin/comunicados");
  volver("ok", `Comunicado enviado por correo a ${enviados} persona${enviados === 1 ? "" : "s"}.`);
}

export async function resolverReservacion(id: string, estado: "aprobada" | "rechazada") {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase
    .from("reservaciones")
    .update({ estado })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "solicitada");
  await refrescarReservaciones();
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Aparta un lugar para una junta de la Mesa Directiva: sin casa, sin cuota y sin firma. La base exige el rol de administrador. */
export async function apartarMesaDirectiva(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string, ver = ""): never => redirect(`/admin/reservaciones?${ver}${tipo}=${encodeURIComponent(mensaje)}`);
  const leer = (k: string) => String(formData.get(k) ?? "").trim();
  const area = leer("area");
  const fecha = leer("fecha");
  const de = leer("horario_de").slice(0, 5);
  const a = leer("horario_a").slice(0, 5);
  const motivo = leer("motivo").slice(0, 80);
  if (!area || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) volver("error", "Indica el lugar y una fecha válida.");
  if (!motivo) volver("error", "Escribe para qué se aparta.");
  if (!HORA.test(de) || !HORA.test(a) || a <= de) volver("error", "Revisa el horario: la hora final debe ser posterior a la de inicio.");
  const { data, error } = await supabase
    .from("reservaciones")
    .insert({ condominio_id: condominioId, residente_id: user.id, area, fecha, horario: `${de}–${a}`, estado: "aprobada", mesa_directiva: true, motivo })
    .select("id");
  if (error) volver("error", error.code === "P0001" ? error.message : "No se pudo apartar el lugar. Intenta de nuevo.");
  await refrescarReservaciones();
  // Sin renglón nuevo: la base ignoró un doble toque y el apartado ya estaba guardado.
  volver("ok", data?.length ? `${area} quedó apartado para la Mesa Directiva el ${fechaCorta(`${fecha}T12:00:00`)}, de ${de} a ${a}.` : "Ese apartado ya estaba guardado.", "ver=todas&");
}

/** Solo el administrador edita una reservación: área, fecha, horario y si es apartado o reservación. */
export async function editarReservacion(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/reservaciones?${tipo}=${encodeURIComponent(mensaje)}`);
  const area = String(formData.get("area") ?? "").trim();
  const fecha = String(formData.get("fecha") ?? "");
  const horario = String(formData.get("horario") ?? "").trim().slice(0, 40) || null;
  const estado = String(formData.get("estado") ?? "");
  if (estado !== "solicitada" && estado !== "aprobada") volver("error", "Elige si es apartado o reservación.");
  if (!area || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) volver("error", "Indica el área y una fecha válida.");
  const { data: r } = await supabase.from("reservaciones").select("area, fecha, horario, estado, unidad").eq("id", id).eq("condominio_id", condominioId).in("estado", ["solicitada", "aprobada"]).maybeSingle();
  if (!r) volver("error", "La reservación ya no se puede editar.");
  const previo = r!;
  if (area !== previo.area) {
    const { data: valida } = await supabase.from("areas_reservables").select("id").eq("condominio_id", condominioId).eq("nombre", area).maybeSingle();
    if (!valida) volver("error", "Esa área no está configurada.");
  }
  if (fecha !== previo.fecha && fecha < hoyISO()) volver("error", "La nueva fecha no puede ser anterior a hoy.");
  const { data: ocupada } = await supabase.from("reservaciones").select("id").eq("condominio_id", condominioId).eq("area", area).eq("fecha", fecha).in("estado", ["solicitada", "aprobada"]).neq("id", id).limit(1);
  if (ocupada?.length) volver("error", "Esa fecha ya está reservada para esta área.");
  const cambioDatos = area !== previo.area || fecha !== previo.fecha || horario !== previo.horario;
  if (!cambioDatos && estado === previo.estado) volver("ok", "No hubo cambios.");
  const { error } = await supabase.from("reservaciones").update({ area, fecha, horario, estado, ...(fecha !== previo.fecha ? { recordatorio_enviado_en: null } : {}) }).eq("id", id).eq("condominio_id", condominioId);
  if (error) volver("error", "No se pudo guardar el cambio. Intenta de nuevo.");
  // Al pasar a reservación el aviso lo envía la base; los demás cambios se avisan aquí, solo a su unidad.
  if (previo.unidad && !(estado === "aprobada" && previo.estado !== "aprobada")) {
    await supabase.rpc("notificar", {
      p_condominio: condominioId,
      p_titulo: "Tu reservación fue modificada",
      p_cuerpo: `${area} · ${fecha}${horario ? ` · ${horario}` : ""} · ${estado === "aprobada" ? "reservación" : "apartado"}`,
      p_url: "/residente/comunidad",
      p_unidad: previo.unidad,
    });
  }
  await refrescarReservaciones();
  volver("ok", "Reservación actualizada.");
}

/** Solo el administrador cancela una reservación (a solicitud del residente o por decisión propia). */
export async function cancelarReservacion(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("reservaciones").update({ estado: "cancelada" }).eq("id", id).eq("condominio_id", condominioId).in("estado", ["solicitada", "aprobada"]);
  await refrescarReservaciones();
}

/** No se acepta la solicitud de cancelación: la reservación sigue vigente. */
export async function mantenerReservacion(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("reservaciones").update({ cancelacion_solicitada_en: null, cancelacion_motivo: null }).eq("id", id).eq("condominio_id", condominioId).in("estado", ["solicitada", "aprobada"]);
  await refrescarReservaciones();
}

/** Revisión de la entrega del área: autoriza el reembolso (queda como saldo a favor de la unidad) o lo retiene. */
export async function resolverEntrega(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/reservaciones?${tipo}=${encodeURIComponent(mensaje)}`);
  const retener = formData.get("decision") === "retener";
  const monto = retener ? 0 : Number(String(formData.get("monto") ?? "").trim());
  if (!Number.isFinite(monto) || monto < 0) volver("error", "Revisa el monto del reembolso.");
  const { error } = await supabase.rpc("resolver_entrega_area", { p_id: id, p_monto: monto, p_motivo: String(formData.get("motivo") ?? "").trim() || null });
  if (!error) await despacharPush();
  await refrescarReservaciones();
  for (const ruta of ["/admin/cobranza", "/residente/perfil"]) revalidatePath(ruta);
  if (error) volver("error", error.code === "P0001" ? error.message : "No se pudo guardar la revisión de la entrega.");
  volver("ok", monto > 0 ? "Reembolso autorizado: quedó como saldo a favor de la unidad." : "Reembolso retenido.");
}

/** Reservación cancelada con cuota ya pagada: el administrador decide cuánto devolver; queda como saldo a favor. */
export async function resolverCancelacion(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/reservaciones?${tipo}=${encodeURIComponent(mensaje)}`);
  const retener = formData.get("decision") === "retener";
  const monto = retener ? 0 : Number(String(formData.get("monto") ?? "").trim());
  if (!Number.isFinite(monto) || monto < 0) volver("error", "Revisa el monto a devolver.");
  const { error } = await supabase.rpc("resolver_cancelacion_reserva", { p_id: id, p_monto: monto, p_motivo: String(formData.get("motivo") ?? "").trim() || null });
  if (!error) await despacharPush();
  await refrescarReservaciones();
  for (const ruta of ["/admin/cobranza", "/residente/perfil"]) revalidatePath(ruta);
  if (error) volver("error", error.code === "P0001" ? error.message : "No se pudo guardar la devolución.");
  volver("ok", monto > 0 ? "Devolución autorizada: quedó como saldo a favor de la unidad. Regístrala cuando entregues el dinero." : "Se registró que el pago no se devuelve.");
}

/** El administrador registra que ya devolvió el dinero: sale de la cuenta y se resta de los ingresos. */
export async function registrarDevolucion(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/admin/reservaciones?${tipo}=${encodeURIComponent(mensaje)}`);
  const fecha = String(formData.get("fecha") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoyISO()) volver("error", "Revisa la fecha de la devolución.");
  const { error } = await supabase.rpc("registrar_devolucion_reserva", {
    p_id: id,
    p_fecha: fecha,
    p_cuenta: String(formData.get("cuenta") ?? "").trim() || null,
    p_referencia: String(formData.get("referencia") ?? "").trim() || null,
  });
  if (!error) await despacharPush();
  await refrescarReservaciones();
  for (const ruta of ["/admin/cobranza", "/admin/finanzas", "/residente/perfil"]) revalidatePath(ruta);
  if (error) volver("error", error.code === "P0001" ? error.message : "No se pudo registrar la devolución.");
  volver("ok", "Devolución registrada.");
}

async function refrescarReservaciones() {
  await despacharPush();
  for (const ruta of ["/admin/reservaciones", "/admin", "/admin/servicios", "/residente/comunidad", "/residente/servicios", "/residente"]) revalidatePath(ruta);
}

export async function cambiarIncidencia(id: string, estado: string) {
  if (!ESTADOS_INCIDENCIA.includes(estado)) return;
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("incidencias").update({ estado }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath("/admin/incidencias");
  revalidatePath("/admin");
}

export async function asignarProveedor(incidenciaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const proveedorId = String(formData.get("proveedor") ?? "");
  if (!proveedorId) return;
  // El proveedor debe tener una inscripción activa en este condominio.
  const { data: ins } = await supabase
    .from("inscripciones")
    .select("id")
    .eq("condominio_id", condominioId)
    .eq("user_id", proveedorId)
    .eq("rol", "proveedor")
    .eq("estado", "activo")
    .limit(1);
  if (!ins?.length) return;
  await supabase
    .from("incidencias")
    .update({ proveedor_id: proveedorId, estado: "asignada" })
    .eq("id", incidenciaId)
    .eq("condominio_id", condominioId)
    .in("estado", ["nueva", "asignada"]);
  revalidatePath("/admin/incidencias");
}

export async function crearCuota(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  // Desde el estado de cuenta de una unidad vuelve ahí; si no, a Cobranza.
  const pedida = String(formData.get("volver") ?? "");
  const ruta = /^\/admin\/cobranza\/unidad\/[^/?#]+$/.test(pedida) ? pedida : "/admin/cobranza";
  const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`${ruta}?${tipo}=${encodeURIComponent(mensaje)}`);
  const unidad = String(formData.get("unidad") ?? "").trim();
  const concepto = String(formData.get("concepto") ?? "").trim();
  const monto = Number(formData.get("monto"));
  const vence = String(formData.get("vence") ?? "");
  const tipo = String(formData.get("tipo") ?? "extraordinaria");
  if (!unidad || !concepto || !(monto > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(vence)) volver("error", "Completa la unidad, el concepto, el monto y la fecha de vencimiento.");
  if (!["ordinaria", "fondo_reserva", "extraordinaria"].includes(tipo)) volver("error", "Tipo de cuota inválido.");
  const { data: existe } = await supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("numero", unidad).maybeSingle();
  if (!existe) volver("error", `La unidad ${unidad} no existe en este condominio.`);
  const { error } = await supabase.from("cuotas").insert({ condominio_id: condominioId, unidad, concepto, monto, vence, periodo: `${vence.slice(0, 7)}-01`, tipo });
  if (error) {
    volver("error", error.code === "23505" ? `La unidad ${unidad} ya tiene una cuota de ese tipo para el mes ${vence.slice(0, 7)}. Si es un cargo adicional, elige el tipo «Extraordinaria / otro cargo».` : "No se pudo crear la cuota. Intenta de nuevo.");
  }
  revalidatePath("/admin/cobranza");
  revalidatePath(ruta);
  revalidatePath("/admin");
  volver("ok", `Cuota creada para la unidad ${unidad} (${concepto}, $${monto.toFixed(2)}).${ruta === "/admin/cobranza" ? " Búscala en Cobranza con el filtro «Todas» o «Con saldo»." : ""}`);
}

export async function invitarUsuario(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const rol = String(formData.get("rol") ?? "");
  if (!ROLES.includes(rol)) return;
  await supabase.from("invitaciones").insert({
    condominio_id: condominioId,
    rol,
    unidad: String(formData.get("unidad") ?? "").trim() || null,
  });
  revalidatePath("/admin/usuarios");
}

export async function crearTicket(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const asunto = String(formData.get("asunto") ?? "").trim();
  if (!asunto) return;
  await supabase.from("tickets").insert({
    condominio_id: condominioId,
    creado_por: user.id,
    asunto,
    descripcion: String(formData.get("descripcion") ?? "").trim() || null,
  });
  revalidatePath("/admin/soporte");
}

export async function guardarReglas(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const dias = Math.min(30, Math.max(0, Number(formData.get("dias_antes")) | 0));
  const canales = ["correo", "whatsapp", "push"].filter((c) => formData.get(`canal_${c}`) === "on");
  // El comunicado mensual debe ser uno del propio condominio
  const pedido = String(formData.get("comunicado_mensual_id") ?? "");
  const { data: com } = pedido ? await supabase.from("comunicados").select("id").eq("id", pedido).eq("condominio_id", condominioId).maybeSingle() : { data: null };
  const comunicadoId = (com?.id as string | undefined) ?? null;
  await supabase.from("cobranza_reglas").upsert({
    condominio_id: condominioId,
    activa: formData.get("activa") === "on",
    dias_antes: dias,
    canales: canales.length ? canales : ["correo"],
    recargo_tipo: ["ninguno", "porcentaje", "fijo", "fijo_unico"].includes(String(formData.get("recargo_tipo"))) ? String(formData.get("recargo_tipo")) : "ninguno",
    recargo_valor: Math.max(0, Number(formData.get("recargo_valor")) || 0),
    dias_gracia: Math.min(90, Math.max(0, Number(formData.get("dias_gracia")) | 0)),
    auto_generar_cuotas: formData.get("auto_generar_cuotas") === "on",
    dia_generacion: Math.min(28, Math.max(1, Number(formData.get("dia_generacion")) | 0 || 1)),
    dia_vencimiento: Math.min(28, Math.max(1, Number(formData.get("dia_vencimiento")) | 0 || 10)),
    auto_recargos: formData.get("auto_recargos") === "on",
    // Los recordatorios diarios por cuota se sustituyeron por los envíos mensuales de abajo.
    auto_recordatorios: false,
    envio_comunicado: formData.get("envio_comunicado") === "on",
    comunicado_mensual_id: comunicadoId,
    envio_estado_cuenta: formData.get("envio_estado_cuenta") === "on",
    envio_estado_banco: formData.get("envio_estado_banco") === "on",
    envio_firma_aviso: formData.get("envio_firma_aviso") === "on",
    actualizado_en: new Date().toISOString(),
  });
  revalidatePath("/admin/cobranza/automatizada");
  revalidatePath("/admin");
}

/**
 * Genera los recordatorios que corresponden hoy: «previo» a cuotas que vencen dentro de la
 * ventana y «vencida» a las ya vencidas. No hay proveedor de envío conectado, así que quedan
 * como «pendiente_envio». Es idempotente por (cuota, tipo, canal).
 */
export async function ejecutarCobranza() {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const { data: reglas } = await supabase
    .from("cobranza_reglas")
    .select("*")
    .eq("condominio_id", condominioId)
    .maybeSingle();
  if (reglas && !reglas.activa) return;
  const dias = reglas?.dias_antes ?? 3;
  const canales: string[] = reglas?.canales ?? ["correo"];

  const hoy = hoyISO();
  const limite = new Date(`${hoy}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + dias);
  const hasta = limite.toISOString().slice(0, 10);

  const { data: cuotas } = await supabase
    .from("cuotas")
    .select("id, vence, estado, monto, recargo, monto_pagado")
    .eq("condominio_id", condominioId)
    .not("estado", "in", "(pagada,cancelada)")
    .lte("vence", hasta);

  const filas = (cuotas ?? []).flatMap((c) =>
    canales.map((canal) => ({
      condominio_id: condominioId,
      cuota_id: c.id,
      tipo: c.vence < hoy ? "vencida" : "previo",
      canal,
    })),
  );
  if (filas.length)
    await supabase
      .from("cobranza_recordatorios")
      .upsert(filas, { onConflict: "cuota_id,tipo,canal", ignoreDuplicates: true });
  await enviarPendientes(supabase, condominioId, condominio.nombre);
  revalidatePath("/admin/cobranza/automatizada");
}
