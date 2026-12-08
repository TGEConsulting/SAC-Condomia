"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { esFondo } from "@/lib/fondos";

const RUTA = "/admin/finanzas/fondos";
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const numero = (f: FormData, k: string) => Number(String(f.get(k) ?? "").replace(/[$,\s]/g, ""));
const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const refrescar = () => {
  for (const r of [RUTA, "/admin/finanzas", "/contador/finanzas", "/residente/comite", "/admin/gastos", "/admin/cobranza", "/admin/finanzas/ingresos"]) revalidatePath(r);
};

/** Saldo inicial de cada fondo, su fecha y a qué fondo se suman los recargos. */
export async function guardarFondos(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const recargos = texto(formData, "fondo_recargos");
  const fecha = texto(formData, "fecha_saldo");
  const inicio = texto(formData, "inicio_separacion");
  if (!fechaOk(inicio)) aviso("error", "Indica desde qué fecha se separan los tres fondos.");
  const saldos = ["saldo_ordinario", "saldo_reserva", "saldo_extraordinario"].map((k) => (texto(formData, k) === "" ? 0 : numero(formData, k)));
  if (!esFondo(recargos) || saldos.some((s) => !Number.isFinite(s)) || (fecha && (!fechaOk(fecha) || fecha > hoyISO()))) aviso("error", "Revisa los saldos, la fecha y el fondo de los recargos.");
  if (saldos.some((s) => s !== 0) && !fecha) aviso("error", "Indica la fecha de los saldos iniciales: los movimientos anteriores a esa fecha no se cuentan.");
  const { error } = await supabase.from("fondos_config").upsert({
    condominio_id: condominioId,
    fondo_recargos: recargos,
    saldo_ordinario: saldos[0],
    saldo_reserva: saldos[1],
    saldo_extraordinario: saldos[2],
    fecha_saldo: fecha || null,
    inicio_separacion: inicio,
    actualizado_en: new Date().toISOString(),
  });
  refrescar();
  if (error) aviso("error", "No se pudo guardar la configuración de los fondos.");
  aviso("ok", "Configuración de fondos guardada.");
}

export async function crearProyecto(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const nombre = texto(formData, "nombre").replace(/\s+/g, " ");
  const presupuesto = texto(formData, "presupuesto") === "" ? null : numero(formData, "presupuesto");
  if (nombre.length < 2 || nombre.length > 80 || (presupuesto !== null && !(presupuesto >= 0))) aviso("error", "Revisa el nombre (2 a 80 letras) y el presupuesto.");
  const { error } = await supabase.from("proyectos").insert({ condominio_id: condominioId, nombre, presupuesto, creado_por: user.id });
  refrescar();
  if (error) aviso("error", error.code === "23505" ? "Ya hay un proyecto con ese nombre." : "No se pudo crear el proyecto.");
  aviso("ok", `Proyecto «${nombre}» creado. Asígnale sus cuotas extraordinarias y elige el proyecto al registrar sus gastos.`);
}

/** Cierra o reabre un proyecto. Cerrado ya no aparece al registrar gastos o cuotas; su historial se conserva. */
export async function cerrarProyecto(id: string, cerrado: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("proyectos").update({ cerrado }).eq("id", id).eq("condominio_id", condominioId);
  refrescar();
  if (error) aviso("error", "No se pudo actualizar el proyecto.");
  aviso("ok", cerrado ? "Proyecto cerrado." : "Proyecto reabierto.");
}

/** Liga a un proyecto todas las cuotas extraordinarias que comparten un concepto (o las suelta si no se elige proyecto). */
export async function asignarCuotasProyecto(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const concepto = texto(formData, "concepto");
  const proyecto = texto(formData, "proyecto");
  if (!concepto) aviso("error", "Falta el concepto de las cuotas.");
  if (proyecto) {
    const { data: p } = await supabase.from("proyectos").select("id").eq("id", proyecto).eq("condominio_id", condominioId).maybeSingle();
    if (!p) aviso("error", "El proyecto no es de este condominio.");
  }
  const { data, error } = await supabase
    .from("cuotas")
    .update({ proyecto_id: proyecto || null })
    .eq("condominio_id", condominioId)
    .eq("tipo", "extraordinaria")
    .eq("concepto", concepto)
    .is("fondo", null)
    .select("id");
  refrescar();
  if (error) aviso("error", "No se pudieron asignar las cuotas.");
  aviso("ok", proyecto ? `${data?.length ?? 0} cuotas de «${concepto}» asignadas al proyecto.` : `${data?.length ?? 0} cuotas de «${concepto}» quedaron sin proyecto.`);
}

/** Un fondo le pasa dinero a otro (préstamo o devolución). No mueve dinero entre cuentas de banco. */
export async function crearTraspasoFondo(formData: FormData) {
  const { supabase, user, condominioId } = await contextoAdmin();
  const origen = texto(formData, "origen");
  const destino = texto(formData, "destino");
  const monto = numero(formData, "monto");
  const fecha = texto(formData, "fecha");
  if (!esFondo(origen) || !esFondo(destino) || origen === destino || !(monto > 0) || !fechaOk(fecha) || fecha > hoyISO()) aviso("error", "Elige dos fondos distintos, un monto y una fecha válidos.");
  const { error } = await supabase.from("fondos_traspasos").insert({
    condominio_id: condominioId, origen, destino, monto, fecha, concepto: texto(formData, "concepto").slice(0, 200) || null, registrado_por: user.id,
  });
  refrescar();
  if (error) aviso("error", "No se pudo registrar el traspaso.");
  aviso("ok", "Traspaso entre fondos registrado.");
}

export async function quitarTraspasoFondo(id: string) {
  const { supabase, condominioId } = await contextoAdmin();
  const { error } = await supabase.from("fondos_traspasos").delete().eq("id", id).eq("condominio_id", condominioId);
  refrescar();
  if (error) aviso("error", "No se pudo quitar el traspaso.");
  aviso("ok", "Traspaso quitado.");
}
