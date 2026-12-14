"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo, plantillaRecordatorioPago } from "@/lib/envio";
import { responderA } from "@/lib/responder-a";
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
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
const NOMBRE = { ord: "Cuota ordinaria", ext: "Cuota extraordinaria", fondo: "Fondo de reserva" } as const;
type Concepto = keyof typeof NOMBRE;
const CLAVE: Record<Concepto, string> = { ord: "ordinaria", ext: "extraordinaria", fondo: "fondo" };

type FilaRpc = { unidad: string; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null; convenio: boolean; convenio_fondo: boolean };
type Objetivo = { unidad: string; saldos: Partial<Record<Concepto, number>>; suspendida: boolean; limite: string | null };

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
      else if (f.fondo_desde) o.limite = fechaLarga(new Date(Date.parse(`${f.fondo_desde}T12:00:00Z`) - 86400000).toISOString().slice(0, 10));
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
  const db = adminClient();
  const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  let unidades = 0;
  let correos = 0;
  let notificados = 0;
  let fallidos = 0;
  const responder = await responderA(condominioId);
  for (const f of pendientes.slice(0, LOTE)) {
    const detalle = (Object.keys(f.saldos) as Concepto[]).map((k) => ({ nombre: NOMBRE[k], saldo: f.saldos[k]! }));
    const titulo = f.suspendida ? "Servicios suspendidos por adeudo" : "Recordatorio de pago";
    const cuerpo = `Tu unidad ${f.unidad} tiene saldo pendiente: ${detalle.map((d) => `${d.nombre} ${mxn.format(d.saldo)}`).join("; ")}. ${
      f.suspendida ? "Tus reservaciones, pases y paquetería están suspendidos; regulariza tu pago para reactivarlos." : `Págalo${f.limite ? ` antes del ${f.limite}` : " a la brevedad"} para evitar que se suspendan tus reservaciones, pases y paquetería.`
    }`;

    // En la aplicación: a quienes tienen cuenta en la unidad
    const { data: insc } = await db.from("inscripciones").select("user_id").eq("condominio_id", condominioId).eq("unidad", f.unidad).eq("rol", "residente").eq("estado", "activo");
    const usuarios = [...new Set((insc ?? []).map((i) => i.user_id as string))];
    if (usuarios.length) {
      await db.from("notificaciones").insert(usuarios.map((u) => ({ user_id: u, condominio_id: condominioId, titulo, cuerpo, url: "/residente/perfil" })));
      notificados += usuarios.length;
    }

    // Por correo: a los contactos de la unidad con correo registrado
    const { data: contactos } = await db.from("contactos_unidad").select("nombre, correo").eq("condominio_id", condominioId).eq("unidad", f.unidad).not("correo", "is", null);
    const vistos = new Set<string>();
    let enviadosUnidad = 0;
    for (const c of contactos ?? []) {
      const correo = String(c.correo ?? "").trim().toLowerCase();
      if (!correo || vistos.has(correo)) continue;
      vistos.add(correo);
      const { asunto, html } = plantillaRecordatorioPago({ condominio: condominio.nombre, nombre: c.nombre ?? "vecino", unidad: f.unidad, conceptos: detalle, suspendida: f.suspendida, limite: f.limite });
      const r = await enviarCorreo([correo], asunto, html, undefined, responder);
      if (r.ok) enviadosUnidad++;
      else fallidos++;
      await new Promise((ok) => setTimeout(ok, 600));
    }
    correos += enviadosUnidad;
    await db.from("envios_recordatorio_fondo").insert({ condominio_id: condominioId, unidad: f.unidad, correos: enviadosUnidad, notificados: usuarios.length, conceptos: conceptos.map((c) => CLAVE[c]) });
    unidades++;
  }
  await despacharPush().catch(() => 0);
  revalidatePath(RUTA);
  const quedan = Math.max(0, pendientes.length - unidades);
  volver(fallidos ? "error" : "ok", `Recordatorio enviado a ${unidades} unidades: ${correos} correos y ${notificados} avisos en la app${fallidos ? `; ${fallidos} correos fallaron` : ""}. Quedan ${quedan} unidades por avisar.`);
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
