"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cancelarAlFinal, iniciarSuscripcion, portalDePago, type Periodicidad } from "@/lib/suscripciones";
import { contextoSuscripcion } from "./contexto";

const RUTA = "/suscripcion";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const origen = async () => {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
};

/** Abre Stripe Checkout para pagar el plan del condominio, por mes o por año. */
export async function suscribirse(periodicidad: Periodicidad) {
  const { user, condominioId } = await contextoSuscripcion();
  const r = await iniciarSuscripcion(condominioId, user.email ?? null, await origen(), periodicidad === "anual" ? "anual" : "mensual");
  if (!r.ok) return aviso("error", r.error);
  redirect(r.url!);
}

/** Portal de Stripe: cambiar tarjeta y ver recibos. */
export async function abrirPortal() {
  const { condominioId } = await contextoSuscripcion();
  const r = await portalDePago(condominioId, await origen());
  if (!r.ok) return aviso("error", r.error);
  redirect(r.url!);
}

/** Cancela al final del periodo pagado; el condominio sigue con acceso hasta esa fecha. */
export async function cancelar() {
  const { condominioId } = await contextoSuscripcion();
  const r = await cancelarAlFinal(condominioId, true);
  revalidatePath(RUTA);
  if (!r.ok) aviso("error", r.error);
  aviso("ok", "Listo: la suscripción termina al final del periodo pagado. Hasta entonces todo sigue funcionando.");
}

export async function reanudar() {
  const { condominioId } = await contextoSuscripcion();
  const r = await cancelarAlFinal(condominioId, false);
  revalidatePath(RUTA);
  if (!r.ok) aviso("error", r.error);
  aviso("ok", "Listo: la suscripción sigue y se renovará cada mes.");
}
