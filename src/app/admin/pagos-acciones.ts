"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { adminClient } from "@/lib/supabase/admin";
import { cifradoConfigurado, guardarConfig, pagosEnLineaHabilitados, PROVEEDORES, quitarConfig, type Proveedor } from "@/lib/pagos-config";

const RUTA = "/admin/configuracion";
const aviso = (tipo: "ok" | "error", mensaje: string): never => redirect(`${RUTA}?${tipo}=${encodeURIComponent(mensaje)}`);
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const NOMBRES: Record<Proveedor, string> = { mercadopago: "Mercado Pago", stripe: "Stripe", paypal: "PayPal" };

/** Guarda las credenciales de cobro del propio condominio. Los valores se cifran y nunca se vuelven a mostrar. */
export async function guardarProveedor(proveedor: Proveedor, formData: FormData) {
  const { condominioId } = await contextoAdmin();
  if (!pagosEnLineaHabilitados()) aviso("error", "El cobro en línea está desactivado por ahora.");
  if (!PROVEEDORES.includes(proveedor)) aviso("error", "Proveedor desconocido.");
  if (!cifradoConfigurado()) aviso("error", "El servidor aún no tiene configurada la llave de cifrado (CREDENCIALES_KEY).");

  let credenciales: object;
  let modo: "prueba" | "produccion" = "produccion";
  if (proveedor === "mercadopago") {
    const access_token = texto(formData, "access_token");
    if (access_token.length < 20) aviso("error", "Pega el Access Token de Mercado Pago.");
    credenciales = { access_token, webhook_secret: texto(formData, "webhook_secret") || undefined };
    modo = access_token.startsWith("TEST-") ? "prueba" : "produccion";
  } else if (proveedor === "stripe") {
    const secret_key = texto(formData, "secret_key");
    const webhook_secret = texto(formData, "webhook_secret");
    if (!/^(sk|rk)_(test|live)_/.test(secret_key)) aviso("error", "La llave secreta de Stripe debe empezar con sk_test_ o sk_live_.");
    if (!webhook_secret.startsWith("whsec_")) aviso("error", "El secreto del webhook de Stripe empieza con whsec_.");
    credenciales = { secret_key, webhook_secret };
    modo = secret_key.includes("_test_") ? "prueba" : "produccion";
  } else {
    const client_id = texto(formData, "client_id");
    const secret = texto(formData, "secret");
    if (client_id.length < 10 || secret.length < 10) aviso("error", "Pega el Client ID y el Secret de PayPal.");
    credenciales = { client_id, secret };
    modo = texto(formData, "modo") === "produccion" ? "produccion" : "prueba";
  }
  const ok = await guardarConfig(condominioId, proveedor, credenciales, modo, true);
  revalidatePath(RUTA);
  if (!ok) aviso("error", "No se pudieron guardar las credenciales.");
  aviso("ok", `${NOMBRES[proveedor]} configurado (${modo === "prueba" ? "modo de pruebas" : "producción"}).`);
}

export async function cambiarActivo(proveedor: Proveedor, activo: boolean) {
  const { condominioId } = await contextoAdmin();
  if (!PROVEEDORES.includes(proveedor)) return;
  await adminClient().from("pagos_config").update({ activo }).eq("condominio_id", condominioId).eq("proveedor", proveedor);
  revalidatePath(RUTA);
  aviso("ok", `${NOMBRES[proveedor]} ${activo ? "activado" : "pausado"}.`);
}

export async function quitarProveedor(proveedor: Proveedor) {
  const { condominioId } = await contextoAdmin();
  if (!PROVEEDORES.includes(proveedor)) return;
  await quitarConfig(condominioId, proveedor);
  revalidatePath(RUTA);
  aviso("ok", `${NOMBRES[proveedor]} eliminado.`);
}
