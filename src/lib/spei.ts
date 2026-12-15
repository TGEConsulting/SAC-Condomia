import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { cargarConfig, pagosEnLineaHabilitados, type ConfigStripe } from "@/lib/pagos-config";

/**
 * Pago de cuotas por SPEI con una CLABE fija por unidad (transferencias bancarias de Stripe México).
 *
 * Cada unidad tiene un cliente en la cuenta de Stripe DEL CONDOMINIO (la que su administración configuró), con una CLABE
 * virtual propia. El vecino transfiere desde su banco cuando quiera y por el monto que quiera; Stripe avisa con
 * `customer_cash_balance_transaction.created`, la app cobra ese saldo con un PaymentIntent y lo aplica a las cuotas
 * pendientes de la unidad (función `aplicar_spei` en la base). Lo que sobra queda como saldo a favor.
 *
 * Interruptores (Vercel):
 * - `SPEI_POR_UNIDAD=si` muestra la función. Sin ella no aparece nada.
 * - Con llaves reales (`sk_live_…`) no hace nada salvo que exista `SPEI_PERMITIR_PRODUCCION=si`. Mientras tanto solo modo de prueba.
 */

const API = "https://api.stripe.com/v1";

export const speiHabilitado = () => pagosEnLineaHabilitados() && process.env.SPEI_POR_UNIDAD === "si";

type Modo = "prueba" | "produccion";
const modoDeLlave = (cfg: ConfigStripe): Modo | null => (cfg.secret_key.startsWith("sk_test_") ? "prueba" : cfg.secret_key.startsWith("sk_live_") ? "produccion" : null);

/** Llaves de Stripe del condominio, solo si el SPEI por unidad está encendido y el modo está permitido. */
export async function configSpei(condominioId: string): Promise<{ cfg: ConfigStripe; modo: Modo } | null> {
  if (!speiHabilitado()) return null;
  const acceso = await cargarConfig(condominioId, "stripe");
  if (!acceso) return null;
  const modo = modoDeLlave(acceso.cfg);
  if (!modo) return null;
  if (modo === "produccion" && process.env.SPEI_PERMITIR_PRODUCCION !== "si") return null;
  return { cfg: acceso.cfg, modo };
}

async function stripe<T>(cfg: ConfigStripe, ruta: string, cuerpo?: URLSearchParams, idempotencia?: string, metodo?: "GET" | "POST"): Promise<T | null> {
  const headers: Record<string, string> = { Authorization: `Bearer ${cfg.secret_key}` };
  if (cuerpo) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencia) headers["Idempotency-Key"] = idempotencia;
  const r = await fetch(`${API}${ruta}`, { method: metodo ?? (cuerpo ? "POST" : "GET"), headers, body: cuerpo, cache: "no-store" });
  if (!r.ok) {
    console.error("Stripe SPEI", ruta, r.status, (await r.text()).slice(0, 300));
    return null;
  }
  return (await r.json()) as T;
}

export type ClabeUnidad = { stripe_customer_id: string; clabe: string | null; banco: string | null; titular: string | null; modo: Modo };

type Instrucciones = {
  bank_transfer?: { financial_addresses?: { type: string; spei?: { clabe?: string; bank_name?: string; account_holder_name?: string } }[] };
};

/** Devuelve la CLABE de la unidad; si aún no tiene, crea su cliente en Stripe (reconciliación manual) y pide sus datos SPEI. */
export async function asegurarClabe(condominioId: string, unidad: string, nombreCondominio: string): Promise<ClabeUnidad | null> {
  const acceso = await configSpei(condominioId);
  if (!acceso || !unidad) return null;
  const { cfg, modo } = acceso;
  const db = adminClient();
  const { data: existente } = await db.from("spei_clabes").select("stripe_customer_id, clabe, banco, titular, modo").eq("condominio_id", condominioId).eq("unidad", unidad).eq("modo", modo).maybeSingle();
  if (existente?.clabe) return existente as ClabeUnidad;

  let clienteId = existente?.stripe_customer_id as string | undefined;
  if (!clienteId) {
    const f = new URLSearchParams();
    f.set("name", `Unidad ${unidad} · ${nombreCondominio}`.slice(0, 250));
    f.set("description", "Cuotas de mantenimiento por SPEI (SAC Condomia)");
    f.set("metadata[condominio_id]", condominioId);
    f.set("metadata[unidad]", unidad);
    f.set("metadata[origen]", "sac-condomia-spei");
    // Manual: Stripe no aplica el saldo por su cuenta; lo cobra la app al recibir el aviso.
    f.set("cash_balance[settings][reconciliation_mode]", "manual");
    const c = await stripe<{ id: string }>(cfg, "/customers", f, `spei-cliente-${condominioId}-${unidad}-${modo}`);
    if (!c?.id) return null;
    clienteId = c.id;
    const { error } = await db.from("spei_clabes").insert({ condominio_id: condominioId, unidad, modo, stripe_customer_id: clienteId });
    if (error) {
      // Otro clic al mismo tiempo ya la creó: usamos la guardada.
      const { data: otra } = await db.from("spei_clabes").select("stripe_customer_id").eq("condominio_id", condominioId).eq("unidad", unidad).eq("modo", modo).maybeSingle();
      if (!otra) return null;
      clienteId = otra.stripe_customer_id as string;
    }
  }

  const f = new URLSearchParams();
  f.set("funding_type", "bank_transfer");
  f.set("bank_transfer[type]", "mx_bank_transfer");
  f.set("currency", "mxn");
  const ins = await stripe<Instrucciones>(cfg, `/customers/${clienteId}/funding_instructions`, f);
  const spei = ins?.bank_transfer?.financial_addresses?.find((a) => a.type === "spei")?.spei;
  if (!spei?.clabe) return { stripe_customer_id: clienteId!, clabe: null, banco: null, titular: null, modo };
  const datos = { clabe: spei.clabe, banco: spei.bank_name ?? null, titular: spei.account_holder_name ?? null };
  await db.from("spei_clabes").update(datos).eq("stripe_customer_id", clienteId!);
  return { stripe_customer_id: clienteId!, ...datos, modo };
}

/** Movimiento del saldo de un cliente, tal como lo manda Stripe en `customer_cash_balance_transaction.created`. */
export type MovimientoSaldo = {
  id: string;
  type: string;
  customer: string;
  currency: string;
  net_amount: number;
  created: number;
  livemode: boolean;
  funded?: { bank_transfer?: { reference?: string | null; mx_bank_transfer?: { sender_name?: string | null; sender_bank?: string | null } } };
};

type Intento = { id: string; status: string; amount: number; amount_received?: number; latest_charge?: { balance_transaction?: { fee?: number } | null } | string | null };

/**
 * Procesa una transferencia recibida: la registra, cobra ese monto del saldo del cliente con un PaymentIntent y la aplica
 * a las cuotas. Se puede llamar varias veces con el mismo movimiento (reintentos del aviso): no cobra ni aplica dos veces.
 */
export async function procesarTransferencia(m: MovimientoSaldo, condominioId: string): Promise<{ ok: boolean; estado?: string }> {
  if (m.type !== "funded" || m.currency !== "mxn" || !(m.net_amount > 0)) return { ok: true, estado: "ignorada" };
  const acceso = await configSpei(condominioId);
  if (!acceso) return { ok: false };
  const { cfg, modo } = acceso;
  if (m.livemode !== (modo === "produccion")) return { ok: false };
  const db = adminClient();
  // El cliente debe ser una CLABE de este condominio
  const { data: clabe } = await db.from("spei_clabes").select("unidad").eq("condominio_id", condominioId).eq("stripe_customer_id", m.customer).maybeSingle();
  if (!clabe) return { ok: true, estado: "ajena" };

  const monto = m.net_amount / 100;
  const ordenante = [m.funded?.bank_transfer?.mx_bank_transfer?.sender_name, m.funded?.bank_transfer?.mx_bank_transfer?.sender_bank].filter(Boolean).join(" · ") || null;
  await db.from("spei_transferencias").upsert(
    {
      condominio_id: condominioId,
      unidad: clabe.unidad,
      modo,
      stripe_txn_id: m.id,
      stripe_customer_id: m.customer,
      monto,
      ordenante,
      referencia: m.funded?.bank_transfer?.reference ?? null,
      recibida_en: new Date(m.created * 1000).toISOString(),
    },
    { onConflict: "stripe_txn_id", ignoreDuplicates: true },
  );
  const { data: fila } = await db.from("spei_transferencias").select("estado, payment_intent_id").eq("stripe_txn_id", m.id).maybeSingle();
  if (!fila) return { ok: false };
  if (fila.estado === "aplicada") return { ok: true, estado: "aplicada" };

  const revisar = async (detalle: string, pi?: string) => {
    await db.from("spei_transferencias").update({ estado: "revisar", detalle, payment_intent_id: pi ?? fila.payment_intent_id, actualizado_en: new Date().toISOString() }).eq("stripe_txn_id", m.id);
    return { ok: true, estado: "revisar" };
  };

  // Cobra del saldo del cliente exactamente lo que llegó en esta transferencia. La llave de idempotencia evita cobrar dos veces.
  const f = new URLSearchParams();
  f.set("amount", String(m.net_amount));
  f.set("currency", "mxn");
  f.set("customer", m.customer);
  f.set("payment_method_types[0]", "customer_balance");
  f.set("payment_method_data[type]", "customer_balance");
  f.set("payment_method_options[customer_balance][funding_type]", "bank_transfer");
  f.set("payment_method_options[customer_balance][bank_transfer][type]", "mx_bank_transfer");
  f.set("confirm", "true");
  f.set("description", `Cuotas unidad ${clabe.unidad} (SPEI)`);
  f.set("metadata[condominio_id]", condominioId);
  f.set("metadata[unidad]", clabe.unidad);
  f.set("metadata[spei_txn]", m.id);
  // Si un intento anterior ya creó el cobro, se reutiliza (la llave de idempotencia de Stripe dura 24 horas).
  let pi = fila.payment_intent_id
    ? await stripe<Intento>(cfg, `/payment_intents/${encodeURIComponent(fila.payment_intent_id)}`)
    : await stripe<Intento>(cfg, "/payment_intents", f, `spei-cobro-${m.id}`);
  if (!pi) return revisar("No se pudo cobrar el saldo en Stripe.");
  await db.from("spei_transferencias").update({ payment_intent_id: pi.id }).eq("stripe_txn_id", m.id);
  if (pi.status !== "succeeded") {
    // Con reconciliación manual el saldo se aplica a mano
    const a = new URLSearchParams();
    a.set("amount", String(m.net_amount));
    a.set("currency", "mxn");
    pi = (await stripe<Intento>(cfg, `/payment_intents/${pi.id}/apply_customer_balance`, a, `spei-aplicar-${m.id}`)) ?? pi;
  }
  if (pi.status !== "succeeded") return revisar(`El cobro en Stripe quedó en estado «${pi.status}».`, pi.id);

  // Comisión de Stripe (informativa)
  const detalle = await stripe<Intento>(cfg, `/payment_intents/${pi.id}?expand[]=latest_charge.balance_transaction`);
  const cargo = detalle?.latest_charge;
  const fee = cargo && typeof cargo === "object" ? cargo.balance_transaction?.fee : undefined;
  await db
    .from("spei_transferencias")
    .update({ payment_intent_id: pi.id, comision: typeof fee === "number" ? fee / 100 : null, actualizado_en: new Date().toISOString() })
    .eq("stripe_txn_id", m.id);

  const { error } = await db.rpc("aplicar_spei", { p_txn: m.id });
  if (error) return revisar(`Cobrado en Stripe, pero no se pudo aplicar a las cuotas: ${error.message}`, pi.id);
  return { ok: true, estado: "aplicada" };
}

/** Vuelve a leer el movimiento en Stripe y lo procesa otra vez (reintento manual desde la administración). */
export async function reprocesarTransferencia(condominioId: string, cliente: string, txn: string): Promise<{ ok: boolean; estado?: string }> {
  const acceso = await configSpei(condominioId);
  if (!acceso) return { ok: false };
  const m = await stripe<MovimientoSaldo>(acceso.cfg, `/customers/${encodeURIComponent(cliente)}/cash_balance_transactions/${encodeURIComponent(txn)}`);
  if (!m) return { ok: false };
  return procesarTransferencia(m, condominioId);
}

/** Solo en modo de prueba: simula que el vecino transfirió `monto` pesos a su CLABE. Stripe manda después el aviso normal. */
export async function simularTransferencia(condominioId: string, unidad: string, monto: number): Promise<boolean> {
  const acceso = await configSpei(condominioId);
  if (!acceso || acceso.modo !== "prueba" || !acceso.cfg.secret_key.startsWith("sk_test_")) return false;
  const { data: clabe } = await adminClient().from("spei_clabes").select("stripe_customer_id").eq("condominio_id", condominioId).eq("unidad", unidad).eq("modo", "prueba").maybeSingle();
  if (!clabe) return false;
  const f = new URLSearchParams();
  f.set("amount", String(Math.round(monto * 100)));
  f.set("currency", "mxn");
  f.set("reference", `PRUEBA${Date.now().toString().slice(-6)}`);
  return !!(await stripe<{ id: string }>(acceso.cfg, `/test_helpers/customers/${clabe.stripe_customer_id}/fund_cash_balance`, f));
}
