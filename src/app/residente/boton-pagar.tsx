import { contextoRol } from "@/lib/contexto";
import { pagosEnLineaHabilitados } from "@/lib/pagos-config";
import { iniciarPago } from "./acciones";

const estilo = "mt-2 min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b] shadow-[4px_4px_0_var(--navy)]";
const ETIQUETA: Record<string, string> = {
  mercadopago: "Pagar con Mercado Pago",
  stripe: "Pagar con tarjeta (Stripe)",
  paypal: "Pagar con PayPal",
};

/** Un botón por cada proveedor que el condominio tenga activo. Sin ninguno, no muestra nada. */
export async function BotonPagar({ cuotaId }: { cuotaId: string }) {
  if (!pagosEnLineaHabilitados()) return null;
  const { supabase, condominioId } = await contextoRol(["residente"]);
  const { data } = await supabase.rpc("pagos_proveedores", { p_condominio: condominioId });
  const activos = ((data ?? []) as { proveedor: string }[]).map((p) => p.proveedor).filter((p) => p in ETIQUETA);
  if (!activos.length) return null;
  return (
    <div className="space-y-1">
      {activos.map((p) => (
        <form key={p} action={iniciarPago.bind(null, cuotaId, p as "mercadopago" | "stripe" | "paypal")}>
          <button className={estilo}>{ETIQUETA[p]}</button>
        </form>
      ))}
    </div>
  );
}
