"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rutaValida } from "@/lib/fotos";
import { leerFiscales, leerProveedor, type DatosFiscales } from "@/lib/proveedores";
import { leerProveedores, llaveProveedor } from "@/lib/importar-proveedores";
import { cuentaPorDefecto } from "@/lib/cuentas";

const RUTA = "/admin/proveedores";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

const DOCUMENTOS = ["constancia_fiscal", "opinion_cumplimiento", "caratula_bancaria"] as const;

/** Guarda los datos fiscales y bancarios. Un documento solo se reemplaza si se subió uno nuevo. */
async function guardarFiscales(supabase: SupabaseClient, condominioId: string, proveedorId: string, datos: DatosFiscales, formData: FormData) {
  const documentos: Record<string, string> = {};
  for (const k of DOCUMENTOS) {
    const ruta = rutaValida(String(formData.get(k) ?? ""), condominioId);
    if (ruta) documentos[k] = ruta;
  }
  const { error } = await supabase
    .from("proveedores_fiscales")
    .upsert({ proveedor_id: proveedorId, condominio_id: condominioId, ...datos, ...documentos, actualizado_en: new Date().toISOString() }, { onConflict: "proveedor_id" });
  return !error;
}

export async function crearProveedor(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const d = leerProveedor(formData);
  if ("error" in d) aviso("error", d.error);
  const fiscales = leerFiscales(formData);
  if ("error" in fiscales) aviso("error", fiscales.error);
  const { data, error } = await supabase
    .from("proveedores_autorizados")
    .insert({ condominio_id: condominioId, ...(d as object), estado: "autorizado", registrado_por: user.id, aprobado_por: user.id, aprobado_en: new Date().toISOString() })
    .select("id")
    .single();
  revalidatePath(RUTA);
  if (error || !data) aviso("error", "No se pudo dar de alta al proveedor.");
  if (!(await guardarFiscales(supabase, condominioId, data!.id, fiscales as DatosFiscales, formData)))
    aviso("error", "El proveedor quedó autorizado, pero no se guardaron sus datos fiscales y bancarios. Ábrelo en Editar y vuelve a guardarlos.");
  aviso("ok", "Proveedor autorizado.");
}

export async function actualizarProveedor(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const d = leerProveedor(formData);
  if ("error" in d) aviso("error", d.error);
  const fiscales = leerFiscales(formData);
  if ("error" in fiscales) aviso("error", fiscales.error);
  const { data, error } = await supabase.from("proveedores_autorizados").update(d as object).eq("id", id).eq("condominio_id", condominioId).select("id");
  revalidatePath(RUTA);
  if (error || !data?.length) aviso("error", "No se pudo guardar.");
  if (!(await guardarFiscales(supabase, condominioId, id, fiscales as DatosFiscales, formData))) aviso("error", "Se guardó el proveedor, pero no sus datos fiscales y bancarios. Inténtalo de nuevo.");
  aviso("ok", "Proveedor actualizado.");
}

export async function cambiarEstadoProveedor(id: string, estado: "autorizado" | "suspendido") {
  const { supabase, user, condominioId } = await contextoAdmin();
  const cambios = estado === "autorizado" ? { estado, aprobado_por: user.id, aprobado_en: new Date().toISOString() } : { estado };
  await supabase.from("proveedores_autorizados").update(cambios).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", estado === "autorizado" ? "Proveedor autorizado." : "Proveedor suspendido: ya no podrá entrar.");
}

export async function eliminarProveedor(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("proveedores_autorizados").delete().eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Proveedor eliminado del catálogo.");
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Código del QR de un proveedor: empieza con P y no se confunde con los pases de visita (6 caracteres). */
const nuevoCodigo = () => "P" + Array.from({ length: 9 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

/** Asigna (o renueva) el QR de acceso de un proveedor autorizado y lo liga a su usuario de la app, para que lo vea en su Inicio. */
export async function asignarQrProveedor(id: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const usuario = String(formData.get("user_id") ?? "").trim() || null;
  if (usuario) {
    const { data: ins } = await supabase.from("inscripciones").select("id").eq("condominio_id", condominioId).eq("user_id", usuario).eq("rol", "proveedor").eq("estado", "activo").maybeSingle();
    if (!ins) aviso("error", "Ese usuario no tiene el rol de proveedor activo en este condominio.");
  }
  const { data, error } = await supabase.from("proveedores_autorizados").update({ user_id: usuario, codigo_qr: nuevoCodigo() }).eq("id", id).eq("condominio_id", condominioId).select("id");
  revalidatePath(RUTA);
  if (error?.code === "23505") aviso("error", "Ese usuario ya tiene un QR asignado en otro proveedor del catálogo.");
  if (error || !data?.length) aviso("error", "No se pudo asignar el QR.");
  aviso("ok", usuario ? "QR asignado. El proveedor ya lo ve en su Inicio." : "QR generado. Imprímelo o compártelo con el proveedor.");
}

export async function quitarQrProveedor(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("proveedores_autorizados").update({ user_id: null, codigo_qr: null }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudo quitar el QR.");
  aviso("ok", "QR retirado: ya no sirve para entrar.");
}

/**
 * Importa la plantilla de proveedores (.xlsx). Los que no existen se dan de alta autorizados; los que ya están
 * (mismo nombre del contacto y empresa) solo se completan: una celda vacía no borra lo que ya tenían.
 * Si la fila trae pago programado y el proveedor aún no está en el programa de gastos, se agrega.
 */
export async function importarProveedores(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const archivo = formData.get("archivo");
  const soloValidar = formData.get("solo_validar") === "on";
  if (!(archivo instanceof File) || archivo.size === 0) aviso("error", "Elige el archivo de Excel (.xlsx) con los proveedores.");
  if ((archivo as File).size > 4 * 1024 * 1024) aviso("error", "El archivo supera los 4 MB.");

  const lectura = await leerProveedores(Buffer.from(await (archivo as File).arrayBuffer()));
  if (lectura.error) aviso("error", lectura.error);
  const problemas = lectura.problemas.slice(0, 6).join("; ") + (lectura.problemas.length > 6 ? `; y ${lectura.problemas.length - 6} más` : "");
  const notas = lectura.avisos.slice(0, 4).join("; ") + (lectura.avisos.length > 4 ? `; y ${lectura.avisos.length - 4} más` : "");
  if (!lectura.filas.length) aviso("error", lectura.problemas.length ? `Ninguna fila se pudo importar. ${problemas}.` : "El archivo no tiene proveedores capturados.");

  const [{ data: previos }, { data: fiscalesPrevios }, { data: programados }, { data: cuentas }] = await Promise.all([
    supabase.from("proveedores_autorizados").select("id, nombre, empresa").eq("condominio_id", condominioId),
    supabase.from("proveedores_fiscales").select("proveedor_id, razon_social, rfc, banco, titular, clabe, cuenta").eq("condominio_id", condominioId),
    supabase.from("gastos_programados").select("proveedor_id").eq("condominio_id", condominioId).eq("activo", true),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true),
  ]);
  const idPorLlave = new Map((previos ?? []).map((p) => [llaveProveedor(p.nombre, p.empresa), p.id as string]));
  const fiscalesDe = new Map((fiscalesPrevios ?? []).map((f) => [f.proveedor_id as string, f]));
  const conPrograma = new Set((programados ?? []).map((p) => p.proveedor_id as string));
  const cuentaId = cuentaPorDefecto(cuentas ?? []) || null;

  // Filas repetidas en el archivo: se usa la última.
  const porLlave = new Map(lectura.filas.map((f) => [llaveProveedor(f.nombre, f.empresa), f]));
  const filas = [...porLlave.values()];
  const nuevos = filas.filter((f) => !idPorLlave.has(llaveProveedor(f.nombre, f.empresa)));
  const sinDias = nuevos.filter((f) => !f.dias);
  const conPago = filas.filter((f) => f.pago && !conPrograma.has(idPorLlave.get(llaveProveedor(f.nombre, f.empresa)) ?? ""));

  if (soloValidar) {
    aviso(
      "ok",
      `Validación: ${nuevos.length} proveedores nuevos y ${filas.length - nuevos.length} ya dados de alta que se completarían` +
        `${conPago.length ? `; ${conPago.length} se agregarían al programa de gastos` : ""}` +
        `${sinDias.length ? `; ${sinDias.length} nuevos sin días de acceso quedarían de lunes a sábado` : ""}` +
        `${problemas ? `. Filas que se omitirían: ${problemas}` : ""}` +
        `${notas ? `. Avisos: ${notas}` : ""}. Desmarca «Solo validar» para importar.`,
    );
  }

  let creados = 0;
  let actualizados = 0;
  let programadosNuevos = 0;
  const fallidos: number[] = [];
  const sinNulos = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null)) as Partial<T>;

  for (const f of filas) {
    let id = idPorLlave.get(llaveProveedor(f.nombre, f.empresa));
    const datos = sinNulos({
      empresa: f.empresa,
      servicio: f.servicio,
      telefono: f.telefono,
      identificacion: f.identificacion,
      unidades: f.unidades,
      dias: f.dias,
      hora_desde: f.hora_desde,
      hora_hasta: f.hora_hasta,
      notas: f.notas,
    });
    if (id) {
      if (Object.keys(datos).length) {
        const { error } = await supabase.from("proveedores_autorizados").update(datos).eq("id", id).eq("condominio_id", condominioId);
        if (error) {
          fallidos.push(f.fila);
          continue;
        }
      }
      actualizados++;
    } else {
      const { data, error } = await supabase
        .from("proveedores_autorizados")
        .insert({
          condominio_id: condominioId,
          nombre: f.nombre,
          unidades: [],
          dias: [1, 2, 3, 4, 5, 6],
          hora_desde: "07:00",
          hora_hasta: "19:00",
          ...datos,
          estado: "autorizado",
          registrado_por: user.id,
          aprobado_por: user.id,
          aprobado_en: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error || !data) {
        fallidos.push(f.fila);
        continue;
      }
      id = data.id as string;
      creados++;
    }

    const fiscales = sinNulos(f.fiscales);
    if (Object.keys(fiscales).length) {
      const antes = fiscalesDe.get(id!) ?? {};
      const { error } = await supabase
        .from("proveedores_fiscales")
        .upsert({ ...antes, ...fiscales, proveedor_id: id, condominio_id: condominioId, actualizado_en: new Date().toISOString() }, { onConflict: "proveedor_id" });
      if (error) fallidos.push(f.fila);
    }

    if (f.pago && !conPrograma.has(id!)) {
      const { error } = await supabase.from("gastos_programados").insert({
        condominio_id: condominioId,
        concepto: `Pagar ${f.empresa || f.nombre}`.slice(0, 160),
        monto: f.pago.monto,
        dia: f.pago.dia,
        cada_meses: f.pago.cada,
        mes_inicio: `${f.pago.inicio}-01`,
        cuenta_id: cuentaId,
        proveedor_id: id,
        proveedor: f.empresa || f.nombre,
      });
      if (error) fallidos.push(f.fila);
      else programadosNuevos++;
    }
  }

  revalidatePath(RUTA);
  revalidatePath("/admin/gastos/programa");
  const partes = [
    `${creados} proveedores dados de alta`,
    `${actualizados} completados`,
    programadosNuevos ? `${programadosNuevos} agregados al programa de gastos` : "",
    sinDias.length ? `${sinDias.length} sin días de acceso quedaron de lunes a sábado, 7:00 a 19:00` : "",
  ].filter(Boolean);
  const omitidas = [problemas, fallidos.length ? `no se pudieron guardar las filas ${[...new Set(fallidos)].join(", ")}` : ""].filter(Boolean).join("; ");
  if (omitidas) aviso("error", `Importación parcial: ${partes.join(", ")}. Revisa: ${omitidas}${notas ? `. Avisos: ${notas}` : ""}.`);
  aviso("ok", `Importación lista: ${partes.join(", ")}.${notas ? ` Avisos: ${notas}.` : ""} Los documentos (constancia, opinión del SAT, carátula) se suben en cada proveedor.`);
}
