import { cuentaDeshabilitada, cuentaPorDefecto } from "@/lib/cuentas";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { esFondo, NOMBRE_FONDO } from "@/lib/fondos";
import { SelectorFondo } from "@/app/finanzas/selector-fondo";
import { BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, celda, Tabla, Titulo } from "../../ui";
import { registrarIngreso } from "../../finanzas-acciones";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Otros ingresos · Administración" };

const TIPOS: Record<string, string> = {
  pago_no_identificado: "Pago no identificado",
  cheque_devuelto: "Cheque devuelto",
  prestamo: "Préstamo",
  pago_proveedor_devuelto: "Pago a proveedor devuelto",
  mantenimiento: "Cuota ordinaria (carga global)",
  fondo_reserva: "Fondo de reserva (carga global)",
  extraordinario: "Cuota extraordinaria (carga global)",
  multa: "Multas",
  tag: "Tags",
  reservacion_palapa: "Reservación de palapa",
  otro: "Otros ingresos",
};

export default async function Ingresos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data }, { data: cuentas }, { data: proyectosData }] = await Promise.all([
    supabase.from("ingresos_varios").select("*").eq("condominio_id", condominioId).order("fecha", { ascending: false }).limit(100),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).order("nombre"),
    supabase.from("proyectos").select("id, nombre, cerrado").eq("condominio_id", condominioId).order("nombre"),
  ]);
  const nombres = new Map((cuentas ?? []).map((c) => [c.id, c.nombre]));
  const proyectos = (proyectosData ?? []) as { id: string; nombre: string; cerrado: boolean }[];
  const nombreProyecto = new Map(proyectos.map((p) => [p.id, p.nombre]));
  // Sin fondo elegido, el ingreso cae en el fondo de su tipo; lo demás, en la cuota ordinaria
  const fondoDe = (i: { fondo?: string | null; proyecto_id?: string | null; tipo: string }) =>
    i.proyecto_id ? `Proyecto: ${nombreProyecto.get(i.proyecto_id) ?? "—"}` : NOMBRE_FONDO[i.fondo && esFondo(i.fondo) ? i.fondo : i.tipo === "fondo_reserva" ? "reserva" : i.tipo === "tag" ? "reserva" : ["extraordinario", "multa", "reservacion_palapa"].includes(i.tipo) ? "extraordinario" : "ordinario"];
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

  return (
    <>
      <Titulo>Otros ingresos</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Para lo que no es una cuota de una unidad: depósitos sin identificar, cheques devueltos, préstamos u otros ingresos. Los pagos de cuotas se registran en Cobranza.
      </p>

      <form action={registrarIngreso} className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-4 md:items-end">
        <h2 className="text-xl md:col-span-4">Registrar un ingreso</h2>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" className={campo}>
            {Object.entries(TIPOS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold md:col-span-2">
          Concepto
          <input name="concepto" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Monto
          <input name="monto" type="number" inputMode="decimal" min={0.01} step="0.01" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Fecha
          <input name="fecha" type="date" defaultValue={hoy} required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Cuenta
          <select name="cuenta" defaultValue={cuentaPorDefecto(cuentas ?? [])} className={campo}>
            <option value="">Sin asignar</option>
            {(cuentas ?? []).map((c) => (
              <option key={c.id} value={c.id} disabled={cuentaDeshabilitada(c.nombre)}>
                {c.nombre}
                {cuentaDeshabilitada(c.nombre) ? " (deshabilitada)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold md:col-span-2">
          Fondo al que entra
          <SelectorFondo proyectos={proyectos.filter((p) => !p.cerrado)} automatico="Automático: según el tipo (multas y palapa, cuota extraordinaria; tags, fondo de reserva; lo demás, cuota ordinaria)" className={campo} />
        </label>
        <BotonEnvio className={`${botonPrimario} md:col-span-4 md:justify-self-start`}>Registrar</BotonEnvio>
      </form>

      <Tabla columnas={["Fecha", "Tipo", "Concepto", "Fondo", "Cuenta", "Monto"]} vacio="Aún no hay otros ingresos.">
        {(data ?? []).map((i) => (
          <tr key={i.id}>
            <FilaCorta titulo={i.concepto} detalle={`${TIPOS[i.tipo]} · ${fechaCorta(`${i.fecha}T12:00:00`)}`} valor={mxn(Number(i.monto))} />
            <td className={celda}>{fechaCorta(`${i.fecha}T12:00:00`)}</td>
            <td className={celda}>{TIPOS[i.tipo]}</td>
            <td className={celda}>{i.concepto}</td>
            <td className={celda}>{fondoDe(i)}</td>
            <td className={celda}>{i.cuenta_id ? (nombres.get(i.cuenta_id) ?? "—") : "—"}</td>
            <td className={`${celda} font-extrabold`}>{mxn(Number(i.monto))}</td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
