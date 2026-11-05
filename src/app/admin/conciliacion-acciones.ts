"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { leerEstadoBancario } from "@/lib/conciliacion";

const RUTA = "/admin/finanzas/conciliacion";
const aviso = (tipo: "ok" | "error", mensaje: string, extra = ""): never => redirect(`${RUTA}?${extra ? `${extra}&` : ""}${tipo}=${encodeURIComponent(mensaje)}`);
const MAX = 5 * 1024 * 1024;

/** Carga el estado de cuenta del banco (CSV o Excel). Los movimientos que ya estaban cargados no se duplican. */
export async function importarEstadoBancario(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const cuentaId = String(formData.get("cuenta") ?? "");
  const archivo = formData.get("archivo");
  if (!cuentaId) aviso("error", "Elige la cuenta del estado de cuenta.");
  if (!(archivo instanceof File) || archivo.size === 0) aviso("error", "Elige el archivo del banco (CSV o Excel).");
  const f = archivo as File;
  if (f.size > MAX) aviso("error", "El archivo pesa más de 5 MB.");
  if (!/\.(csv|txt|xlsx|pdf)$/i.test(f.name)) aviso("error", "Usa el PDF del estado de cuenta (BBVA), un CSV o un Excel (.xlsx). Si tu banco da .xls, ábrelo y guárdalo como .xlsx.", `cuenta=${cuentaId}`);
  const { data: cuenta } = await supabase.from("cuentas").select("id").eq("id", cuentaId).eq("condominio_id", condominioId).maybeSingle();
  if (!cuenta) aviso("error", "Cuenta inválida.");

  let leido;
  try {
    leido = await leerEstadoBancario(f.name, new Uint8Array(await f.arrayBuffer()));
  } catch (e) {
    console.error("conciliación: lectura del estado de cuenta", e);
    const detalle = e instanceof Error ? e.message.slice(0, 160) : "";
    aviso("error", `No se pudo leer el archivo. Verifica que no esté protegido ni dañado.${detalle ? ` (${detalle})` : ""}`, `cuenta=${cuentaId}`);
  }
  if (!leido || leido.error) aviso("error", leido?.error ?? "No se pudo leer el archivo.", `cuenta=${cuentaId}`);

  const filas = leido!.movimientos.map((m) => ({ condominio_id: condominioId, cuenta_id: cuentaId, fecha: m.fecha, descripcion: m.descripcion || null, referencia: m.referencia || null, monto: m.monto, saldo: m.saldo, huella: m.huella }));
  const { data: nuevos, error } = await supabase.from("movimientos_banco").upsert(filas, { onConflict: "cuenta_id,huella", ignoreDuplicates: true }).select("id");
  revalidatePath(RUTA);
  if (error) aviso("error", "No se pudieron guardar los movimientos.", `cuenta=${cuentaId}`);
  aviso("ok", `Se leyeron ${filas.length} movimientos: ${nuevos?.length ?? 0} nuevos y ${filas.length - (nuevos?.length ?? 0)} que ya estaban.${leido!.aviso ? ` ${leido!.aviso}` : ""}`, `cuenta=${cuentaId}`);
}

export async function conciliarMovimiento(id: string, tipo: "abono" | "gasto" | "ingreso", destino: string, cuentaId: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const campo = tipo === "abono" ? "abono_id" : tipo === "gasto" ? "gasto_id" : "ingreso_id";
  if (!destino) aviso("error", "Elige con qué movimiento registrado se concilia.", `cuenta=${cuentaId}`);
  await supabase.from("movimientos_banco").update({ estado: "conciliado", [campo]: destino }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Movimiento conciliado.", `cuenta=${cuentaId}`);
}

export async function conciliarSeleccion(id: string, cuentaId: string, formData: FormData) {
  const valor = String(formData.get("destino") ?? "");
  const [tipo, destino] = valor.split(":");
  if (!["abono", "gasto", "ingreso"].includes(tipo)) aviso("error", "Elige con qué movimiento registrado se concilia.", `cuenta=${cuentaId}`);
  await conciliarMovimiento(id, tipo as "abono" | "gasto" | "ingreso", destino ?? "", cuentaId);
}

export async function ignorarMovimiento(id: string, cuentaId: string, formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 200) || null;
  await supabase.from("movimientos_banco").update({ estado: "ignorado", nota }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Movimiento marcado como no aplicable.", `cuenta=${cuentaId}`);
}

export async function deshacerMovimiento(id: string, cuentaId: string) {
  const { supabase, condominioId } = await contextoAdmin();
  await supabase.from("movimientos_banco").update({ estado: "pendiente", abono_id: null, gasto_id: null, ingreso_id: null, nota: null }).eq("id", id).eq("condominio_id", condominioId);
  revalidatePath(RUTA);
  aviso("ok", "Movimiento regresado a pendientes.", `cuenta=${cuentaId}`);
}
