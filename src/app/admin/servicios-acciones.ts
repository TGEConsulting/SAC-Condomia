"use server";

import { revalidatePath } from "next/cache";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";
import { difundirAvisoServicio } from "@/lib/aviso-servicio";
import { CLAVES_SERVICIO, ESTADOS_SERVICIO, infoServicio, type RespuestaServicio } from "@/lib/servicios";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const horaOk = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const falla = (mensaje: string): RespuestaServicio => ({ ok: false, mensaje });

/** Fechas de una serie repetitiva (la primera es la inicial). */
function fechasSerie(inicio: string, repetir: string, veces: number): string[] {
  const [a, m, d] = inicio.split("-").map(Number);
  return Array.from({ length: veces }, (_, i) => {
    if (repetir === "mensual") {
      const ultimo = new Date(Date.UTC(a, m - 1 + i + 1, 0)).getUTCDate();
      return new Date(Date.UTC(a, m - 1 + i, Math.min(d, ultimo))).toISOString().slice(0, 10);
    }
    return new Date(Date.UTC(a, m - 1, d + i * (repetir === "quincenal" ? 14 : 7))).toISOString().slice(0, 10);
  });
}

const fechaLarga = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const sumarDias = (f: string, n: number) => new Date(Date.parse(f) + n * 86400000).toISOString().slice(0, 10);

type Medios = { app: boolean; correo: boolean; mensaje: string | null };

/** Aviso inmediato a los residentes por los medios elegidos (aplicación con push y/o correo). */
async function avisar(titulo: string, e: { fecha: string; hora: string | null; lugar: string | null }, medios: Medios, ctx: Awaited<ReturnType<typeof contextoAdmin>>) {
  const cuando = [fechaLarga(e.fecha), e.hora, e.lugar].filter(Boolean).join(" · ");
  const r = await difundirAvisoServicio(adminClient(), { id: ctx.condominioId, nombre: ctx.condominio.nombre }, { titulo, cuando, mensaje: medios.mensaje }, medios);
  if (r.notificaciones) await despacharPush().catch(() => 0);
  return r;
}

/** «Avisado en la aplicación a 40 residentes y por correo a 35.» */
function resumen(r: { notificaciones: number; correos: number; fallidos: number } | null): string {
  if (!r) return "";
  const partes = [r.notificaciones ? `en la aplicación a ${r.notificaciones} residentes` : "", r.correos ? `por correo a ${r.correos}` : ""].filter(Boolean);
  const falla = r.fallidos ? ` ${r.fallidos} correos no se pudieron enviar.` : "";
  return partes.length ? ` Avisado ${partes.join(" y ")}.${falla}` : falla;
}

/** Crea (con repetición opcional) o modifica un servicio programado, solo o junto con su serie. */
export async function guardarServicio(formData: FormData): Promise<RespuestaServicio> {
  const ctx = await contextoAdmin();
  const { supabase, user, condominioId } = ctx;
  const id = texto(formData, "id");
  const servicio = texto(formData, "servicio");
  const fecha = texto(formData, "fecha");
  const inicio = texto(formData, "hora_inicio");
  const fin = texto(formData, "hora_fin");
  const estado = texto(formData, "estado") || "programado";
  const titulo = texto(formData, "titulo") || infoServicio(servicio).etiqueta;
  const avisoApp = formData.get("aviso_app") === "on";
  const avisoCorreo = formData.get("aviso_correo") === "on";
  const avisoMensaje = texto(formData, "aviso_mensaje") || null;
  const avisarRes = avisoApp || avisoCorreo;
  const medios: Medios = { app: avisoApp, correo: avisoCorreo, mensaje: avisoMensaje };

  if (!CLAVES_SERVICIO.includes(servicio)) return falla("Elige el tipo de servicio.");
  if (!fechaOk(fecha)) return falla("Indica una fecha válida.");
  if (inicio && !horaOk(inicio)) return falla("La hora de inicio no es válida.");
  if (fin && !horaOk(fin)) return falla("La hora de fin no es válida.");
  if (inicio && fin && fin <= inicio) return falla("La hora de fin debe ser posterior a la de inicio.");
  if (!(ESTADOS_SERVICIO as readonly string[]).includes(estado)) return falla("Estado inválido.");
  if (titulo.length > 80) return falla("El título es demasiado largo (máximo 80 caracteres).");
  if (avisoMensaje && avisoMensaje.length > 300) return falla("El mensaje del aviso es demasiado largo (máximo 300 caracteres).");

  const base = {
    servicio,
    titulo,
    descripcion: texto(formData, "descripcion") || null,
    hora_inicio: inicio || null,
    hora_fin: fin || null,
    lugar: texto(formData, "lugar") || null,
    proveedor: texto(formData, "proveedor") || null,
    avisar_residentes: avisarRes,
    aviso_app: avisoApp,
    aviso_correo: avisoCorreo,
    aviso_mensaje: avisoMensaje,
  };
  const hoy = hoyISO();
  const notificable = avisarRes && fecha >= hoy;

  if (id) {
    if (!ES_UUID.test(id)) return falla("Servicio inválido.");
    const { data: previo } = await supabase.from("servicios_programados").select("fecha, estado, hora_inicio, serie_id").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
    if (!previo) return falla("El servicio ya no existe.");
    const alcance = texto(formData, "alcance");
    const reenviar = formData.get("reenviar") === "on";
    const cambioHorario = previo.fecha !== fecha || (previo.hora_inicio ?? "").slice(0, 5) !== inicio;
    if (previo.serie_id && (alcance === "siguientes" || alcance === "serie")) {
      let consulta = supabase.from("servicios_programados").select("*").eq("serie_id", previo.serie_id).eq("condominio_id", condominioId);
      if (alcance === "siguientes") consulta = consulta.gte("fecha", previo.fecha);
      const { data: filas, error: errorSerie } = await consulta;
      if (errorSerie || !filas?.length) return falla("No se pudo leer la serie. Intenta de nuevo.");
      // Las demás fechas se recorren los mismos días que la editada.
      const delta = diasEntre(previo.fecha, fecha);
      const ahora = new Date().toISOString();
      const nuevas = filas.map((f) => ({
        ...f,
        ...base,
        fecha: sumarDias(f.fecha, delta),
        // El estado solo se propaga a las que estaban igual que la editada (no se reescribe el historial).
        estado: estado !== previo.estado && f.estado === previo.estado ? estado : f.estado,
        actualizado_en: ahora,
        aviso_previo_enviado_en: delta ? null : f.aviso_previo_enviado_en,
      }));
      // Un solo upsert: se guardan todas o ninguna.
      const { error } = await supabase.from("servicios_programados").upsert(nuevas);
      if (error) return falla("No se pudo guardar la serie. Intenta de nuevo.");
      const proxima = nuevas.filter((f) => f.fecha >= hoy).sort((x, y) => x.fecha.localeCompare(y.fecha))[0];
      let enviado = null;
      if (avisarRes && proxima) {
        const datos = { fecha: proxima.fecha, hora: inicio || null, lugar: base.lugar };
        if (estado === "cancelado" && previo.estado !== "cancelado") enviado = await avisar(`Serie cancelada: ${titulo}`, datos, medios, ctx);
        else if (estado === "programado" && cambioHorario) enviado = await avisar(`Serie reprogramada: ${titulo}`, datos, medios, ctx);
        else if (estado === "programado" && reenviar) enviado = await avisar(`Aviso: ${titulo}`, datos, medios, ctx);
      }
      revalidatePath("/admin/servicios");
      revalidatePath("/residente/servicios");
      return { ok: true, mensaje: `Se actualizaron ${nuevas.length} servicios de la serie.${resumen(enviado)}` };
    }
    const { error } = await supabase
      .from("servicios_programados")
      // Si cambia la fecha se vuelve a avisar el día previo.
      .update({ ...base, fecha, estado, actualizado_en: new Date().toISOString(), ...(previo.fecha !== fecha ? { aviso_previo_enviado_en: null } : {}) })
      .eq("id", id)
      .eq("condominio_id", condominioId);
    if (error) return falla("No se pudo guardar el cambio. Intenta de nuevo.");
    const datos = { fecha, hora: inicio || null, lugar: base.lugar };
    let enviado = null;
    if (notificable && estado === "cancelado" && previo.estado !== "cancelado") enviado = await avisar(`Servicio cancelado: ${titulo}`, datos, medios, ctx);
    else if (notificable && estado === "programado" && cambioHorario) enviado = await avisar(`Servicio reprogramado: ${titulo}`, datos, medios, ctx);
    else if (notificable && estado === "programado" && reenviar) enviado = await avisar(`Aviso: ${titulo}`, datos, medios, ctx);
    revalidatePath("/admin/servicios");
    revalidatePath("/residente/servicios");
    return { ok: true, mensaje: `Servicio actualizado.${resumen(enviado)}` };
  }

  const repetir = texto(formData, "repetir");
  const veces = ["semanal", "quincenal", "mensual"].includes(repetir) ? Math.min(26, Math.max(2, Math.trunc(Number(texto(formData, "veces"))) || 2)) : 1;
  const fechas = veces > 1 ? fechasSerie(fecha, repetir, veces) : [fecha];
  const serie = veces > 1 ? crypto.randomUUID() : null;
  const { error } = await supabase.from("servicios_programados").insert(fechas.map((f) => ({ ...base, fecha: f, estado: "programado", serie_id: serie, condominio_id: condominioId, creado_por: user.id })));
  if (error) return falla("No se pudo guardar el servicio. Intenta de nuevo.");
  const enviado = notificable
    ? await avisar(veces > 1 ? `Nuevo servicio programado (${repetir}): ${titulo}` : `Servicio programado: ${titulo}`, { fecha, hora: inicio || null, lugar: base.lugar }, medios, ctx)
    : null;
  revalidatePath("/admin/servicios");
  revalidatePath("/residente/servicios");
  return { ok: true, mensaje: `${veces > 1 ? `Se programaron ${veces} servicios.` : "Servicio programado."}${resumen(enviado)}` };
}

/** Elimina un servicio, o toda su serie repetitiva. */
export async function eliminarServicio(id: string, serie: boolean): Promise<RespuestaServicio> {
  const { supabase, condominioId } = await contextoAdmin();
  if (!ES_UUID.test(id)) return falla("Servicio inválido.");
  const { data: s } = await supabase.from("servicios_programados").select("id, serie_id").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!s) return falla("El servicio ya no existe.");
  const consulta = supabase.from("servicios_programados").delete().eq("condominio_id", condominioId);
  const { error } = serie && s.serie_id ? await consulta.eq("serie_id", s.serie_id) : await consulta.eq("id", id);
  if (error) return falla("No se pudo eliminar. Intenta de nuevo.");
  revalidatePath("/admin/servicios");
  revalidatePath("/residente/servicios");
  return { ok: true, mensaje: serie && s.serie_id ? "Serie eliminada." : "Servicio eliminado." };
}
