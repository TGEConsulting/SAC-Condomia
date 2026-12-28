"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado } from "@/lib/envio";
import { CLAVE, enviarRecordatorios, limiteAntesDe, type Concepto, type Objetivo } from "@/lib/recordatorio-pago";
import { hoyISO } from "@/lib/fechas";
import { despacharPush } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

const RUTA = "/admin/cobranza/bloqueadas";
const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);

/** Una fecha AAAA-MM-DD válida, o null cuando el campo se deja vacío (sin bloqueo). */
function fecha(f: FormData, k: string): string | null | undefined {
  const v = String(f.get(k) ?? "").trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || v < "2020-01-01" || v > "2100-12-31") return undefined;
  return v;
}

/** Guarda desde cuándo se bloquean reservaciones y pases por cada tipo de cuota. Campo vacío = no se bloquea por ese concepto. */
export async function guardarFechasBloqueo(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const ord = fecha(formData, "ordinarias");
  const ext = fecha(formData, "extraordinarias");
  const f1 = fecha(formData, "fondo");
  const f2 = fecha(formData, "fondo_segunda");
  if (ord === undefined || ext === undefined || f1 === undefined || f2 === undefined) volver("error", "Revisa las fechas: usa el selector de fecha o deja el campo vacío.");
  const meses = Math.trunc(Number(String(formData.get("meses") ?? "")));
  if (!(meses >= 1 && meses <= 36)) volver("error", "Indica cuántos meses vencidos bloquean (de 1 a 36).");
  const umbral = Math.round(Number(String(formData.get("umbral") ?? "").replace(/[$,\s]/g, "")) * 100) / 100;
  if (!(umbral >= 0) || umbral > 1000000) volver("error", "Escribe el monto de la segunda mitad del fondo de reserva.");
  if (f1 && f2 && f2 < f1) volver("error", "El bloqueo de quien solo debe la segunda mitad no puede empezar antes que el de quien debe más.");
  const { error } = await supabase
    .from("cobranza_reglas")
    .update({ bloqueo_ordinarias_desde: ord, bloqueo_extraordinarias_desde: ext, bloqueo_fondo_desde: f1, bloqueo_fondo_segunda_desde: f2, bloqueo_fondo_umbral: umbral, bloqueo_ordinarias_meses: meses })
    .eq("condominio_id", condominioId);
  if (error) volver("error", "No se pudieron guardar las fechas.");
  revalidatePath(RUTA);
  revalidatePath("/residente", "layout");
  volver("ok", "Fechas de bloqueo guardadas. Ya aplican a reservaciones y pases.");
}

const LOTE = 25;
type FilaRpc = { unidad: string; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null; convenio: boolean; convenio_fondo: boolean };

/** Unidades con saldo por concepto (ordinaria y extraordinaria vencidas; fondo de reserva), sin convenio y no avisadas en 7 días por esos conceptos. */
async function objetivos(supabase: Awaited<ReturnType<typeof contextoAdmin>>["supabase"], condominioId: string, conceptos: Concepto[]) {
  const { data } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const rpc = new Map(((data ?? []) as FilaRpc[]).map((f) => [f.unidad, { ...f, saldo_fondo: Number(f.saldo_fondo) }]));
  const hoy = new Date().toISOString().slice(0, 10);
  const { data: cuotas } = await supabase
    .from("cuotas")
    .select("unidad, tipo, monto, recargo, monto_pagado")
    .eq("condominio_id", condominioId)
    .neq("estado", "cancelada")
    .in("tipo", ["ordinaria", "extraordinaria"])
    .lt("vence", hoy);
  const porUnidad = new Map<string, Objetivo>();
  const obj = (u: string) => {
    if (!porUnidad.has(u)) porUnidad.set(u, { unidad: u, saldos: {}, suspendida: false, limite: null });
    return porUnidad.get(u)!;
  };
  for (const c of cuotas ?? []) {
    const k: Concepto = c.tipo === "ordinaria" ? "ord" : "ext";
    const saldo = Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado);
    const f = rpc.get(c.unidad as string);
    if (!conceptos.includes(k) || saldo <= 0.009 || f?.convenio) continue;
    const o = obj(c.unidad as string);
    o.saldos[k] = (o.saldos[k] ?? 0) + saldo;
    if (f?.por_morosidad) o.suspendida = true;
  }
  if (conceptos.includes("fondo")) {
    for (const f of rpc.values()) {
      if (f.saldo_fondo <= 0.009 || f.convenio_fondo) continue;
      const o = obj(f.unidad);
      o.saldos.fondo = f.saldo_fondo;
      if (f.por_fondo) o.suspendida = true;
      else if (f.fondo_desde) o.limite = limiteAntesDe(f.fondo_desde);
    }
  }
  const todas = [...porUnidad.values()].sort((a, b) => a.unidad.localeCompare(b.unidad, "es", { numeric: true }));
  const corte = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: recientes } = await adminClient().from("envios_recordatorio_fondo").select("unidad, conceptos").eq("condominio_id", condominioId).gte("creado_en", corte);
  const claves = conceptos.map((c) => CLAVE[c]);
  const ya = new Set((recientes ?? []).filter((r) => ((r.conceptos as string[] | null) ?? ["fondo"]).some((x) => claves.includes(x))).map((r) => r.unidad as string));
  return { todas, pendientes: todas.filter((o) => !ya.has(o.unidad)) };
}

/** Cuántas unidades tienen saldo en cada concepto y cuántas faltan por avisar. */
export async function contarRecordatorios() {
  const { supabase, condominioId } = await contextoAdmin();
  const cuenta = async (c: Concepto) => {
    const { todas, pendientes } = await objetivos(supabase, condominioId, [c]);
    return { total: todas.length, pendientes: pendientes.length };
  };
  const [ord, ext, fondo] = await Promise.all([cuenta("ord"), cuenta("ext"), cuenta("fondo")]);
  return { ord, ext, fondo };
}

/** Recordatorio de pago por correo y en la aplicación (con push si está activo) para los conceptos marcados, en lotes de 25 unidades. */
export async function enviarRecordatorioPago(formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  if (formData.get("confirmo") !== "on") volver("error", "Marca la casilla para confirmar el envío.");
  if (!correoConfigurado()) volver("error", "El envío de correo no está configurado en el servidor.");
  const conceptos = (["ord", "ext", "fondo"] as Concepto[]).filter((c) => formData.get(c) === "on");
  if (!conceptos.length) volver("error", "Marca al menos un tipo de cuota para recordar.");
  const { pendientes } = await objetivos(supabase, condominioId, conceptos);
  const { unidades, correos, notificados, fallidos } = await enviarRecordatorios(adminClient(), { id: condominioId, nombre: condominio.nombre }, pendientes.slice(0, LOTE), conceptos);
  await despacharPush().catch(() => 0);
  revalidatePath(RUTA);
  const quedan = Math.max(0, pendientes.length - unidades);
  volver(fallidos ? "error" : "ok", `Recordatorio enviado a ${unidades} unidades: ${correos} correos y ${notificados} avisos en la app${fallidos ? `; ${fallidos} correos fallaron` : ""}. Quedan ${quedan} unidades por avisar.`);
}

/** Programa (o cancela, con la fecha vacía) el envío automático del recordatorio del fondo de reserva a las casas que lo deban ese día. */
export async function programarRecordatorioFondo(formData: FormData) {
  const { supabase, condominioId } = await contextoAdmin();
  const dia = formData.get("cancelar") ? null : fecha(formData, "dia");
  if (dia === undefined || (dia !== null && dia <= hoyISO())) volver("error", "Elige una fecha a partir de mañana.");
  if (dia === null && !formData.get("cancelar")) volver("error", "Elige la fecha del envío.");
  const { data, error } = await supabase.from("cobranza_reglas").update({ recordatorio_fondo_el: dia }).eq("condominio_id", condominioId).select("condominio_id");
  if (error || !data?.length) volver("error", "No se pudo guardar el envío programado.");
  revalidatePath(RUTA);
  volver("ok", dia ? "Recordatorio del fondo programado: sale ese día entre 9 y 10 de la mañana." : "Envío programado cancelado.");
}

/** Marca o quita el convenio de pago a plazos de una unidad: uno para el saldo de morosidad y otro para el fondo de reserva. */
export async function alternarConvenio(unidad: string, tipo: "morosidad" | "fondo", valor: boolean) {
  const { supabase, condominioId } = await contextoAdmin();
  const columna = tipo === "fondo" ? "convenio_fondo" : "convenio_pago";
  const { error } = await supabase.from("unidades").update({ [columna]: valor }).eq("condominio_id", condominioId).eq("numero", unidad);
  if (error) volver("error", "No se pudo guardar el convenio.");
  revalidatePath(RUTA);
  revalidatePath("/residente", "layout");
  const concepto = tipo === "fondo" ? "fondo de reserva" : "morosidad";
  volver("ok", valor ? `Unidad ${unidad}: convenio de ${concepto} activado, ya no se bloquea por ese concepto.` : `Unidad ${unidad}: convenio de ${concepto} quitado, vuelve a aplicar el bloqueo.`);
}
