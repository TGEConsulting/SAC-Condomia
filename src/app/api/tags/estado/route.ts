import { NextResponse } from "next/server";
import { cambiarEstadoUsuarioHikvision, HikvisionError } from "@/lib/hikvision";
import { autorizarAdmin, ES_UUID } from "@/lib/tags-auth";

export const runtime = "nodejs";
export const maxDuration = 30;

const error = (mensaje: string, estado: number) => NextResponse.json({ ok: false, error: mensaje }, { status: estado });

/** Suspende o reactiva un tag (habilita/inhabilita al usuario en el controlador). */
export async function PATCH(req: Request) {
  const ctx = await autorizarAdmin();
  if (!ctx) return error("No autorizado.", 401);
  const { supabase, condominioId } = ctx;

  const body = (await req.json().catch(() => null)) as { id?: string; estado?: string } | null;
  if (!body?.id || !ES_UUID.test(body.id)) return error("Tag inválido.", 400);
  if (body.estado !== "activo" && body.estado !== "suspendido") return error("El estado debe ser «activo» o «suspendido».", 400);

  const { data: tag } = await supabase.from("tags_acceso").select("id, employee_no").eq("id", body.id).eq("condominio_id", condominioId).neq("estado", "inactivo").maybeSingle();
  if (!tag) return error("El tag no existe.", 404);

  let sincronizado = true;
  let aviso: string | null = null;
  try {
    await cambiarEstadoUsuarioHikvision(tag.employee_no, body.estado === "activo");
  } catch (e) {
    sincronizado = false;
    aviso = e instanceof HikvisionError ? e.message : "Error inesperado al comunicarse con el controlador.";
  }
  const { error: errDb } = await supabase
    .from("tags_acceso")
    .update({ estado: body.estado, sincronizado_hikvision: sincronizado, error_sincronizacion: aviso, actualizado_en: new Date().toISOString() })
    .eq("id", tag.id);
  if (errDb) return error("No se pudo actualizar el estado en la base de datos.", 500);
  if (!sincronizado) return NextResponse.json({ ok: false, error: `El estado se guardó, pero no se pudo sincronizar con el controlador: ${aviso}` }, { status: 502 });
  return NextResponse.json({ ok: true, mensaje: body.estado === "activo" ? "Tag reactivado." : "Tag suspendido." });
}
