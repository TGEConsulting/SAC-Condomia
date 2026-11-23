"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado, enviarCorreo, plantillaRecordatorioFondo } from "@/lib/envio";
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

const LOTE_FONDO = 25;
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

type FilaFondo = { unidad: string; saldo_fondo: number; por_fondo: boolean; fondo_desde: string | null; convenio_fondo: boolean };

/** Unidades con saldo de fondo de reserva por pagar y sin convenio, que no recibieron recordatorio en los últimos 7 días. */
async function unidadesParaRecordatorioFondo(supabase: Awaited<ReturnType<typeof contextoAdmin>>["supabase"], condominioId: string) {
  const { data } = await supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId });
  const filas = ((data ?? []) as FilaFondo[]).map((f) => ({ ...f, saldo_fondo: Number(f.saldo_fondo) })).filter((f) => f.saldo_fondo > 0.009 && !f.convenio_fondo);
  const corte = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: recientes } = await adminClient().from("envios_recordatorio_fondo").select("unidad").eq("condominio_id", condominioId).gte("creado_en", corte);
  const ya = new Set((recientes ?? []).map((r) => r.unidad as string));
  return { todas: filas, pendientes: filas.filter((f) => !ya.has(f.unidad)) };
}

/** Cuántas unidades tienen saldo de fondo de reserva y cuántas faltan por avisar. */
export async function contarRecordatorioFondo() {
  const { supabase, condominioId } = await contextoAdmin();
  const { todas, pendientes } = await unidadesParaRecordatorioFondo(supabase, condominioId);
  return { total: todas.length, pendientes: pendientes.length };
}

/** Recordatorio del fondo de reserva por correo y en la aplicación (con aviso push si está activo), en lotes de 25 unidades. */
export async function enviarRecordatorioFondo(formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  if (formData.get("confirmo") !== "on") volver("error", "Marca la casilla para confirmar el envío.");
  if (!correoConfigurado()) volver("error", "El envío de correo no está configurado en el servidor.");
  const { pendientes } = await unidadesParaRecordatorioFondo(supabase, condominioId);
  const db = adminClient();
  let unidades = 0;
  let correos = 0;
  let notificados = 0;
  let fallidos = 0;
  for (const f of pendientes.slice(0, LOTE_FONDO)) {
    const limite = f.fondo_desde && !f.por_fondo ? fechaLarga(new Date(Date.parse(`${f.fondo_desde}T12:00:00Z`) - 86400000).toISOString().slice(0, 10)) : null;
    const titulo = f.por_fondo ? "Fondo de reserva: servicios suspendidos" : "Evita que tus servicios sean suspendidos";
    const monto = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(f.saldo_fondo);
    const cuerpo = f.por_fondo
      ? `Tu unidad ${f.unidad} debe ${monto} del fondo de reserva y sus reservaciones, pases y paquetería están suspendidos. Regulariza tu pago para reactivarlos.`
      : `Tu unidad ${f.unidad} debe ${monto} del fondo de reserva. Págalo${limite ? ` antes del ${limite}` : ""} para evitar que se suspendan tus reservaciones, pases y paquetería.`;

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
      const { asunto, html } = plantillaRecordatorioFondo({ condominio: condominio.nombre, nombre: c.nombre ?? "vecino", unidad: f.unidad, saldo: f.saldo_fondo, suspendida: f.por_fondo, limite });
      const r = await enviarCorreo([correo], asunto, html);
      if (r.ok) enviadosUnidad++;
      else fallidos++;
      await new Promise((ok) => setTimeout(ok, 600));
    }
    correos += enviadosUnidad;
    await db.from("envios_recordatorio_fondo").insert({ condominio_id: condominioId, unidad: f.unidad, correos: enviadosUnidad, notificados: usuarios.length });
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
