import { crearCuota } from "../../../acciones";
import { BotonConfirmar, BotonEnvio } from "../../../componentes";
import { cobrarTags, registrarPagoAnticipado } from "../../../finanzas-acciones";
import { botonPrimario, campo } from "../../../ui";

const resumen = "con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold";

/** Cargos y depósitos de una sola unidad, arriba de su estado de cuenta. Cada formulario vuelve aquí al terminar. */
export function AccionesUnidad({
  numero,
  volver,
  hoy,
  cuentasPago,
  abierto,
}: {
  numero: string;
  volver: string;
  hoy: string;
  cuentasPago: { id: string; nombre: string }[];
  abierto: boolean;
}) {
  const fijos = (
    <>
      <input type="hidden" name="unidad" value={numero} />
      <input type="hidden" name="volver" value={volver} />
    </>
  );
  return (
    <div className="mb-4 grid gap-3 print:hidden lg:grid-cols-3 lg:items-start">
      <details className="border-2 border-navy bg-surface" open={abierto}>
        <summary className={resumen}><span>Registrar pago anticipado</span></summary>
        <form action={registrarPagoAnticipado} className="grid gap-3 border-t border-line p-5 sm:grid-cols-2 sm:items-end">
          {fijos}
          <p className="text-sm text-mute sm:col-span-2">
            Para un depósito que aún no corresponde a una cuota. Entra al banco como ingreso y queda como saldo a favor de la unidad {numero}.
          </p>
          <label className="block text-sm font-semibold">
            Monto
            <input name="monto" type="number" min={0.01} step="0.01" inputMode="decimal" required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Fecha del depósito
            <input name="fecha" type="date" defaultValue={hoy} max={hoy} required className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Cuenta de depósito
            <select name="cuenta" required className={campo}>
              {cuentasPago.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Nota (opcional)
            <input name="nota" className={campo} />
          </label>
          <BotonEnvio className={`${botonPrimario} sm:col-span-2`} pendiente="Registrando…">
            Registrar pago anticipado
          </BotonEnvio>
        </form>
      </details>

      <details className="border-2 border-navy bg-surface" open={abierto}>
        <summary className={resumen}><span>Cobro de tags (vehiculares o peatonales)</span></summary>
        <form action={cobrarTags} className="grid gap-3 border-t border-line p-5 sm:grid-cols-2 sm:items-end">
          <input type="hidden" name="unidades" value={numero} />
          <input type="hidden" name="volver" value={volver} />
          <label className="block text-sm font-semibold">
            Tipo de tag
            <select name="clase" className={campo}>
              <option value="vehicular">Vehicular</option>
              <option value="peatonal">Peatonal</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Cantidad
            <input name="cantidad" type="number" min={1} max={20} defaultValue={1} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Precio por tag (MXN)
            <input name="precio" type="number" min={1} step="0.01" inputMode="decimal" required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Vence
            <input name="vence" type="date" required className={campo} />
          </label>
          <BotonConfirmar className={`${botonPrimario} sm:col-span-2`} mensaje={`¿Crear el cobro de tags para la unidad ${numero}?`}>
            Crear el cobro
          </BotonConfirmar>
        </form>
      </details>

      <details className="border-2 border-navy bg-surface" open={abierto}>
        <summary className={resumen}><span>Nueva cuota individual</span></summary>
        <form action={crearCuota} className="grid gap-3 border-t border-line p-5 sm:grid-cols-2 sm:items-end">
          {fijos}
          <label className="block text-sm font-semibold sm:col-span-2">
            Concepto
            <input name="concepto" required defaultValue="Cuota ordinaria" className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Tipo
            <select name="tipo" defaultValue="extraordinaria" className={campo}>
              <option value="extraordinaria">Extraordinaria / otro cargo</option>
              <option value="ordinaria">Cuota ordinaria</option>
              <option value="fondo_reserva">Fondo de reserva</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Monto (MXN)
            <input name="monto" type="number" min={1} step="0.01" inputMode="decimal" required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Vence
            <input name="vence" type="date" required className={campo} />
          </label>
          <BotonEnvio className={`${botonPrimario} sm:col-span-2`} pendiente="Creando…">
            Crear
          </BotonEnvio>
        </form>
      </details>
    </div>
  );
}
