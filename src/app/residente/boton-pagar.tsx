import { contextoRol } from "@/lib/contexto";
import { cargarConfig, pagosEnLineaHabilitados } from "@/lib/pagos-config";
import { comisionStripe } from "@/lib/stripe";
import { BotonEnvio } from "@/app/admin/componentes";
import { iniciarPago } from "./acciones";

const estilo = "mt-2 min-h-11 w-full border-2 border-navy bg-green font-extrabold text-tinta-fija shadow-[4px_4px_0_var(--navy)] touch-manipulation transition-[translate,box-shadow] duration-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_var(--navy)] motion-reduce:transition-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue";
const ETIQUETA: Record<string, string> = {
  mercadopago: "Pagar con Mercado Pago",
  stripe: "Pagar con tarjeta, OXXO o SPEI (Stripe)",
  paypal: "Pagar con PayPal",
};

/** Un botón por cada proveedor que el condominio tenga activo. Sin ninguno, no muestra nada. */
export async function BotonPagar({ cuotaId, saldo }: { cuotaId: string; saldo?: number }) {
  if (!pagosEnLineaHabilitados()) return null;
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  // El pago en línea es solo para propietarios
  const { data: contacto } = await supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad ?? "" });
  if (((contacto ?? []) as { tipo: string }[])[0]?.tipo !== "propietario") return null;
  const { data } = await supabase.rpc("pagos_proveedores", { p_condominio: condominioId });
  const activos = ((data ?? []) as { proveedor: string }[]).map((p) => p.proveedor).filter((p) => p in ETIQUETA);
  if (!activos.length) return null;
  const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const stripe = activos.includes("stripe") && saldo && saldo > 0 ? await cargarConfig(condominioId, "stripe") : null;
  const comision = stripe && saldo ? comisionStripe(saldo, stripe.cfg) : 0;
  return (
    <div className="space-y-1">
      {activos.map((p) => (
        <form key={p} action={iniciarPago.bind(null, cuotaId, p as "mercadopago" | "stripe" | "paypal")}>
          <BotonEnvio className={estilo} pendiente="Abriendo pago…">{ETIQUETA[p]}</BotonEnvio>
          {p === "stripe" && comision > 0 && saldo ? (
            <p className="mt-1 text-xs text-mute">Pagas {mxn.format(saldo + comision)}: tu cuota de {mxn.format(saldo)} más {mxn.format(comision)} de comisión de Stripe.</p>
          ) : null}
        </form>
      ))}
    </div>
  );
}
