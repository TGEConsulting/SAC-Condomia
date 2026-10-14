"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo, plantillaEstadoBancario } from "@/lib/envio";

const RUTA = "/admin/estados-bancarios";
const LOTE = 25;
const MAX = 4 * 1024 * 1024; // límite de Vercel por solicitud: 4.5 MB
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const etiquetaPeriodo = (ym: string) => {
  const [a, m] = ym.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
};

/** Mes (AAAA-MM) que indica el nombre del archivo: «01 2026 …», «2026-01 …» o «2026_01…». */
function mesDelNombre(nombre: string): string | null {
  const a = nombre.match(/^(\d{2})[ _.-]+(20\d{2})(?!\d)/);
  if (a && Number(a[1]) >= 1 && Number(a[1]) <= 12) return `${a[2]}-${a[1]}`;
  const b = nombre.match(/^(20\d{2})[ _.-]+(\d{2})(?!\d)/);
  if (b && Number(b[2]) >= 1 && Number(b[2]) <= 12) return `${b[1]}-${b[2]}`;
  return null;
}

/** Sube el PDF del estado de cuenta del banco de un mes (el cliente envía un archivo por llamada). */
export async function subirEstadoBancario(formData: FormData): Promise<{ ok: boolean; mensaje: string }> {
  const { supabase, user, condominioId } = await contextoAdmin();
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: "Archivo vacío." };
  const f = archivo;
  const mes = mesDelNombre(f.name) ?? String(formData.get("periodo") ?? "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { ok: false, mensaje: `${f.name}: no se pudo saber el mes; elígelo en el campo Mes.` };
  if (f.type !== "application/pdf") return { ok: false, mensaje: `${f.name}: debe ser PDF.` };
  if (f.size > MAX) return { ok: false, mensaje: `${f.name}: pesa más de 4 MB.` };
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) return { ok: false, mensaje: `${f.name}: no es un PDF válido.` };
  const periodo = `${mes}-01`;
  const { data: ya } = await supabase.from("estados_bancarios").select("id").eq("condominio_id", condominioId).eq("periodo", periodo).maybeSingle();
  if (ya) return { ok: false, mensaje: `${etiquetaPeriodo(mes)}: ya estaba subido (elimínalo para reemplazarlo).` };
  const ruta = `${condominioId}/${mes}-${crypto.randomUUID()}.pdf`;
  const { error } = await supabase.storage.from("estados_bancarios").upload(ruta, bytes, { contentType: "application/pdf", upsert: false });
  if (error) return { ok: false, mensaje: `${f.name}: no se pudo subir.` };
  const { error: e2 } = await supabase.from("estados_bancarios").insert({ condominio_id: condominioId, periodo, titulo: `Estado de cuenta bancario · ${etiquetaPeriodo(mes)}`, ruta, subido_por: user.id });
  if (e2) {
    await supabase.storage.from("estados_bancarios").remove([ruta]);
    return { ok: false, mensaje: `${f.name}: no se pudo guardar.` };
  }
  revalidatePath(RUTA);
  return { ok: true, mensaje: `${etiquetaPeriodo(mes)}: subido.` };
}

/** Envía el estado de cuenta (PDF adjunto) a los firmantes que aún no lo recibieron, en lotes. */
export async function enviarEstadoBancario(id: string, formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  if (formData.get("confirmo") !== "on") aviso("error", "Marca la casilla para confirmar el envío.");
  if (!correoConfigurado()) aviso("error", "El envío de correo no está configurado en el servidor.");
  const { data: estado } = await supabase.from("estados_bancarios").select("id, periodo, ruta").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!estado) aviso("error", "No se encontró el estado de cuenta.");
  const { data: pdf } = await supabase.storage.from("estados_bancarios").download(estado!.ruta);
  if (!pdf) aviso("error", "No se pudo leer el archivo del estado de cuenta.");
  const base64 = Buffer.from(await pdf!.arrayBuffer()).toString("base64");
  const { data: dest, error } = await supabase.rpc("destinatarios_estado_bancario", { p_estado: id });
  if (error) aviso("error", "No se pudo calcular quién debe recibirlo.");

  type D = { user_id: string; unidad: string; correo: string; nombre: string };
  const grupos = new Map<string, D[]>();
  for (const d of (dest ?? []) as D[]) grupos.set(d.correo.toLowerCase(), [...(grupos.get(d.correo.toLowerCase()) ?? []), d]);
  const periodo = etiquetaPeriodo(estado!.periodo.slice(0, 7));
  let enviados = 0;
  let fallidos = 0;
  for (const [correo, filas] of [...grupos.entries()].slice(0, LOTE)) {
    const { asunto, html } = plantillaEstadoBancario({ condominio: condominio.nombre, nombre: filas[0].nombre, periodo, unidades: filas.map((f) => f.unidad) });
    const r = await enviarCorreo([correo], asunto, html, [{ filename: `Estado de cuenta ${estado!.periodo.slice(0, 7)}.pdf`, content: base64 }]);
    if (r.ok) {
      enviados++;
      await supabase.from("envios_estado_bancario").insert(filas.map((f) => ({ estado_id: id, user_id: f.user_id, unidad: f.unidad, correo })));
    } else fallidos++;
    await new Promise((res) => setTimeout(res, 600));
  }
  revalidatePath(RUTA);
  const quedan = Math.max(0, grupos.size - enviados - fallidos);
  aviso(fallidos ? "error" : "ok", `Se enviaron ${enviados} correos${fallidos ? `; ${fallidos} fallaron` : ""}. Quedan ${quedan} por enviar.`);
}

export async function eliminarEstadoBancario(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("estados_bancarios").select("ruta").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (data?.ruta) await supabase.storage.from("estados_bancarios").remove([data.ruta]);
  await supabase.from("estados_bancarios").delete().eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Estado de cuenta eliminado.");
}

/** Exigir (o no) estar al corriente para recibir y consultar los estados de cuenta, como indica el aviso. */
export async function alternarExigirCorriente(valor: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("cobranza_reglas").update({ estados_requieren_corriente: valor }).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", valor ? "Solo reciben el estado de cuenta quienes firmaron y están al corriente." : "Reciben el estado de cuenta todos los que firmaron, aunque tengan adeudos.");
}
