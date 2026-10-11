import { pagosConfigurados } from "@/lib/mercadopago";
import { iniciarPago } from "./acciones";

export function BotonPagar({ cuotaId }: { cuotaId: string }) {
  if (!pagosConfigurados()) return null;
  return (
    <form action={iniciarPago.bind(null, cuotaId)}>
      <button className="mt-2 min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b] shadow-[4px_4px_0_var(--navy)]">
        Pagar en línea
      </button>
    </form>
  );
}
