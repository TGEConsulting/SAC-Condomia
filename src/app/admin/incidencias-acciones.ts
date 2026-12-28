"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo, plantillaMulta, plantillaRespuestaIncidencia } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";
import { urlLogo } from "@/lib/correo-marca";
import { cargarMarca } from "@/lib/logo";
import { pdfMulta } from "@/lib/multa-pdf";
import { adminClient } from "@/lib/supabase/admin";

const RUTA = "/admin/incidencias";
const ESTADOS = ["nueva", "asignada", "en_proceso", "resuelta", "cerrada"];
const PRIORIDADES = ["baja", "media", "alta"];
// Si el ancla apunta a una incidencia (#inc-…), su id viaja también como ?inc= para que la página muestre el aviso dentro de esa tarjeta.
const volver = (tipo: "ok" | "error", mensaje: string, extra = ""): never =>
  redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}${extra.startsWith("#inc-") ? `&inc=${extra.slice(5)}` : ""}${extra}`);
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Envía la respuesta pública por correo a quien la recibe en la app y deja constancia del resultado. */
async function enviarRespuestaPorCorreo(comentarioId: string, incidenciaId: string, condominioId: string, respuesta: string): Promise<"enviado" | "sin_correo" | "fallido" | "no_configurado"> {
  const db = adminClient();
  const [{ data: avisos }, { data: inc }, { data: condo }] = await Promise.all([
    db.from("incidencia_avisos").select("id, destinatario").eq("comentario_id", comentarioId),
    db.from("incidencias").select("numero, categoria, proveedor_id").eq("id", incidenciaId).single(),
    db.from("condominios").select("nombre").eq("id", condominioId).single(),
  ]);
  if (!avisos?.length) return "sin_correo";
  const { data: perfiles } = await db.from("perfiles").select("id, nombre, correo").in("id", avisos.map((a) => a.destinatario));
  const porId = new Map((perfiles ?? []).map((p) => [p.id, p]));
  const configurado = correoConfigurado();
  let resultado: "enviado" | "sin_correo" | "fallido" | "no_configurado" = configurado ? "sin_correo" : "no_configurado";
  for (const a of avisos) {
    const p = porId.get(a.destinatario);
    if (!p?.correo) {
      await db.from("incidencia_avisos").update({ correo_estado: "sin_correo" }).eq("id", a.id);
      continue;
    }
    if (!configurado) {
      await db.from("incidencia_avisos").update({ correo_estado: "fallido" }).eq("id", a.id);
      continue;
    }
    const { asunto, html } = plantillaRespuestaIncidencia({ condominio: condo?.nombre ?? "", nombre: p.nombre ?? "", numero: inc?.numero ?? null, categoria: inc?.categoria ?? "", respuesta, destino: a.destinatario === inc?.proveedor_id ? "/proveedor/ordenes" : "/residente/comunidad#incidencias" });
    const r = await enviarCorreo([p.correo], asunto, html, undefined, await responderA(condominioId));
    await db.from("incidencia_avisos").update({ correo_estado: r.ok ? "enviado" : "fallido", correo_enviado_en: r.ok ? new Date().toISOString() : null }).eq("id", a.id);
    if (r.ok) resultado = "enviado";
    else if (resultado !== "enviado") resultado = "fallido";
  }
  return resultado;
}

/** La administración levanta una incidencia (queda marcada como creada por la administración). */
export async function crearIncidenciaAdmin(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const categoria = texto(formData, "categoria").slice(0, 80);
  const prioridad = texto(formData, "prioridad");
  if (!categoria) volver("error", "Elige la categoría.");
  if (!PRIORIDADES.includes(prioridad)) volver("error", "Elige la prioridad.");
  const foto = texto(formData, "foto");
  const { error } = await supabase.from("incidencias").insert({
    condominio_id: condominioId,
    reportada_por: user.id,
    origen: "administracion",
    categoria,
    ubicacion: texto(formData, "ubicacion").slice(0, 120) || null,
    unidad: texto(formData, "unidad").slice(0, 20) || null,
    descripcion: texto(formData, "descripcion").slice(0, 2000) || null,
    prioridad,
    foto_url: foto.startsWith(`${condominioId}/incidencias/`) ? foto : null,
  });
  if (error) volver("error", "No se pudo crear la incidencia.");
  revalidatePath(RUTA);
  revalidatePath("/admin");
  volver("ok", "Incidencia creada.");
}

/** Respuesta o nota en el hilo de la incidencia. Las notas internas solo las ve la administración y el comité. */
export async function comentarIncidencia(incidenciaId: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const cuerpo = texto(formData, "cuerpo").slice(0, 2000);
  if (!cuerpo) volver("error", "Escribe el comentario.");
  const interno = formData.get("interno") === "on";
  const { data: creado, error } = await supabase.from("incidencia_comentarios").insert({ incidencia_id: incidenciaId, condominio_id: condominioId, user_id: user.id, cuerpo, interno }).select("id").single();
  if (error || !creado) volver("error", "No se pudo guardar el comentario.");
  let mensaje = interno ? "Nota interna guardada." : "Respuesta guardada y notificada en la app.";
  if (!interno) {
    const r = await enviarRespuestaPorCorreo(creado!.id, incidenciaId, condominioId, cuerpo);
    mensaje = r === "enviado" ? "Respuesta guardada, notificada en la app y enviada por correo." : r === "sin_correo" ? "Respuesta guardada y notificada en la app. No se envió correo: el usuario no tiene correo registrado." : r === "no_configurado" ? "Respuesta guardada y notificada en la app. El envío de correo no está configurado en el servidor." : "Respuesta guardada y notificada en la app, pero el correo falló.";
  }
  revalidatePath(RUTA);
  volver("ok", mensaje, `#inc-${incidenciaId}`);
}

/** Vuelve a enviar por correo una respuesta pública y actualiza su estado de envío. */
export async function reenviarRespuesta(comentarioId: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { data: c } = await supabase.from("incidencia_comentarios").select("id, incidencia_id, cuerpo, interno").eq("id", comentarioId).eq("condominio_id", condominioId).maybeSingle();
  if (!c || c.interno) volver("error", "Solo se pueden enviar las respuestas públicas.");
  const r = await enviarRespuestaPorCorreo(c!.id, c!.incidencia_id, condominioId, c!.cuerpo);
  revalidatePath(RUTA);
  const extra = `#inc-${c!.incidencia_id}`;
  if (r === "enviado") volver("ok", "Mensaje enviado por correo.", extra);
  volver("error", r === "sin_correo" ? "No se envió: el usuario no tiene correo registrado." : r === "no_configurado" ? "El envío de correo no está configurado en el servidor." : "El correo falló. Intenta de nuevo.", extra);
}

export async function cambiarPrioridadIncidencia(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const prioridad = texto(formData, "prioridad");
  if (!PRIORIDADES.includes(prioridad)) return;
  await supabase.from("incidencias").update({ prioridad }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
}

/** Cambio libre de estado, incluida la reapertura de una incidencia resuelta o cerrada. */
export async function cambiarEstadoIncidencia(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const estado = texto(formData, "estado");
  if (!ESTADOS.includes(estado)) return;
  await supabase.from("incidencias").update({ estado }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/admin");
}

const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const importe = (f: FormData, k: string) => {
  const n = Number(texto(f, k).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};

/** Hace llegar la multa y su motivo a quienes tienen cuenta en la unidad: aviso en la app y correo. Devuelve el resultado en una frase. */
async function avisarMulta(condominioId: string, unidad: string, monto: number, vence: string, motivo: string, numero: number | null) {
  const db = adminClient();
  const [{ data: ins }, { data: condo }] = await Promise.all([
    db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("unidad", unidad).eq("rol", "residente").eq("estado", "activo"),
    db.from("condominios").select("nombre, logo_ruta").eq("id", condominioId).single(),
  ]);
  const ids = [...new Set((ins ?? []).map((i) => i.user_id as string))];
  // La administración recibe copia del mismo correo, con el PDF.
  const { data: adm } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("rol", "administrador").eq("estado", "activo");
  const admins = [...new Set((adm ?? []).map((i) => i.user_id as string))].filter((id) => !ids.includes(id));
  let enApp = "Nadie de esa unidad tiene cuenta en la app: comunícale la multa por otro medio.";
  if (ids.length) {
    const { error } = await db.from("notificaciones").insert(
      ids.map((user_id) => ({ user_id, condominio_id: condominioId, titulo: `Multa de $${monto.toFixed(2)} a tu unidad ${unidad}`, cuerpo: `Motivo: ${motivo}\nFecha límite de pago: ${vence}`, url: "/residente/perfil" })),
    );
    enApp = error ? "No se pudo dejar el aviso en la app." : `Se avisó en la app a ${ids.length} ${ids.length === 1 ? "persona" : "personas"} de la unidad.`;
  }
  if (!correoConfigurado()) return `${enApp} El envío de correo no está configurado.`;
  const { data: perfiles } = await db.from("perfiles").select("id, nombre, correo").in("id", [...ids, ...admins]);
  let adjuntos: { filename: string; content: string }[] | undefined;
  try {
    const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
    const marca = await cargarMarca({ nombre: condo?.nombre ?? "", logo_url: urlLogo(db, condo?.logo_ruta) });
    adjuntos = [{ filename: `Multa-unidad-${unidad.replace(/[^\w-]/g, "_")}${numero ? `-incidencia-${numero}` : ""}.pdf`, content: await pdfMulta({ marca, unidad, monto, vence, motivo, numero, fecha }) }];
  } catch (e) {
    console.error("No se pudo generar el PDF de la multa", e);
  }
  let aResidentes = 0;
  let aAdmins = 0;
  for (const p of perfiles ?? []) {
    if (!p.correo) continue;
    const copiaAdmin = admins.includes(p.id);
    const { asunto, html } = plantillaMulta({ condominio: condo?.nombre ?? "", nombre: p.nombre ?? "", unidad, monto, vence, motivo, numero, copiaAdmin });
    if (!(await enviarCorreo([p.correo], asunto, html, adjuntos, copiaAdmin ? undefined : await responderA(condominioId))).ok) continue;
    if (copiaAdmin) aAdmins++;
    else aResidentes++;
  }
  const correo = `Correo${adjuntos ? " con PDF" : " (sin PDF: no se pudo generar)"}: ${aResidentes} a la unidad y ${aAdmins} de copia a la administración.`;
  return `${enApp} ${aResidentes + aAdmins ? correo : "No se envió ningún correo (sin correo registrado o falló el envío)."}`;
}

/** La incidencia procede a multa: se carga a la unidad como cuota extraordinaria ligada a la incidencia. */
export async function multarIncidencia(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const extra = `#inc-${id}`;
  const unidad = texto(formData, "unidad").slice(0, 20);
  const monto = importe(formData, "monto");
  const vence = texto(formData, "vence");
  const motivo = texto(formData, "motivo").slice(0, 1000);
  if (!unidad || !monto || !fechaOk(vence) || motivo.length < 10) volver("error", "Para multar indica la unidad, el monto, la fecha límite de pago y redacta el motivo (al menos 10 caracteres).", extra);
  const resumen = motivo.split("\n")[0].slice(0, 80);
  const [{ data: inc }, { data: existe }] = await Promise.all([
    supabase.from("incidencias").select("id, numero, estado").eq("id", id).eq("condominio_id", condominioId).maybeSingle(),
    supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("numero", unidad).maybeSingle(),
  ]);
  if (!inc) volver("error", "Incidencia no encontrada.");
  if (!existe) volver("error", `La unidad ${unidad} no existe en este condominio.`, extra);
  const { error } = await supabase.from("cuotas").insert({
    condominio_id: condominioId,
    unidad,
    concepto: `Multa · incidencia #${inc!.numero}: ${resumen}${resumen.length < motivo.length ? "…" : ""}`,
    monto,
    vence,
    periodo: `${vence.slice(0, 7)}-01`,
    tipo: "extraordinaria",
    incidencia_id: id,
  });
  if (error) volver("error", "No se pudo registrar la multa.", extra);
  await supabase.from("incidencia_comentarios").insert({ incidencia_id: id, condominio_id: condominioId, user_id: user.id, interno: true, cuerpo: `Se aplicó una multa de $${monto!.toFixed(2)} a la unidad ${unidad}. Vence el ${vence}.\nMotivo: ${motivo}` });
  const entrega = await avisarMulta(condominioId, unidad, monto!, vence, motivo, inc!.numero);
  if (inc!.estado === "nueva") await supabase.from("incidencias").update({ estado: "en_proceso" }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/admin/cobranza");
  revalidatePath("/admin");
  volver("ok", `Multa de $${monto!.toFixed(2)} cargada a la unidad ${unidad}. ${entrega}`, extra);
}

/** La incidencia procede a orden de trabajo: se crea en Mantenimiento, ligada a la incidencia. */
export async function ordenDesdeIncidencia(id: string, formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const extra = `#inc-${id}`;
  const titulo = texto(formData, "titulo").slice(0, 160);
  const fecha = texto(formData, "fecha_programada");
  if (titulo.length < 3) volver("error", "Escribe qué hay que hacer en la orden de trabajo.", extra);
  const { data: inc } = await supabase.from("incidencias").select("id, numero, estado, prioridad, descripcion").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!inc) volver("error", "Incidencia no encontrada.");
  const { error } = await supabase.from("ordenes_trabajo").insert({
    condominio_id: condominioId,
    titulo,
    descripcion: inc!.descripcion ? `Incidencia #${inc!.numero}: ${inc!.descripcion}`.slice(0, 2000) : `Incidencia #${inc!.numero}`,
    prioridad: inc!.prioridad,
    incidencia_id: id,
    fecha_programada: fechaOk(fecha) ? fecha : null,
    proveedor: texto(formData, "proveedor").slice(0, 120) || null,
    costo_estimado: importe(formData, "costo_estimado"),
    creado_por: user.id,
  });
  if (error) volver("error", "No se pudo crear la orden de trabajo.", extra);
  await supabase.from("incidencia_comentarios").insert({ incidencia_id: id, condominio_id: condominioId, user_id: user.id, interno: true, cuerpo: `Se generó la orden de trabajo «${titulo}»${fechaOk(fecha) ? ` para el ${fecha}` : ""}.` });
  if (inc!.estado === "nueva") await supabase.from("incidencias").update({ estado: "en_proceso" }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  revalidatePath("/admin/mantenimiento");
  revalidatePath("/admin");
  volver("ok", "Orden de trabajo creada. Dale seguimiento en Mantenimiento.", extra);
}
