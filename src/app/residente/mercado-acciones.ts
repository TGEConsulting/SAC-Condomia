"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { rutaValida } from "@/lib/fotos";
import { DIAS_VIGENCIA_ANUNCIO, esRubro, esTipo, MAX_FOTOS_ANUNCIO, normalizarWhatsapp } from "@/lib/mercado";

const RUTA = "/residente/mercado";
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const volver = (clave: "ok" | "error", m: string, ancla = ""): never => redirect(`${RUTA}?${clave}=${encodeURIComponent(m)}${ancla}`);

/** Campos que se capturan igual al publicar y al editar. Termina con un aviso de error si algo no cuadra. */
function leerCampos(f: FormData, ancla: string) {
  const tipo = texto(f, "tipo");
  const rubro = texto(f, "rubro");
  const titulo = texto(f, "titulo").slice(0, 80);
  const descripcion = texto(f, "descripcion").slice(0, 1000) || null;
  const nombre = texto(f, "nombre").slice(0, 60);
  if (!esTipo(tipo) || !esRubro(rubro)) volver("error", "Elige qué quieres hacer y el rubro del anuncio.", ancla);
  if (titulo.length < 3) volver("error", "Escribe un título de al menos 3 letras.", ancla);
  if (!nombre) volver("error", "Escribe el nombre con el que te verán tus vecinos.", ancla);

  let precio: number | null = null;
  const precioTxt = texto(f, "precio").replace(/[$,\s]/g, "");
  if (tipo !== "regalo" && precioTxt) {
    const n = Number(precioTxt);
    if (!Number.isFinite(n) || n < 0 || n >= 10000000) volver("error", "Revisa el precio: escribe solo la cantidad en pesos.", ancla);
    precio = Math.round(n * 100) / 100;
  }

  const whatsappTxt = texto(f, "whatsapp");
  const whatsapp = whatsappTxt ? normalizarWhatsapp(whatsappTxt) : null;
  if (whatsappTxt && !whatsapp) volver("error", "Revisa el número de WhatsApp: escribe 10 dígitos.", ancla);
  if (!whatsapp) volver("error", "Escribe un número de WhatsApp para que tus vecinos te contacten.", ancla);

  return { tipo, rubro, titulo, descripcion, nombre, precio, whatsapp };
}

/** Fotos recién subidas (campos foto_1…foto_3) que de verdad viven en la carpeta del condominio. */
function fotosNuevas(f: FormData, condominioId: string) {
  return Array.from({ length: MAX_FOTOS_ANUNCIO }, (_, i) => rutaValida(texto(f, `foto_${i + 1}`), condominioId)).filter(
    (r): r is string => !!r && r.startsWith(`${condominioId}/mercado/`),
  );
}

export async function publicarAnuncio(formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) return volver("error", "Tu cuenta no tiene una unidad asignada. Pide a tu administrador que la registre.", "#publicar");
  if (texto(formData, "acepto") !== "si") volver("error", "Para publicar, acepta las reglas del Mercado vecinal.", "#publicar");
  const campos = leerCampos(formData, "#publicar");
  const { error } = await supabase.from("mercado_anuncios").insert({
    condominio_id: condominioId,
    user_id: user.id,
    unidad,
    ...campos,
    fotos: fotosNuevas(formData, condominioId),
  });
  revalidatePath(RUTA);
  if (error) {
    console.error("No se pudo publicar el anuncio", error);
    volver("error", "No se pudo publicar el anuncio. Intenta de nuevo.", "#publicar");
  }
  volver("ok", `Anuncio publicado. Se verá ${DIAS_VIGENCIA_ANUNCIO} días; después puedes renovarlo.`, "#mis-anuncios");
}

export async function editarAnuncio(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const ancla = `#anuncio-${id}`;
  const campos = leerCampos(formData, ancla);
  const { data: actual } = await supabase.from("mercado_anuncios").select("fotos").eq("id", id).single();
  if (!actual) return volver("error", "No encontramos ese anuncio.", "#mis-anuncios");
  const quitar = new Set(formData.getAll("quitar_foto").map(String));
  const fotos = [...(actual.fotos as string[]).filter((r) => !quitar.has(r)), ...fotosNuevas(formData, condominioId)].slice(0, MAX_FOTOS_ANUNCIO);
  const { error } = await supabase.from("mercado_anuncios").update({ ...campos, fotos }).eq("id", id);
  revalidatePath(RUTA);
  if (error) volver("error", error.message.includes("revisión") ? "Este anuncio está en revisión de la administración y no se puede editar." : "No se pudieron guardar los cambios.", ancla);
  volver("ok", "Cambios guardados.", ancla);
}

/** Vuelve a dar 30 días al anuncio (y lo reactiva si estaba marcado como vendido). */
export async function renovarAnuncio(id: string) {
  const { supabase } = await contextoRol(["residente"]);
  const vence = new Date(Date.now() + DIAS_VIGENCIA_ANUNCIO * 86400000).toISOString();
  const { error } = await supabase.from("mercado_anuncios").update({ vence_en: vence, estado: "activo" }).eq("id", id);
  revalidatePath(RUTA);
  if (error) volver("error", "No se pudo renovar el anuncio.", `#anuncio-${id}`);
  volver("ok", `Anuncio renovado por ${DIAS_VIGENCIA_ANUNCIO} días.`, `#anuncio-${id}`);
}

export async function marcarVendido(id: string) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.from("mercado_anuncios").update({ estado: "vendido" }).eq("id", id);
  revalidatePath(RUTA);
  if (error) volver("error", "No se pudo cerrar el anuncio.", `#anuncio-${id}`);
  volver("ok", "Listo: el anuncio ya no se muestra a tus vecinos.", `#anuncio-${id}`);
}

export async function borrarAnuncio(id: string) {
  const { supabase, user } = await contextoRol(["residente"]);
  const { error } = await supabase.from("mercado_anuncios").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath(RUTA);
  if (error) volver("error", "No se pudo borrar el anuncio.", "#mis-anuncios");
  volver("ok", "Anuncio borrado.", "#mis-anuncios");
}

export async function reportarAnuncio(id: string, formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const motivo = texto(formData, "motivo").slice(0, 300);
  if (!unidad) volver("error", "Tu cuenta no tiene una unidad asignada.", `#anuncio-${id}`);
  if (motivo.length < 3) volver("error", "Cuéntanos brevemente por qué reportas el anuncio.", `#anuncio-${id}`);
  const { error } = await supabase.from("mercado_reportes").insert({ anuncio_id: id, condominio_id: condominioId, user_id: user.id, unidad, motivo });
  revalidatePath(RUTA);
  if (error) volver("error", error.code === "23505" ? "Ya habías reportado este anuncio. La administración lo revisará." : "No se pudo enviar el reporte.", `#anuncio-${id}`);
  volver("ok", "Gracias. La administración revisará el anuncio.");
}
