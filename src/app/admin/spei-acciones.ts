"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { adminClient } from "@/lib/supabase/admin";
import { asegurarClabe, configSpei, reprocesarTransferencia, simularTransferencia } from "@/lib/spei";

const RUTA = "/admin/cobranza/spei";
const volver = (tipo: "ok" | "error", m: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(m)}`);

/** La administración genera la CLABE de una unidad (por ejemplo, para dársela a un propietario sin cuenta en la app). */
export async function generarClabeUnidad(formData: FormData) {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const unidad = String(formData.get("unidad") ?? "").trim();
  if (!unidad) volver("error", "Elige la unidad.");
  const { data: u } = await supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("numero", unidad).maybeSingle();
  if (!u) volver("error", "La unidad no existe.");
  if (!(await configSpei(condominioId))) volver("error", "El SPEI por unidad no está disponible: revisa Stripe en Configuración.");
  const r = await asegurarClabe(condominioId, unidad, condominio.nombre);
  revalidatePath(RUTA);
  if (!r?.clabe) volver("error", "Stripe no devolvió la CLABE. Revisa que las transferencias bancarias estén activas en la cuenta de Stripe del condominio.");
  volver("ok", `CLABE de la unidad ${unidad}: ${r!.clabe}.`);
}

/** Solo en modo de prueba: simula una transferencia a la CLABE de una unidad para probar que el pago se aplica solo. */
export async function simularSpei(formData: FormData) {
  const { condominioId } = await contextoAdmin();
  const unidad = String(formData.get("unidad") ?? "").trim();
  const monto = Number(String(formData.get("monto") ?? "").replace(/[$,\s]/g, ""));
  if (!unidad || !(monto >= 10) || monto > 1_000_000) volver("error", "Elige la unidad y un monto de al menos $10.");
  const acceso = await configSpei(condominioId);
  if (acceso?.modo !== "prueba") volver("error", "La simulación solo funciona con llaves de prueba de Stripe.");
  const ok = await simularTransferencia(condominioId, unidad, monto);
  revalidatePath(RUTA);
  if (!ok) volver("error", "No se pudo simular. ¿La unidad ya tiene CLABE?");
  volver("ok", "Transferencia de prueba enviada. En unos segundos Stripe avisa y el pago se aplica; recarga la página para verlo.");
}

/** Vuelve a intentar cobrar y aplicar una transferencia que quedó «por revisar» (por ejemplo, tras una falla momentánea). */
export async function reintentarSpei(id: string) {
  const { condominioId } = await contextoAdmin();
  const { data: t } = await adminClient().from("spei_transferencias").select("stripe_txn_id, stripe_customer_id, estado").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!t || t.estado !== "revisar") volver("error", "Esa transferencia no está por revisar.");
  const r = await reprocesarTransferencia(condominioId, t!.stripe_customer_id, t!.stripe_txn_id);
  revalidatePath(RUTA);
  if (r.estado === "aplicada") volver("ok", "Listo: la transferencia se aplicó a las cuotas.");
  volver("error", "Sigue sin poder aplicarse. Revisa el detalle o regístrala a mano en Cobranza.");
}
