"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { reglaDeLlamada, respuestaTardia } from "@/app/interfon/datos";
import { hoyISO } from "@/lib/fechas";
import { rutaValida } from "@/lib/fotos";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";
import { correoConfigurado, enviarCorreo, escapar, URL_SITIO } from "@/lib/envio";
import { enviarSOSWhatsApp } from "@/lib/whatsapp";

const POR_VIGILANTE = ["vigilante"] as const;
const ES_ID = /^[0-9a-f-]{36}$/i;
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

export async function registrarEntrada(id: string, formData?: FormData) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const placa = rutaValida(String(formData?.get("foto_placa") ?? ""), condominioId);
  const volver = String(formData?.get("volver") ?? "") === "/vigilante/visitas" ? "/vigilante/visitas" : "/vigilante/validar";
  // Un pase recurrente sirve todos los días de su rango: cada entrada queda como un registro propio y el pase sigue vigente.
  const { data: pase } = await supabase.from("visitas").select("fecha_hasta").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (pase?.fecha_hasta) {
    const { error } = await supabase.rpc("registrar_entrada_recurrente", { p_pase: id, p_foto_placa: placa });
    if (!error) await despacharPush().catch(() => 0); // el aviso de ingreso llega al teléfono del residente
    revalidatePath("/vigilante/bitacora");
    redirect(error ? `${volver}?error=${encodeURIComponent(error.code === "P0001" ? error.message : "No se pudo registrar la entrada.")}` : `${volver}?ok=1`);
  }
  // Un pase solo sirve una vez y únicamente el día para el que fue emitido.
  const { data } = await supabase
    .from("visitas")
    .update({ estado: "ingreso", ingreso_en: new Date().toISOString(), ...(placa ? { foto_placa: placa } : {}) })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "pendiente")
    .eq("fecha", hoyISO())
    .select("id");
  if (data?.length) await despacharPush().catch(() => 0);
  revalidatePath("/vigilante/bitacora");
  redirect(data?.length ? `${volver}?ok=1` : `${volver}?error=1`);
}

/** La visita se retira: deja de aparecer en el módulo del vigilante; queda en la bitácora del administrador. */
export async function registrarSalida(id: string, formData?: FormData) {
  const { supabase } = await contextoRol([...POR_VIGILANTE]);
  const { error } = await supabase.rpc("registrar_salida_visita", { p_visita: id });
  revalidatePath("/vigilante/salidas");
  const pedido = String(formData?.get("volver") ?? "");
  if (pedido === "/vigilante/validar") redirect(`/vigilante/validar?${error ? `perror=${encodeURIComponent("No se pudo registrar la salida. Intenta de nuevo.")}` : `pok=${encodeURIComponent("Salida registrada en la bitácora.")}`}`);
  revalidatePath("/vigilante/visitas");
  const volver = pedido === "/vigilante" || pedido === "/vigilante/visitas" ? pedido : "/vigilante/salidas";
  redirect(`${volver}?salida=${error ? "error" : "1"}`);
}

/** La caseta reporta una incidencia; llega a la mesa de ayuda de la administración marcada como de vigilancia. */
export async function reportarIncidenciaVigilante(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const categoria = String(formData.get("categoria") ?? "").trim().slice(0, 80);
  const prioridad = String(formData.get("prioridad") ?? "");
  const descripcion = String(formData.get("descripcion") ?? "").trim().slice(0, 2000);
  if (!categoria || !descripcion || !["baja", "media", "alta"].includes(prioridad)) redirect("/vigilante/incidencias?error=1");
  const { error } = await supabase.from("incidencias").insert({
    condominio_id: condominioId,
    reportada_por: user.id,
    origen: "vigilancia",
    categoria,
    prioridad,
    ubicacion: String(formData.get("ubicacion") ?? "").trim().slice(0, 120) || null,
    descripcion,
    foto_url: rutaValida(String(formData.get("foto") ?? ""), condominioId),
  });
  revalidatePath("/admin/incidencias");
  redirect(error ? "/vigilante/incidencias?error=1" : "/vigilante/incidencias?ok=1");
}

export async function visitaSinQr(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const visitante = String(formData.get("visitante") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const unidad = String(formData.get("unidad") ?? "").trim();
  const aPie = formData.get("a_pie") === "on";
  const placa = String(formData.get("vehiculo") ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  // Llamada del interfón con la que la casa autorizó. La base comprueba que sea de esa casa, vigente y sin usar.
  let llamada = String(formData.get("llamada") ?? "");
  // Nadie contestó y la regla de la casa deja registrar. La base comprueba la regla y deja la entrada ligada a esa llamada, sin autorizarla.
  const perdida = String(formData.get("sin_respuesta") ?? "");
  const conPerdida = ES_ID.test(perdida);
  let conLlamada = ES_ID.test(llamada);
  const error = (m: string) => redirect("/vigilante/sin-qr?error=" + encodeURIComponent(m) + (conLlamada ? `&llamada=${llamada}` : conPerdida ? `&sin_respuesta=${perdida}` : ""));
  if (!visitante || !unidad) error("Faltan el nombre del visitante o el número de casa.");
  if (visitante.split(" ").filter((p) => p.length >= 2).length < 2) error("Escribe el nombre y el apellido del visitante.");
  if (!aPie && !/^[A-Z0-9\- ]{5,10}$/.test(placa)) error("Falta el número de placa. Si la visita llega a pie, márcalo en el formulario.");
  if (!/^[0-9]{1,3}$/.test(unidad)) error("La unidad debe ser solo el número de casa, sin letras ni comas (por ejemplo 53).");
  const { data: validas } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  if (!((validas ?? []) as string[]).map(String).includes(unidad)) error(`La unidad ${unidad} no existe en este condominio.`);
  // Sin QR no hay pase que respalde al visitante: la foto de su INE es obligatoria
  const ine = rutaValida(String(formData.get("foto_ine") ?? ""), condominioId);
  if (!ine) error("Falta la foto de la INE del visitante. Tómala antes de registrar la entrada.");
  if (conPerdida && !conLlamada) {
    const tarde = await respuestaTardia(supabase, condominioId, perdida);
    if (tarde?.estado === "no_autorizada") redirect(`/vigilante/interfon/llamada/${perdida}`);
    // Autorizó tarde: la entrada gasta esa autorización, para que no sirva para alguien más.
    if (tarde?.estado === "autorizada" && tarde.unidad === unidad) [llamada, conLlamada] = [perdida, true];
  }
  const { error: fallo } = await supabase.from("visitas").insert({
    condominio_id: condominioId,
    registrada_por: user.id,
    unidad,
    visitante,
    vehiculo: aPie ? "A pie" : placa,
    foto_placa: rutaValida(String(formData.get("foto_placa") ?? ""), condominioId),
    foto_ine: ine,
    tipo: "unica",
    fecha: hoyISO(),
    estado: "ingreso",
    ingreso_en: new Date().toISOString(),
    ...(conLlamada ? { interfon_llamada_id: llamada } : conPerdida ? { interfon_regla_id: perdida } : {}),
  });
  if (fallo) error((conLlamada || conPerdida) && fallo.code === "P0001" ? fallo.message : "No se pudo registrar la entrada. Intenta de nuevo.");
  await despacharPush().catch(() => 0);
  revalidatePath("/vigilante/bitacora");
  redirect("/vigilante/sin-qr?ok=1");
}

/** Placa e identificación de quien entrega un paquete. Devuelve el mensaje de error si falta algo obligatorio. */
function datosRepartidor(formData: FormData, condominioId: string) {
  const aPie = formData.get("a_pie") === "on";
  const placa = String(formData.get("vehiculo") ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  const ine = rutaValida(String(formData.get("foto_ine") ?? ""), condominioId);
  const fotoPlaca = rutaValida(String(formData.get("foto_placa") ?? ""), condominioId);
  const repartidor = String(formData.get("repartidor") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const falta = repartidor.split(" ").filter((p) => p.length >= 2).length < 2
    ? "Escribe el nombre y el apellido de la persona."
    : !aPie && !/^[A-Z0-9\- ]{5,10}$/.test(placa)
    ? "Falta el número de placa. Si la persona llega a pie, márcalo en el formulario."
    : !ine
      ? "Falta la foto de la INE de la persona. Tómala antes de registrar la entrega."
      : !aPie && !fotoPlaca
        ? "Falta la foto de la placa. Tómala antes de registrar la entrega."
        : null;
  return { falta, p_placa: aPie ? "A pie" : placa, p_foto_placa: aPie ? "" : fotoPlaca, p_foto_ine: ine, p_repartidor: repartidor };
}

function resumenAviso(r: { avisados?: number; extra?: { avisados?: number; sin_residente?: string[]; esperados?: string[] } } | null) {
  const total = (r?.avisados ?? 0) + (r?.extra?.avisados ?? 0);
  const sin = r?.extra?.sin_residente ?? [];
  const esperados = r?.extra?.esperados ?? [];
  return `Paquete registrado. Se avisó a ${total} residente${total === 1 ? "" : "s"}.${esperados.length ? ` Se cerró el paquete esperado de la unidad ${esperados.join(", ")}.` : ""}${sin.length ? ` Sin cuenta registrada en la unidad ${sin.join(", ")}: avísales en persona.` : ""}`;
}

export async function registrarLlegada(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const extra = formData.getAll("unidades").map(String).filter(Boolean);
  const { falta, ...repartidor } = datosRepartidor(formData, condominioId);
  // Se registra desde «Entregas esperadas» o desde la pestaña Visitas; se vuelve a la misma pantalla.
  const base = String(formData.get("volver") ?? "") === "/vigilante/visitas" ? "/vigilante/visitas" : "/vigilante/paquetes-esperados";
  // `p` indica la tarjeta del paquete: el aviso sale dentro de ella, con su formulario abierto.
  const enTarjeta = (m: string) => `${base}?error=${encodeURIComponent(m)}&p=${encodeURIComponent(id)}#paquete-${id}`;
  if (falta) redirect(enTarjeta(falta));
  const { data, error } = await supabase.rpc("paquete_llegada", { p_paquete: id, p_extra: extra, ...repartidor });
  await despacharPush().catch(() => 0);
  revalidatePath("/vigilante/paquetes-esperados");
  revalidatePath("/vigilante/visitas");
  revalidatePath("/vigilante");
  // Una unidad adicional bloqueada por adeudo cancela todo el registro: se dice cuál, en la misma tarjeta.
  if (error?.code === "P0001" && /bloquead/i.test(error.message)) redirect(enTarjeta(error.message));
  redirect(`${base}?${error ? (base === "/vigilante/visitas" ? `error=${encodeURIComponent("No se pudo registrar: el paquete ya no está esperado.")}` : "error=1") : `${base === "/vigilante/visitas" ? "paquete" : "ok"}=${encodeURIComponent(resumenAviso(data))}`}`);
}

/** Paquete que llega a la caseta para una o más unidades: se registra y se avisa a los residentes de cada una. */
export async function registrarPaqueteCaseta(formData: FormData) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  // Autorizada por el interfón: la casa y el «sí» salen de la llamada, no del formulario.
  const llamada = String(formData.get("llamada") ?? "");
  if (ES_ID.test(llamada)) return registrarEntregaConLlamada(llamada, formData);
  const perdida = String(formData.get("sin_respuesta") ?? "");
  if (ES_ID.test(perdida)) {
    const tarde = await respuestaTardia(supabase, condominioId, perdida);
    if (tarde?.estado === "no_autorizada") redirect(`/vigilante/interfon/llamada/${perdida}`);
    if (tarde?.estado === "autorizada") return registrarEntregaConLlamada(perdida, formData);
    // La casa recibe su paquete en la caseta: el vigilante no lo recibe, así que no hay nada que registrar.
    if ((await reglaDeLlamada(supabase, perdida)).regla === "caseta") redirect(`/vigilante/interfon/llamada/${perdida}`);
    // Nadie contestó: se registra por la regla de la casa y nunca como autorizada, aunque el formulario lo diga.
    return registrarEntregaConLlamada(perdida, formData, true);
  }
  const conError = "/vigilante/paquetes?error=";
  const unidades = [...new Set(formData.getAll("unidades").map(String).filter(Boolean))];
  if (!unidades.length) redirect(conError + encodeURIComponent("Agrega al menos una unidad."));
  const autorizada = String(formData.get("autorizada") ?? "");
  const modo = String(formData.get("modo") ?? "");
  const nota = String(formData.get("nota") ?? "").trim();
  if (autorizada !== "si" && autorizada !== "no") redirect(conError + encodeURIComponent("Indica si el residente autorizó la entrega."));
  if (!["puerta", "vigilancia", "llamar"].includes(modo)) redirect(conError + encodeURIComponent("Indica el modo de entrega."));
  const { falta, ...repartidor } = datosRepartidor(formData, condominioId);
  if (falta) redirect(conError + encodeURIComponent(falta));
  const { data, error } = await supabase.rpc("registrar_paquete_caseta", {
    p_autorizada: autorizada === "si",
    p_modo: modo,
    p_condominio: condominioId,
    p_unidades: unidades,
    p_mensajeria: String(formData.get("mensajeria") ?? "").trim() || null,
    p_guia: String(formData.get("guia") ?? "").trim() || null,
    p_nota: nota || null,
    ...repartidor,
  });
  await despacharPush().catch(() => 0);
  revalidatePath("/vigilante/paquetes");
  revalidatePath("/vigilante");
  if (error) redirect(conError + encodeURIComponent(error.code === "P0001" ? error.message : "No se pudo registrar el paquete."));
  redirect(`/vigilante/paquetes?ok=${encodeURIComponent(resumenAviso({ avisados: 0, extra: data }))}`);
}

/** La casa sale de la llamada: autorizada por el interfón o, con `porRegla`, sin respuesta y registrada por la regla de la casa. */
async function registrarEntregaConLlamada(llamada: string, formData: FormData, porRegla = false) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const fallar = (m: string): never => redirect(`/vigilante/paquetes?${porRegla ? "sin_respuesta" : "llamada"}=${llamada}&error=${encodeURIComponent(m)}`);
  // Con «Entregar en la puerta» no se pregunta el modo.
  const enPuerta = porRegla && (await reglaDeLlamada(supabase, llamada)).regla === "puerta";
  const modo = enPuerta ? "puerta" : String(formData.get("modo") ?? "");
  if (!["puerta", "vigilancia", "llamar"].includes(modo)) fallar("Indica el modo de entrega.");
  const { falta, ...repartidor } = datosRepartidor(formData, condominioId);
  if (falta) fallar(falta);
  const texto = (campo: string) => String(formData.get(campo) ?? "").trim() || null;
  const { data, error } = await supabase.rpc(porRegla ? "interfon_registrar_entrega_regla" : "interfon_registrar_entrega", { p_llamada: llamada, p_mensajeria: texto("mensajeria"), p_guia: texto("guia"), p_nota: texto("nota"), p_modo: modo, ...repartidor });
  if (error) fallar(error.code === "P0001" ? error.message : "No se pudo registrar el paquete.");
  await despacharPush().catch(() => 0);
  revalidatePath("/vigilante");
  redirect(`/vigilante/paquetes?ok=${encodeURIComponent(resumenAviso({ avisados: 0, extra: data }))}`);
}

/** Modo «llamar»: si el residente no contesta, el paquete no se recibe. */
export async function noContesto(id: string) {
  const { supabase, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const { data, error } = await supabase
    .from("paquetes")
    .update({ estado: "no_recibido", llegada_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .eq("estado", "esperado")
    .eq("modo", "llamar")
    .select("id");
  revalidatePath("/vigilante/paquetes-esperados");
  revalidatePath("/vigilante");
  redirect(`/vigilante/paquetes-esperados?${error || !data?.length ? "error=1" : `ok=${encodeURIComponent("Paquete marcado como no recibido.")}`}`);
}

export async function iniciarRonda(habiaFallo: boolean) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const { data: abierta } = await supabase
    .from("rondas")
    .select("id")
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null)
    .limit(1);
  if (!abierta?.length) {
    const { error } = await supabase.from("rondas").insert({
      condominio_id: condominioId,
      vigilante_id: user.id,
      puntos: PUNTOS_RONDA.map((nombre) => ({ nombre, ok: false })),
    });
    if (error) redirect("/vigilante/ronda?error=1");
  }
  revalidatePath("/vigilante/ronda");
  if (habiaFallo === true) redirect("/vigilante/ronda");
}

/**
 * Marca un punto de la ronda como revisado o pendiente. Recibe el valor que debe quedar, así un doble toque no lo revierte.
 * `habiaFallo`: la pantalla mostraba el aviso de un fallo anterior; al guardar bien se quita de la dirección.
 */
export async function marcarPunto(rondaId: string, indice: number, ok: boolean, habiaFallo: boolean) {
  const { supabase, user } = await contextoRol([...POR_VIGILANTE]);
  const { data } = await supabase
    .from("rondas")
    .select("puntos")
    .eq("id", rondaId)
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null)
    .single();
  if (!data) redirect("/vigilante/ronda?error=1");
  const puntos = data.puntos as { nombre: string; ok: boolean }[];
  if (!puntos[indice]) redirect("/vigilante/ronda?error=1");
  puntos[indice] = { ...puntos[indice], ok: ok === true };
  const { error } = await supabase.from("rondas").update({ puntos }).eq("id", rondaId).eq("vigilante_id", user.id);
  if (error) redirect("/vigilante/ronda?error=1");
  revalidatePath("/vigilante/ronda");
  if (habiaFallo === true) redirect("/vigilante/ronda");
}

export async function cerrarRonda(rondaId: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const fotos = ["foto1", "foto2"]
    .map((k) => rutaValida(String(formData.get(k) ?? ""), condominioId))
    .filter((r): r is string => !!r);
  const { data: cerrada, error } = await supabase
    .from("rondas")
    .update({
      fotos,
      firma: rutaValida(String(formData.get("firma") ?? ""), condominioId),
      cerrada_en: new Date().toISOString(),
      novedad: String(formData.get("novedad") ?? "").trim() || null,
    })
    .eq("id", rondaId)
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null)
    .select("id");
  if (error || !cerrada?.length) redirect("/vigilante/ronda?error=1");
  revalidatePath("/vigilante/ronda");
  revalidatePath("/vigilante/bitacora");
  redirect("/vigilante?ronda=1");
}

const MOTIVOS_SOS = ["Médica", "Incendio", "Robo o intrusión", "Riña o agresión", "Otra emergencia"];

export async function emitirSOS(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol([...POR_VIGILANTE]);
  const elegido = String(formData.get("motivo") ?? "");
  const motivo = MOTIVOS_SOS.includes(elegido) ? elegido : "Otra emergencia";
  const detalle = String(formData.get("detalle") ?? "").trim().slice(0, 200);
  const { error } = await supabase.from("alertas_sos").insert({
    condominio_id: condominioId,
    emitida_por: user.id,
    mensaje: "Alerta SOS desde vigilancia",
    motivo: detalle ? `${motivo}: ${detalle}` : motivo,
  });
  if (error?.code === "P0001" && error.message.includes("sos_limite")) redirect("/vigilante?sos=reciente");
  if (error) redirect("/vigilante?sos=error");

  // Entrega inmediata (la notificación en la aplicación ya la crea la base de datos); cada canal es opcional.
  const texto = `SOS en vigilancia: ${motivo}${detalle ? ` · ${detalle}` : ""}`;
  await Promise.allSettled([despacharPush(), enviarSOSWhatsApp(texto), avisarSOSPorCorreo(condominioId, texto)]);
  revalidatePath("/vigilante");
  redirect("/vigilante?sos=1");
}

async function avisarSOSPorCorreo(condominioId: string, texto: string) {
  if (!correoConfigurado()) return;
  const db = adminClient();
  const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).or("rol.in.(administrador,comite),comite.eq.true").eq("estado", "activo");
  const ids = [...new Set((insc ?? []).map((i) => i.user_id))];
  if (!ids.length) return;
  const { data: perfiles } = await db.from("perfiles").select("correo").in("id", ids);
  const correos = (perfiles ?? []).map((p) => p.correo).filter(Boolean) as string[];
  if (correos.length) await enviarCorreo(correos, "ALERTA SOS en vigilancia", `<p style="font-family:Arial,sans-serif;color:#b3261e;font-size:18px"><strong>${escapar(texto)}</strong></p><p>Revisa de inmediato en <a href="${URL_SITIO}/admin">${URL_SITIO}</a>.</p>`);
}

/** «Enterado» de la caseta: deja de mostrarse arriba del inicio y se avisa al residente que lo registró o escribió. */
export async function marcarEnterado(tipo: string, id: string) {
  const { supabase } = await contextoRol([...POR_VIGILANTE]);
  if (!["visita", "paquete", "mensaje"].includes(tipo) || !ES_ID.test(id)) redirect("/vigilante");
  const { error } = await supabase.rpc("vigilancia_enterado", { p_tipo: tipo, p_id: id });
  if (!error) await despacharPush().catch(() => 0);
  revalidatePath("/vigilante");
  redirect(error ? "/vigilante?enterado=error" : "/vigilante");
}
