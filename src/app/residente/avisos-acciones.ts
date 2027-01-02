"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { CAMPO_TAG, tagsDeFormulario } from "@/lib/tags-aviso";
import { inicioPdf, tipoReal, type TipoComprobante } from "@/lib/tipo-archivo";

const RUTA = "/residente/perfil";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?aviso_${tipo}=${encodeURIComponent(mensaje)}#avisar-pago`);
const EXTENSION: Record<TipoComprobante, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf" };
const MAX = 4 * 1024 * 1024;

/** El residente confirma su teléfono/celular y si es propietario o residente (se guarda en el directorio de su unidad). */
export async function completarMisDatos(formData: FormData) {
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  const volver = (tipo: "ok" | "error", m: string): never => redirect(`${RUTA}?datos_${tipo}=${encodeURIComponent(m)}#mis-datos`);
  if (!unidad) volver("error", "Tu cuenta no tiene una unidad asignada.");
  const telefono = String(formData.get("telefono") ?? "").trim();
  const celular = String(formData.get("celular") ?? "").trim();
  if (!telefono && !celular) volver("error", "Escribe al menos un teléfono o un celular.");
  const valido = (t: string) => !t || /^[0-9+()\-\s.]{7,25}$/.test(t);
  if (!valido(telefono) || !valido(celular)) volver("error", "Revisa el número: usa solo dígitos (7 a 25 caracteres).");
  const { error } = await supabase.rpc("completar_mi_contacto", { p_condominio: condominioId, p_unidad: unidad, p_tipo: "residente", p_telefono: telefono, p_celular: celular });
  if (error) volver("error", "No se pudieron guardar tus datos. Intenta de nuevo.");
  revalidatePath(RUTA);
  volver("ok", "Gracias, tus datos quedaron actualizados.");
}

/** El residente avisa que ya transfirió: monto, fecha, referencia y comprobante. La administración lo confirma y registra el pago. */
export async function avisarPago(formData: FormData) {
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) aviso("error", "Tu cuenta no tiene una unidad asignada.");
  const monto = Math.round(Number(String(formData.get("monto") ?? "").replace(/[$,\s]/g, "")) * 100) / 100;
  const fecha = String(formData.get("fecha") ?? "");
  const cuotaIds = [...new Set(formData.getAll("cuota").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 60);
  const referencia = String(formData.get("referencia") ?? "").trim().slice(0, 80) || null;
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 300) || null;
  if (!(monto > 0) || monto > 1000000) aviso("error", "Escribe el monto que transferiste.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha)) || fecha > new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })) aviso("error", "Revisa la fecha de la transferencia.");

  const tags = tagsDeFormulario(formData);

  // Un pago puede cubrir varias cuotas: se guardan las que marcó (solo las de su unidad).
  let cuotas: string[] = [];
  if (cuotaIds.length) {
    const { data } = await supabase.from("cuotas").select("id").in("id", cuotaIds).eq("condominio_id", condominioId).eq("unidad", unidad ?? "").order("vence");
    cuotas = (data ?? []).map((c) => c.id as string);
  }

  let ruta: string | null = null;
  const archivo = formData.get("comprobante");
  if (!(archivo instanceof File) || archivo.size === 0) aviso("error", "Adjunta el comprobante de tu pago.");
  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > MAX) aviso("error", "El comprobante pesa más de 4 MB.");
    let bytes = new Uint8Array(await archivo.arrayBuffer());
    // Manda el contenido, no el tipo que declara el teléfono: una captura PNG guardada como .jpg es válida
    const tipo = tipoReal(bytes);
    if (!tipo) return aviso("error", "No pudimos leer el comprobante. Envía una foto (JPG, PNG o WebP), una captura de pantalla o un PDF.");
    if (tipo === "application/pdf") bytes = bytes.subarray(inicioPdf(bytes));
    ruta = `${condominioId}/avisos/${crypto.randomUUID()}.${EXTENSION[tipo]}`;
    const { error } = await supabase.storage.from("evidencias").upload(ruta, bytes, { contentType: tipo, upsert: false });
    if (error) aviso("error", "No se pudo subir el comprobante. Inténtalo de nuevo.");
  }

  const { error } = await supabase.from("avisos_pago").insert({ condominio_id: condominioId, unidad, user_id: user.id, cuota_id: cuotas.length === 1 ? cuotas[0] : null, cuotas: cuotas.length ? cuotas : null, monto, fecha, referencia, nota, comprobante: ruta, ...(tags.peatonal + tags.vehicular > 0 ? { [CAMPO_TAG.peatonal]: tags.peatonal, [CAMPO_TAG.vehicular]: tags.vehicular } : {}) });
  if (error) {
    if (ruta) await supabase.storage.from("evidencias").remove([ruta]);
    // P0001: lo que revisa la base (precio de los tags y que el monto los incluya)
    aviso("error", error.code === "P0001" ? error.message : "No se pudo enviar el aviso.");
  }
  revalidatePath(RUTA);
  aviso("ok", "Aviso enviado. La administración lo revisará y registrará tu pago.");
}
