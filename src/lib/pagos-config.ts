import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

/**
 * Interruptor general del cobro en línea. Por ahora está APAGADO: solo se reciben pagos por transferencia y el
 * administrador los registra. Para volver a encenderlo, define PAGOS_EN_LINEA=si en Vercel y vuelve a desplegar.
 */
export const pagosEnLineaHabilitados = () => process.env.PAGOS_EN_LINEA === "si";

export type Proveedor = "mercadopago" | "stripe" | "paypal";
export const PROVEEDORES: Proveedor[] = ["mercadopago", "stripe", "paypal"];

export type ConfigMP = { access_token: string; webhook_secret?: string };
export type ConfigStripe = { secret_key: string; webhook_secret: string; comision_pct?: number; comision_fija?: number };
export type ConfigPaypal = { client_id: string; secret: string };
export type Credenciales = { mercadopago: ConfigMP; stripe: ConfigStripe; paypal: ConfigPaypal };

/**
 * Cada condominio cobra con sus propias cuentas. Las credenciales se guardan cifradas (AES-256-GCM) con la
 * llave CREDENCIALES_KEY (32 bytes en base64) que vive solo en Vercel; sin ella no se pueden guardar ni leer.
 */
const llave = () => {
  const k = process.env.CREDENCIALES_KEY ? Buffer.from(process.env.CREDENCIALES_KEY, "base64") : null;
  return k && k.length === 32 ? k : null;
};
export const cifradoConfigurado = () => !!llave() && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

export function cifrar(texto: string): string {
  const k = llave();
  if (!k) throw new Error("Falta CREDENCIALES_KEY");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString("base64");
}

export function descifrar(b64: string): string | null {
  const k = llave();
  if (!k) return null;
  try {
    const b = Buffer.from(b64, "base64");
    const d = createDecipheriv("aes-256-gcm", k, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Guarda (o reemplaza) las credenciales de un proveedor para un condominio. */
export async function guardarConfig(condominioId: string, proveedor: Proveedor, credenciales: object, modo: "prueba" | "produccion", activo: boolean) {
  const { error } = await adminClient()
    .from("pagos_config")
    .upsert({ condominio_id: condominioId, proveedor, credenciales: cifrar(JSON.stringify(credenciales)), modo, activo, actualizado_en: new Date().toISOString() }, { onConflict: "condominio_id,proveedor" });
  return !error;
}

export async function quitarConfig(condominioId: string, proveedor: Proveedor) {
  await adminClient().from("pagos_config").delete().eq("condominio_id", condominioId).eq("proveedor", proveedor);
}

/** Credenciales activas de un proveedor para un condominio, o null si no están configuradas. */
export async function cargarConfig<P extends Proveedor>(condominioId: string, proveedor: P): Promise<{ cfg: Credenciales[P]; modo: "prueba" | "produccion" } | null> {
  if (!cifradoConfigurado()) return null;
  const { data } = await adminClient().from("pagos_config").select("credenciales, modo, activo").eq("condominio_id", condominioId).eq("proveedor", proveedor).maybeSingle();
  if (!data || !data.activo) return null;
  const txt = descifrar(data.credenciales);
  if (!txt) return null;
  try {
    return { cfg: JSON.parse(txt) as Credenciales[P], modo: data.modo as "prueba" | "produccion" };
  } catch {
    return null;
  }
}
