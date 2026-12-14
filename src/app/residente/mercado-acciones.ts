"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { adminClient } from "@/lib/supabase/admin";
import { CATEGORIAS_MERCADO, MOTIVOS_REPORTE } from "@/lib/mercado";
import { cancelarVendedorAlFinal, iniciarSuscripcionVendedor, portalVendedor } from "@/lib/mercado-suscripcion";

const VENDER = "/residente/mercado/vender";
const PEDIDOS = "/residente/mercado/pedidos";
const RUTAS_PERMITIDAS = ["/residente/mercado", VENDER, PEDIDOS];

const aviso = (ruta: string, tipo: "ok" | "error", mensaje: string): never => redirect(`${ruta}?${tipo}=${encodeURIComponent(mensaje)}`);
const texto = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const origen = async () => {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
};
/** Mensaje de error de la base (las funciones del mercado lanzan mensajes en español pensados para el vecino). */
const mensajeBase = (e: { message?: string } | null, porDefecto: string) => {
  const m = e?.message ?? "";
  return m && !/violates|permission|policy|syntax|relation|column|function/i.test(m) ? m : porDefecto;
};

async function contextoMercado() {
  const c = await contextoRol(["residente"]);
  const { data: vendedor } = await c.supabase
    .from("mercado_vendedores")
    .select("id, estado")
    .eq("condominio_id", c.condominioId)
    .eq("user_id", c.user.id)
    .maybeSingle();
  return { ...c, vendedor: vendedor as { id: string; estado: string } | null };
}

// ---------------------------------------------------------------------------------------------
// Tienda del vecino vendedor
// ---------------------------------------------------------------------------------------------

function datosTienda(f: FormData) {
  return {
    negocio: texto(f, "negocio", 80),
    descripcion: texto(f, "descripcion", 500),
    horario: texto(f, "horario", 120),
    datos_transferencia: texto(f, "datos_transferencia", 300),
    acepta_efectivo: f.get("acepta_efectivo") === "on",
  };
}

/** El vecino pide ser vendedor (o vuelve a pedirlo tras un rechazo). La administración decide. */
export async function solicitarVendedor(formData: FormData) {
  const { supabase, user, condominioId, vendedor } = await contextoMercado();
  const datos = datosTienda(formData);
  if (datos.negocio.length < 2) aviso(VENDER, "error", "Escribe el nombre de tu negocio.");
  if (!datos.acepta_efectivo && !datos.datos_transferencia) aviso(VENDER, "error", "Acepta efectivo o escribe tus datos para transferencia.");
  if (formData.get("acepto_reglas") !== "on") aviso(VENDER, "error", "Para vender necesitas aceptar las reglas del mercado.");
  const ahora = new Date().toISOString();
  if (vendedor && vendedor.estado !== "rechazado") aviso(VENDER, "error", "Ya tienes una solicitud o una tienda.");
  const { error } = vendedor
    ? await supabase.from("mercado_vendedores").update({ ...datos, estado: "solicitud", reglas_aceptadas_en: ahora }).eq("id", vendedor.id)
    : await supabase.from("mercado_vendedores").insert({ ...datos, condominio_id: condominioId, user_id: user.id, reglas_aceptadas_en: ahora });
  if (error) aviso(VENDER, "error", mensajeBase(error, "No se pudo enviar tu solicitud. Intenta de nuevo."));
  revalidatePath(VENDER);
  aviso(VENDER, "ok", "Enviamos tu solicitud a la administración. Te avisaremos cuando la revise.");
}

/** El vendedor actualiza los datos de su tienda (no su estado). */
export async function guardarTienda(formData: FormData) {
  const { supabase, vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const datos = datosTienda(formData);
  if (datos.negocio.length < 2) aviso(VENDER, "error", "Escribe el nombre de tu negocio.");
  if (!datos.acepta_efectivo && !datos.datos_transferencia) aviso(VENDER, "error", "Acepta efectivo o escribe tus datos para transferencia.");
  const { error } = await supabase.from("mercado_vendedores").update(datos).eq("id", vendedor!.id);
  if (error) aviso(VENDER, "error", mensajeBase(error, "No se pudieron guardar los datos."));
  revalidatePath(VENDER);
  aviso(VENDER, "ok", "Datos de tu tienda guardados.");
}

// ---------------------------------------------------------------------------------------------
// Suscripción para publicar (Stripe, modo de prueba)
// ---------------------------------------------------------------------------------------------

export async function suscribirseMercado() {
  const { user, vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const r = await iniciarSuscripcionVendedor(vendedor!.id, user.id, user.email ?? null, await origen());
  if (!r.ok) return aviso(VENDER, "error", r.error);
  redirect(r.url!);
}

export async function portalMercado() {
  const { vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const r = await portalVendedor(vendedor!.id, await origen());
  if (!r.ok) return aviso(VENDER, "error", r.error);
  redirect(r.url!);
}

export async function cancelarSuscripcionMercado(cancelar: boolean) {
  const { vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const r = await cancelarVendedorAlFinal(vendedor!.id, cancelar);
  revalidatePath(VENDER);
  if (!r.ok) aviso(VENDER, "error", r.error);
  aviso(VENDER, "ok", cancelar ? "Tu suscripción termina al final del mes pagado. Hasta entonces sigues publicando." : "Tu suscripción sigue y se renovará cada mes.");
}

// ---------------------------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------------------------

const TIPOS_FOTO: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_FOTO = 5 * 1024 * 1024;

function fotoValida(b: Uint8Array, tipo: string) {
  if (tipo === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (tipo === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
}

/** Crea o edita un producto del vendedor. La foto es opcional; si llega una nueva, reemplaza la anterior. */
export async function guardarProducto(id: string | null, formData: FormData) {
  const { supabase, condominioId, vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const nombre = texto(formData, "nombre", 80);
  const precio = Number(String(formData.get("precio") ?? "").replace(",", "."));
  const categoria = String(formData.get("categoria") ?? "otro");
  if (nombre.length < 2) aviso(VENDER, "error", "Escribe el nombre del producto.");
  if (!(precio > 0 && precio <= 100000)) aviso(VENDER, "error", "Escribe un precio mayor que cero.");
  const fila: Record<string, unknown> = {
    nombre,
    precio: Math.round(precio * 100) / 100,
    categoria: categoria in CATEGORIAS_MERCADO ? categoria : "otro",
    descripcion: texto(formData, "descripcion", 500),
    alergenos: texto(formData, "alergenos", 300),
  };

  let rutaNueva: string | null = null;
  const archivo = formData.get("foto");
  if (archivo instanceof File && archivo.size > 0) {
    const ext = TIPOS_FOTO[archivo.type];
    if (!ext) aviso(VENDER, "error", "La foto debe ser PNG, JPG o WebP.");
    if (archivo.size > MAX_FOTO) aviso(VENDER, "error", "La foto pesa más de 5 MB.");
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    if (!fotoValida(bytes, archivo.type)) aviso(VENDER, "error", "La foto no es válida.");
    rutaNueva = `${condominioId}/mercado/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("evidencias").upload(rutaNueva, bytes, { contentType: archivo.type, upsert: false });
    if (error) aviso(VENDER, "error", "No se pudo subir la foto.");
    fila.foto_ruta = rutaNueva;
  }

  let anterior: string | null = null;
  if (id) {
    const { data: actual } = await supabase.from("mercado_productos").select("foto_ruta").eq("id", id).eq("vendedor_id", vendedor!.id).maybeSingle();
    if (!actual) aviso(VENDER, "error", "No se encontró el producto.");
    anterior = actual!.foto_ruta;
  }
  const { error } = id
    ? await supabase.from("mercado_productos").update(fila).eq("id", id).eq("vendedor_id", vendedor!.id)
    : await supabase.from("mercado_productos").insert({ ...fila, vendedor_id: vendedor!.id, condominio_id: condominioId });
  if (error) {
    if (rutaNueva) await adminClient().storage.from("evidencias").remove([rutaNueva]);
    aviso(VENDER, "error", mensajeBase(error, "No se pudo guardar el producto. Revisa que tu tienda esté aprobada y tu suscripción al corriente."));
  }
  if (rutaNueva && anterior) await adminClient().storage.from("evidencias").remove([anterior]);
  revalidatePath(VENDER);
  revalidatePath("/residente/mercado");
  aviso(VENDER, "ok", id ? "Producto actualizado." : "Producto publicado.");
}

export async function alternarDisponible(id: string, disponible: boolean) {
  const { supabase, vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const { error } = await supabase.from("mercado_productos").update({ disponible }).eq("id", id).eq("vendedor_id", vendedor!.id);
  if (error) aviso(VENDER, "error", mensajeBase(error, "No se pudo cambiar el producto."));
  revalidatePath(VENDER);
  revalidatePath("/residente/mercado");
  aviso(VENDER, "ok", disponible ? "El producto está disponible." : "El producto quedó como agotado.");
}

export async function eliminarProducto(id: string) {
  const { supabase, vendedor } = await contextoMercado();
  if (!vendedor) aviso(VENDER, "error", "Primero pide ser vendedor.");
  const { data } = await supabase.from("mercado_productos").select("foto_ruta").eq("id", id).eq("vendedor_id", vendedor!.id).maybeSingle();
  if (!data) aviso(VENDER, "error", "No se encontró el producto.");
  const { error } = await supabase.from("mercado_productos").delete().eq("id", id).eq("vendedor_id", vendedor!.id);
  if (error) aviso(VENDER, "error", "No se pudo eliminar el producto.");
  if (data!.foto_ruta) await adminClient().storage.from("evidencias").remove([data!.foto_ruta]);
  revalidatePath(VENDER);
  revalidatePath("/residente/mercado");
  aviso(VENDER, "ok", "Producto eliminado.");
}

// ---------------------------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------------------------

/** El comprador hace un pedido a un vendedor. Las cantidades llegan como campos «cant_{producto}». */
export async function hacerPedido(vendedorId: string, formData: FormData) {
  const { supabase } = await contextoRol(["residente"]);
  const ruta = `/residente/mercado/${vendedorId}`;
  const partidas = [...formData.entries()]
    .filter(([k]) => k.startsWith("cant_"))
    .map(([k, v]) => ({ producto_id: k.slice(5), cantidad: Math.max(0, Math.min(50, Number(v) | 0)) }))
    .filter((p) => p.cantidad > 0 && /^[0-9a-f-]{36}$/i.test(p.producto_id));
  if (!partidas.length) aviso(ruta, "error", "Elige al menos un producto.");
  const { error } = await supabase.rpc("mercado_crear_pedido", {
    p_vendedor: vendedorId,
    p_partidas: partidas,
    p_entrega: String(formData.get("entrega") ?? ""),
    p_hora: texto(formData, "hora", 60),
    p_forma_pago: String(formData.get("forma_pago") ?? ""),
    p_notas: texto(formData, "notas", 300),
  });
  if (error) aviso(ruta, "error", mensajeBase(error, "No se pudo hacer el pedido. Intenta de nuevo."));
  revalidatePath(PEDIDOS);
  aviso(PEDIDOS, "ok", "Pedido enviado. El vendedor recibe un aviso y te avisaremos cuando lo acepte.");
}

/** Cambia el estado de un pedido (vendedor: aceptar, listo, entregado o cancelar; comprador: cancelar si es nuevo). */
export async function cambiarEstadoPedido(pedidoId: string, estado: string, volver: string, formData?: FormData) {
  const { supabase } = await contextoRol(["residente"]);
  const ruta = RUTAS_PERMITIDAS.includes(volver) ? volver : PEDIDOS;
  const { error } = await supabase.rpc("mercado_cambiar_estado", { p_pedido: pedidoId, p_estado: estado, p_motivo: formData ? texto(formData, "motivo", 300) : "" });
  if (error) aviso(ruta, "error", mensajeBase(error, "No se pudo cambiar el pedido."));
  revalidatePath(VENDER);
  revalidatePath(PEDIDOS);
  aviso(ruta, "ok", estado === "cancelado" ? "Pedido cancelado." : "Pedido actualizado.");
}

export async function marcarPagado(pedidoId: string, pagado: boolean) {
  const { supabase } = await contextoRol(["residente"]);
  const { error } = await supabase.rpc("mercado_marcar_pagado", { p_pedido: pedidoId, p_pagado: pagado });
  if (error) aviso(VENDER, "error", mensajeBase(error, "No se pudo marcar el pago."));
  revalidatePath(VENDER);
  revalidatePath(PEDIDOS);
  aviso(VENDER, "ok", pagado ? "Marcado como pagado." : "Marcado como pendiente de pago.");
}

// ---------------------------------------------------------------------------------------------
// Reportes de vecinos
// ---------------------------------------------------------------------------------------------

export async function reportarMercado(formData: FormData) {
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const uuid = (k: string) => {
    const v = String(formData.get(k) ?? "");
    return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
  };
  const vendedorId = uuid("vendedor_id");
  const motivo = String(formData.get("motivo") ?? "");
  const detalle = texto(formData, "detalle", 500);
  if (!vendedorId) aviso(PEDIDOS, "error", "No se encontró el vendedor.");
  if (!(motivo in MOTIVOS_REPORTE)) aviso(PEDIDOS, "error", "Elige el motivo del reporte.");
  if (detalle.length < 5) aviso(PEDIDOS, "error", "Cuéntale a la administración qué pasó.");
  const { error } = await supabase.from("mercado_reportes").insert({
    condominio_id: condominioId,
    reporta_id: user.id,
    vendedor_id: vendedorId,
    pedido_id: uuid("pedido_id"),
    producto_id: uuid("producto_id"),
    motivo,
    detalle,
  });
  if (error) aviso(PEDIDOS, "error", "No se pudo enviar el reporte. Intenta de nuevo.");
  aviso(PEDIDOS, "ok", "Enviamos tu reporte a la administración.");
}
