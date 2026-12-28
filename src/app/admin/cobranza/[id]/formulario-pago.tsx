import { hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { registrarPago } from "../../finanzas-acciones";
import { BotonEnvio } from "../../componentes";
import { botonPrimario, campo } from "../../ui";
import { CamposPago } from "./campos-pago";

export const METODOS: Record<string, string> = {
  transferencia: "Transferencia",
  efectivo: "Efectivo",
  cheque: "Cheque",
  tarjeta: "Tarjeta",
  en_linea: "En línea",
  otro: "Otro",
};

/** «Registrar un pago» de una cuota. Se usa en el detalle de la cuota y, desplegado con «Cobrar», en el estado de cuenta de la unidad (`volver`). */
export function FormularioPago({
  cuotaId,
  monto,
  pagado,
  recargo,
  aFavor,
  cuentasPago,
  volver,
  titulo = true,
  className = "",
}: {
  cuotaId: string;
  monto: number;
  pagado: number;
  recargo: number;
  aFavor: number;
  cuentasPago: { id: string; nombre: string }[];
  volver?: string;
  titulo?: boolean;
  className?: string;
}) {
  const hoy = hoyISO();
  return (
    <form action={registrarPago.bind(null, cuotaId)} className={`${className} grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-3 md:items-end`}>
      {volver && <input type="hidden" name="volver" value={volver} />}
      {titulo && <h2 className="text-xl md:col-span-3">Registrar un pago</h2>}
      <CamposPago monto={monto} pagado={pagado} recargo={recargo} />
      <label className="block text-sm font-semibold">
        Fecha del pago
        <input name="fecha" type="date" defaultValue={hoy} max={hoy} required className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Método
        <select name="metodo" className={campo}>
          {Object.entries(METODOS)
            .filter(([k]) => k !== "en_linea")
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
      </label>
      {aFavor > 0.009 && (
        <label className="block text-sm font-semibold md:col-span-3">
          La unidad tiene {mxn(aFavor)} de saldo a favor. ¿Tomar este pago del saldo a favor?
          <select name="saldo_favor" required defaultValue="" className={campo}>
            <option value="" disabled>
              Elige una opción…
            </option>
            <option value="si">Sí, tomarlo del saldo a favor (no entra dinero nuevo al banco)</option>
            <option value="no">No, es un pago nuevo (depósito en el banco)</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-mute">Si eliges «Sí», la cuenta, el método y la referencia no se usan.</span>
        </label>
      )}
      <label className="block text-sm font-semibold">
        Cuenta donde se depositó
        <select name="cuenta" required={aFavor <= 0.009} className={campo}>
          {cuentasPago.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Referencia (cheque, transferencia)
        <input name="referencia" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Nota
        <input name="nota" className={campo} />
      </label>
      <BotonEnvio className={`${botonPrimario} md:col-span-3 md:justify-self-start`} pendiente="Registrando…">
        Registrar pago
      </BotonEnvio>
    </form>
  );
}
