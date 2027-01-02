"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { tagsDeFormulario, type TagsPedidos } from "@/lib/tags-aviso";

const RUTA = "/admin/cobranza/avisos";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const mensajeDe = (e: { code?: string; message: string } | null) => (e && e.code === "P0001" ? e.message : "No se pudo completar la operación.");
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const cuotasDe = (f: FormData) => [...new Set(f.getAll("cuota").map(String).filter(Boolean))];
const fechaPago = (f: FormData) => {
  const v = texto(f, "fecha");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
};

type Cliente = Awaited<ReturnType<typeof contextoAdmin>>["supabase"];
/** Aviso con tags: cada tipo de tag queda como cargo pagado, con su recibo, y lo demás se aplica a las cuotas marcadas. */
const resolverConTags = (supabase: Cliente, id: string, tags: TagsPedidos, cuotas: string[], monto: number, cuenta: string | null, sinAbono: boolean, fecha: string | null) =>
  supabase.rpc("resolver_aviso_pago_tags", { p_aviso: id, p_cuotas: cuotas, p_peatonales: tags.peatonal, p_vehiculares: tags.vehicular, p_monto: monto > 0 ? monto : null, p_cuenta: cuenta, p_sin_abono: sinAbono, p_fecha: fecha });

/** Confirma el aviso del residente y registra el pago con folio. */
export async function aprobarAviso(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const monto = Number(texto(formData, "monto"));
  const { data: avisado } = await supabase.from("avisos_pago").select("monto").eq("id", id).maybeSingle();
  if (avisado && monto > Number(avisado.monto) + 0.009 && formData.get("acepto_exceso") !== "on") {
    aviso("error", "El monto a registrar es mayor al que avisó el residente: confirma y acepta la casilla antes de registrar.");
  }
  const cuotas = cuotasDe(formData);
  const tags = tagsDeFormulario(formData);
  const conTags = tags.peatonal + tags.vehicular > 0;
  // Una cuota: el flujo de siempre. Varias: el pago se reparte entre ellas, de la que vence primero a la última. Con tags: primero los tags.
  const { data, error } = conTags
    ? await resolverConTags(supabase, id, tags, cuotas, monto, texto(formData, "cuenta") || null, false, fechaPago(formData))
    : cuotas.length > 1
      ? await supabase.rpc("resolver_aviso_pago_varias", { p_aviso: id, p_cuotas: cuotas, p_monto: monto > 0 ? monto : null, p_cuenta: texto(formData, "cuenta") || null, p_sin_abono: false, p_fecha: fechaPago(formData) })
      : await supabase.rpc("resolver_aviso_pago", {
          p_aviso: id,
          p_aprobar: true,
          p_motivo: null,
          p_cuota: cuotas[0] ?? null,
          p_monto: monto > 0 ? monto : null,
          p_cuenta: texto(formData, "cuenta") || null,
          p_fecha: fechaPago(formData),
        });
  revalidatePath(RUTA);
  revalidatePath("/admin/cobranza");
  if (error) aviso("error", mensajeDe(error));
  const { data: favor } = await supabase.from("saldos_favor").select("monto").eq("aviso_id", id).maybeSingle();
  const resto = favor ? ` El excedente de ${Number(favor.monto).toLocaleString("es-MX", { style: "currency", currency: "MXN" })} quedó como saldo a favor de la unidad; aplícalo desde la cuota que quieras cubrir.` : "";
  const entrega = conTags ? " Falta entregar los tags y darlos de alta en Tags de acceso." : "";
  aviso("ok", `Pago registrado con ${String(data).includes(",") ? "folios" : "folio"} ${data}. Se avisó al residente.${resto}${entrega}`);
}

/** Confirma el aviso y genera el recibo con folio, pero SIN contarlo como ingreso (el dinero ya está registrado en otra parte). */
export async function confirmarAvisoSinAbonar(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const monto = Number(texto(formData, "monto"));
  const cuotas = cuotasDe(formData);
  const tags = tagsDeFormulario(formData);
  const { data, error } = tags.peatonal + tags.vehicular > 0
    ? await resolverConTags(supabase, id, tags, cuotas, monto, null, true, fechaPago(formData))
    : cuotas.length > 1
      ? await supabase.rpc("resolver_aviso_pago_varias", { p_aviso: id, p_cuotas: cuotas, p_monto: monto > 0 ? monto : null, p_cuenta: null, p_sin_abono: true, p_fecha: fechaPago(formData) })
      : await supabase.rpc("resolver_aviso_pago", {
          p_aviso: id,
          p_aprobar: true,
          p_motivo: null,
          p_cuota: cuotas[0] ?? null,
          p_monto: monto > 0 ? monto : null,
          p_sin_abono: true,
          p_fecha: fechaPago(formData),
        });
  revalidatePath(RUTA);
  revalidatePath("/admin/cobranza");
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", `Aviso confirmado con recibo ${data}, sin contarlo como ingreso. Se avisó al residente.`);
}

/** Cancela la resolución de un aviso: deshace el pago registrado (o el rechazo) y el aviso vuelve a pendientes. */
export async function cancelarResolucion(id: string) {
  const { supabase } = await contextoAdmin();
  const { data, error } = await supabase.rpc("cancelar_resolucion_aviso", { p_aviso: id });
  revalidatePath(RUTA);
  revalidatePath("/admin/cobranza");
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", `${data} El aviso volvió a pendientes y se avisó al residente.`);
}

export async function rechazarAviso(id: string, formData: FormData) {
  const { supabase } = await contextoAdmin();
  const { error } = await supabase.rpc("resolver_aviso_pago", { p_aviso: id, p_aprobar: false, p_motivo: texto(formData, "motivo") });
  revalidatePath(RUTA);
  if (error) aviso("error", mensajeDe(error));
  aviso("ok", "Aviso rechazado. Se avisó al residente.");
}
