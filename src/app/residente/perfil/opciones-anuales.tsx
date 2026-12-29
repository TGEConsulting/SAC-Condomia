import { fechaCorta } from "@/lib/fechas";
import { Renglon, Renglones } from "@/app/renglon";
import { Etiqueta } from "@/app/admin/ui";
import { Tarjeta } from "../tarjeta";

export type OpcionAnual = {
  anio: number; mes: number; cuota: number; descuento: number; total: number; pagado: number;
  enero_falta: number; resto: number; disponible: number; falta: number; limite: string;
};
const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const dia = (f: string) => fechaCorta(`${f}T12:00:00`);

/** Las formas de pagar la cuota del año: cada mes, todo en enero o todo en febrero. Solo de diciembre a febrero, si el condominio da descuento. */
export function OpcionesAnuales({ opciones }: { opciones: OpcionAnual[] }) {
  const o = opciones[0];
  if (!o) return null;
  const cubierta = opciones.find((x) => Number(x.falta) < 0.01 && Number(x.enero_falta) < 0.01);
  if (cubierta)
    return (
      <Tarjeta titulo={`Tu cuota de ${o.anio}`}>
        <p className="text-sm">
          Tu saldo a favor alcanza para pagar todo {cubierta.anio} con {Number(cubierta.descuento)} % de descuento ({MXN.format(Number(cubierta.total))}). Si ese dinero es para pagar el año, avísale a la administración para que lo registre.
        </p>
      </Tarjeta>
    );
  return (
    <Tarjeta titulo={`Cómo puedes pagar ${o.anio}`}>
      <p className="mb-3 text-sm text-mute">Elige lo que te convenga. Si pagas cada mes, no tienes que hacer nada distinto.</p>
      <Renglones className="-mx-4 rounded-none border-x-0 sm:-mx-5">
        <Renglon titulo="Cada mes" detalle="Sin descuento" valor={MXN.format(Number(o.cuota))}>
          <p>Pagas {MXN.format(Number(o.cuota))} al mes, {MXN.format(Number(o.cuota) * 12)} en el año.</p>
        </Renglon>
        {opciones.map((x) => {
          const enero = Number(x.enero_falta);
          const favor = Math.min(Number(x.disponible), enero + Number(x.resto));
          return (
            <Renglon
              key={x.mes}
              titulo={x.mes === 1 ? "Todo el año en enero" : "Todo el año en febrero"}
              detalle={`A más tardar el ${dia(x.limite)}`}
              valor={MXN.format(Number(x.total))}
              estado={<Etiqueta tono="verde">{`${Number(x.descuento)} % menos`}</Etiqueta>}
            >
              <div className="space-y-2">
                {Number(x.falta) > 0.009 ? (
                  <p>
                    {Number(x.pagado) + favor < 0.01 ? "Deposita" : "Te falta depositar"} <strong>{MXN.format(Number(x.falta))}</strong>.
                  </p>
                ) : (
                  <p>Tu saldo a favor ya alcanza. Pídele a la administración que lo aplique primero a enero y después registre tu año.</p>
                )}
                {enero > 0.009 && (
                  <p>
                    Son {MXN.format(enero)} de enero{enero > Number(x.cuota) + 0.009 ? ", con su recargo," : ""} y {MXN.format(Number(x.resto))} del resto del año. Enero debe quedar pagado antes.
                  </p>
                )}
                {Number(x.pagado) > 0.009 && <p>Ya se descontó lo que pagaste de {x.anio}: {MXN.format(Number(x.pagado))}.</p>}
                {favor > 0.009 && <p>Ya se descontó tu saldo a favor: {MXN.format(favor)}.</p>}
                {Number(x.falta) > 0.009 && <p>Cuenta la fecha de tu depósito. Después avísalo y escribe en la nota «Año {x.anio} completo».</p>}
                <p className="flex flex-wrap gap-x-5">
                  <a href="#como-pagar" className="inline-flex min-h-11 items-center font-semibold underline">Cómo pagar</a>
                  <a href="#avisar-pago" className="inline-flex min-h-11 items-center font-semibold underline">Ya deposité: avisar</a>
                </p>
              </div>
            </Renglon>
          );
        })}
      </Renglones>
    </Tarjeta>
  );
}
