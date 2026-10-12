import { pagosConfigurados } from "@/lib/mercadopago";
import { stripeConfigurado } from "@/lib/stripe";
import { paypalConfigurado } from "@/lib/paypal";
import { iniciarPago } from "./acciones";

const estilo = "mt-2 min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b] shadow-[4px_4px_0_var(--navy)]";

/** Botones de pago en línea: uno por cada proveedor configurado. Sin ninguno, no muestra nada. */
export function BotonPagar({ cuotaId }: { cuotaId: string }) {
  const mp = pagosConfigurados();
  const st = stripeConfigurado();
  const pp = paypalConfigurado();
  if (!mp && !st && !pp) return null;
  return (
    <div className="space-y-1">
      {mp && (
        <form action={iniciarPago.bind(null, cuotaId, "mercadopago")}>
          <button className={estilo}>Pagar con Mercado Pago</button>
        </form>
      )}
      {pp && (
        <form action={iniciarPago.bind(null, cuotaId, "paypal")}>
          <button className={estilo}>Pagar con PayPal</button>
        </form>
      )}
      {st && (
        <form action={iniciarPago.bind(null, cuotaId, "stripe")}>
          <button className={estilo}>Pagar con tarjeta (Stripe)</button>
        </form>
      )}
    </div>
  );
}

export const pagoEnLineaDisponible = () => pagosConfigurados() || stripeConfigurado() || paypalConfigurado();
