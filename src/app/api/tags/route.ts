import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { asignarTagHikvision, eliminarTagHikvision, HikvisionError } from "@/lib/hikvision";
import { autorizarAdmin, CARD_NO_VALIDO, ES_UUID, puertasDeTipo, TIPOS_TAG, type TagAcceso } from "@/lib/tags-auth";

export const runtime = "nodejs";
export const maxDuration = 30;

const error = (mensaje: string, estado: number) => NextResponse.json({ ok: false, error: mensaje }, { status: estado });
const mensajeDe = (e: unknown) => (e instanceof HikvisionError ? e.message : "Error inesperado al comunicarse con el controlador.");

interface CuerpoAlta {
  unidad?: string;
  nombre_residente?: string;
  card_no?: string;
  tipo?: string;
  user_id?: string | null;
}

/** Alta de tag: guarda en Supabase y lo registra en el controlador. */
export async function POST(req: Request) {
  const ctx = await autorizarAdmin();
  if (!ctx) return error("No autorizado.", 401);
  const { supabase, condominioId } = ctx;

  const body = (await req.json().catch(() => null)) as CuerpoAlta | null;
  const unidad = body?.unidad?.trim() ?? "";
  const nombre = body?.nombre_residente?.trim() ?? "";
  const cardNo = body?.card_no?.trim() ?? "";
  const userId = body?.user_id ?? null;
  const tipo = TIPOS_TAG.find((t) => t === body?.tipo);
  if (!tipo) return error("Elige el tipo de tag: peatonal o vehicular.", 400);
  if (!unidad) return error("Selecciona la unidad.", 400);
  if (!nombre) return error("Indica el nombre del residente.", 400);
  if (!CARD_NO_VALIDO.test(cardNo)) return error("El número de tag debe tener de 1 a 20 letras o números.", 400);
  if (userId && !ES_UUID.test(userId)) return error("Residente inválido.", 400);

  const { data: existeUnidad } = await supabase.from("unidades").select("id").eq("condominio_id", condominioId).eq("numero", unidad).maybeSingle();
  if (!existeUnidad) return error(`La unidad ${unidad} no existe en este condominio.`, 400);

  // Un tag dado de baja (inactivo) de este condominio se puede reutilizar.
  const { data: previo } = await supabase.from("tags_acceso").select("id, condominio_id, estado").eq("card_no", cardNo).maybeSingle();
  if (previo && (previo.condominio_id !== condominioId || previo.estado !== "inactivo")) return error("Ese número de tag ya está registrado.", 409);

  const datos = { condominio_id: condominioId, unidad, user_id: userId, nombre_residente: nombre, card_no: cardNo, tipo, estado: "activo", sincronizado_hikvision: false, error_sincronizacion: null, actualizado_en: new Date().toISOString() };
  const consulta = previo ? supabase.from("tags_acceso").update(datos).eq("id", previo.id) : supabase.from("tags_acceso").insert(datos);
  const { data: creado, error: errDb } = await consulta.select("id").single();
  if (errDb || !creado) return error("No se pudo guardar el tag. Intenta de nuevo.", 500);

  // Si la unidad está bloqueada por morosidad, el tag nace suspendido.
  const admin = adminClient();
  await admin.rpc("fn_sincronizar_tags_unidad", { p_condominio: condominioId, p_unidad: unidad });
  const { data: tag } = await supabase.from("tags_acceso").select("*").eq("id", creado.id).single<TagAcceso>();
  if (!tag) return error("No se pudo leer el tag guardado.", 500);

  try {
    await asignarTagHikvision({ employeeNo: tag.employee_no, nombre: tag.nombre_residente, cardNo: tag.card_no, habilitado: tag.estado === "activo", puertas: puertasDeTipo(tag.tipo) });
    await supabase.from("tags_acceso").update({ sincronizado_hikvision: true, error_sincronizacion: null }).eq("id", tag.id);
  } catch (e) {
    const msg = mensajeDe(e);
    await supabase.from("tags_acceso").update({ error_sincronizacion: msg }).eq("id", tag.id);
    return NextResponse.json({ ok: false, error: `El tag se guardó, pero no se sincronizó con el controlador: ${msg}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true, mensaje: tag.estado === "activo" ? "Tag registrado y sincronizado." : "Tag registrado; quedó suspendido porque la unidad tiene adeudo." });
}

/** Baja de tag: lo elimina del controlador y lo marca como inactivo. */
export async function DELETE(req: Request) {
  const ctx = await autorizarAdmin();
  if (!ctx) return error("No autorizado.", 401);
  const { supabase, condominioId } = ctx;

  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  if (!body?.id || !ES_UUID.test(body.id)) return error("Tag inválido.", 400);

  const { data: tag } = await supabase.from("tags_acceso").select("id, card_no").eq("id", body.id).eq("condominio_id", condominioId).neq("estado", "inactivo").maybeSingle();
  if (!tag) return error("El tag no existe.", 404);

  try {
    await eliminarTagHikvision(tag.card_no);
  } catch (e) {
    return error(`No se pudo eliminar del controlador: ${mensajeDe(e)}`, 502);
  }
  const { error: errDb } = await supabase.from("tags_acceso").update({ estado: "inactivo", sincronizado_hikvision: true, error_sincronizacion: null, actualizado_en: new Date().toISOString() }).eq("id", tag.id);
  if (errDb) return error("Se eliminó del controlador, pero falló la actualización en la base de datos.", 500);
  return NextResponse.json({ ok: true, mensaje: "Tag eliminado." });
}
