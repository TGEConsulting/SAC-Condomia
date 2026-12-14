"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { cancelarVendedorAlFinal } from "@/lib/mercado-suscripcion";

const RUTA = "/admin/mercado";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const motivo = (f?: FormData) => String(f?.get("motivo") ?? "").trim().slice(0, 300);
const ESTADOS = ["aprobado", "rechazado", "pausado", "baja"];

/** Aprobar, rechazar, pausar, reactivar o dar de baja a un vecino vendedor. */
export async function cambiarEstadoVendedor(id: string, estado: string, formData?: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  if (!ESTADOS.includes(estado)) aviso("error", "Estado inválido.");
  const { data: v } = await supabase.from("mercado_vendedores").select("negocio").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!v) aviso("error", "No se encontró al vendedor.");
  const { error } = await supabase.from("mercado_vendedores").update({ estado, motivo_estado: motivo(formData) }).eq("id", id).eq("condominio_id", condominioId);
  if (error) aviso("error", "No se pudo cambiar al vendedor. Intenta de nuevo.");
  // Al dar de baja, su suscripción para publicar deja de renovarse (termina al final del mes pagado).
  let nota = "";
  if (estado === "baja") {
    const r = await cancelarVendedorAlFinal(id, true);
    if (r.ok) nota = " Su suscripción termina al final del mes pagado.";
  }
  revalidatePath(RUTA);
  const texto: Record<string, string> = { aprobado: "aprobado", rechazado: "no aprobado", pausado: "en pausa", baja: "dado de baja" };
  aviso("ok", `«${v!.negocio}» quedó ${texto[estado]}. Le avisamos al vecino.${nota}`);
}

/** Cortesía: el vendedor publica sin pagar suscripción. Solo el superadministrador (la base también lo exige). */
export async function alternarCortesia(id: string, exento: boolean) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const { data: perfil } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  if (!perfil?.es_superadmin) aviso("error", "Solo el superadministrador puede dar la cortesía.");
  const { error } = await supabase.from("mercado_vendedores").update({ exento_suscripcion: exento }).eq("id", id).eq("condominio_id", condominioId);
  if (error) aviso("error", "No se pudo cambiar la cortesía.");
  revalidatePath(RUTA);
  aviso("ok", exento ? "Cortesía activada: publica sin pagar suscripción." : "Cortesía quitada: para publicar necesita su suscripción.");
}

export async function ocultarProducto(id: string, ocultar: boolean, formData?: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase
    .from("mercado_productos")
    .update({ oculto_por_admin: ocultar, motivo_oculto: ocultar ? motivo(formData) : "" })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  if (error) aviso("error", "No se pudo cambiar el producto.");
  revalidatePath(RUTA);
  aviso("ok", ocultar ? "Producto oculto para los vecinos." : "El producto se ve de nuevo.");
}

export async function cancelarPedidoAdmin(id: string, formData?: FormData) {
  const { supabase } = await contextoAdmin();
  const { error } = await supabase.rpc("mercado_cambiar_estado", { p_pedido: id, p_estado: "cancelado", p_motivo: motivo(formData) });
  if (error) aviso("error", "No se pudo cancelar el pedido.");
  revalidatePath(RUTA);
  aviso("ok", "Pedido cancelado. Le avisamos al comprador y al vendedor.");
}

export async function atenderReporte(id: string, formData?: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const nota = String(formData?.get("nota") ?? "").trim().slice(0, 500);
  const { error } = await supabase
    .from("mercado_reportes")
    .update({ estado: "atendido", nota_admin: nota, atendido_por: user.id, atendido_en: new Date().toISOString() })
    .eq("id", id)
    .eq("condominio_id", condominioId);
  if (error) aviso("error", "No se pudo marcar el reporte.");
  revalidatePath(RUTA);
  aviso("ok", "Reporte marcado como atendido.");
}
