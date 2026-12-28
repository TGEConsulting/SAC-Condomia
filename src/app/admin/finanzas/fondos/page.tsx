import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { cargarProyectos, FONDOS, INICIO_SEPARACION, NOMBRE_FONDO, USO_FONDO } from "@/lib/fondos";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { asignarCuotasProyecto, cerrarProyecto, crearProyecto, crearTraspasoFondo, guardarFondos, quitarTraspasoFondo } from "../../fondos-acciones";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Tabla, Titulo } from "../../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Fondos y proyectos · Administración" };

export default async function Fondos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const hoy = hoyISO();
  const [{ data: cfg }, proyectos, { data: extraordinarias }, { data: traspasos }] = await Promise.all([
    supabase.from("fondos_config").select("fondo_recargos, saldo_ordinario, saldo_reserva, saldo_extraordinario, fecha_saldo, inicio_separacion").eq("condominio_id", condominioId).maybeSingle(),
    cargarProyectos(supabase, condominioId),
    // Cuotas extraordinarias que no son de reservación de áreas comunes (esas van al fondo ordinario)
    supabase.from("cuotas").select("concepto, monto, monto_pagado, proyecto_id").eq("condominio_id", condominioId).eq("tipo", "extraordinaria").neq("estado", "cancelada").is("fondo", null).limit(5000),
    supabase.from("fondos_traspasos").select("id, fecha, origen, destino, monto, concepto").eq("condominio_id", condominioId).order("fecha", { ascending: false }).limit(100),
  ]);
  const abiertos = proyectos.filter((p) => !p.cerrado);
  const nombreProyecto = new Map(proyectos.map((p) => [p.id, p.nombre]));

  // Las cuotas extraordinarias se agrupan por concepto: así se generaron (una por unidad con el mismo concepto)
  const conceptos = new Map<string, { cuotas: number; facturado: number; cobrado: number; proyecto: string | null }>();
  for (const c of extraordinarias ?? []) {
    // Los tags y las multas van al fondo de reserva: no se asignan a proyectos
    if (/^(multa|tag)/i.test(c.concepto as string)) continue;
    const g = conceptos.get(c.concepto as string) ?? { cuotas: 0, facturado: 0, cobrado: 0, proyecto: null };
    g.cuotas += 1;
    g.facturado += Number(c.monto);
    g.cobrado += Math.min(Number(c.monto_pagado), Number(c.monto));
    g.proyecto = (c.proyecto_id as string | null) ?? g.proyecto;
    conceptos.set(c.concepto as string, g);
  }

  return (
    <>
      <Titulo>Fondos y proyectos</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        La cuota ordinaria paga los gastos fijos, el fondo de reserva los variables y la cuota extraordinaria los proyectos. Aquí defines con cuánto arranca cada fondo, a dónde van los recargos, los proyectos y los préstamos entre fondos.
      </p>

      <form action={guardarFondos} className="mb-8 grid max-w-3xl gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-3">
        <h2 className="text-xl md:col-span-3">Inicio, saldos iniciales y recargos</h2>
        <label className="block text-sm font-semibold">
          Los tres fondos se separan desde
          <input name="inicio_separacion" type="date" required defaultValue={cfg?.inicio_separacion ?? INICIO_SEPARACION} className={campo} />
        </label>
        <p className="text-sm text-mute md:col-span-2 md:self-end">
          Antes de esa fecha todos los gastos se pagaron con la cuota ordinaria, así que cuentan en ese fondo (salvo lo que asignes a mano a un fondo o proyecto). Lo cobrado como fondo de reserva siempre entra a la reserva.
        </p>
        <p className="text-sm text-mute md:col-span-3">
          El saldo total de los fondos es el saldo en bancos. Aquí indicas cuánto de ese saldo es del fondo de reserva y de la cuota extraordinaria a una fecha; la cuota ordinaria es el resto. Desde esa fecha cada fondo suma sus ingresos y resta sus gastos; lo anterior no se cuenta. Sin fecha, arrancan en cero y cuentan todo el historial.
        </p>
        {FONDOS.filter((f) => f !== "ordinario").map((f) => (
          <label key={f} className="block text-sm font-semibold">
            {NOMBRE_FONDO[f]} ($)
            <input name={`saldo_${f}`} type="number" inputMode="decimal" step="0.01" defaultValue={Number(cfg?.[`saldo_${f}` as "saldo_ordinario"] ?? 0)} className={campo} />
            <span className="mt-1 block text-xs font-normal text-mute">{USO_FONDO[f]}</span>
          </label>
        ))}
        <label className="block text-sm font-semibold">
          Fecha de esos saldos
          <input name="fecha_saldo" type="date" max={hoy} defaultValue={cfg?.fecha_saldo ?? ""} className={campo} />
        </label>
        <label className="block text-sm font-semibold md:col-span-2">
          Los recargos cobrados se suman a
          <select key={cfg?.fondo_recargos ?? "reserva"} name="fondo_recargos" defaultValue={cfg?.fondo_recargos ?? "reserva"} className={campo}>
            {FONDOS.map((f) => (
              <option key={f} value={f}>
                {NOMBRE_FONDO[f]} ({USO_FONDO[f].toLowerCase()})
              </option>
            ))}
          </select>
        </label>
        <BotonEnvio className={`${botonPrimario} md:col-span-3 md:justify-self-start`} pendiente="Guardando…">Guardar</BotonEnvio>
      </form>

      <h2 className="mb-3 text-xl">Proyectos (cuota extraordinaria)</h2>
      <form action={crearProyecto} className="mb-4 flex max-w-3xl flex-wrap items-end gap-3 border-2 border-navy bg-surface p-5">
        <label className="block min-w-48 flex-1 text-sm font-semibold">
          Nuevo proyecto
          <input name="nombre" required minLength={2} maxLength={80} placeholder="Ej. Impermeabilización de azoteas" className={campo} />
        </label>
        <label className="block w-full text-sm font-semibold sm:w-40">
          Presupuesto ($, opcional)
          <input name="presupuesto" type="number" inputMode="decimal" min={0} step="0.01" className={campo} />
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Creando…">Crear proyecto</BotonEnvio>
      </form>
      <div className="mb-8">
        <Tabla columnas={["Proyecto", "Presupuesto", "Facturado", "Recaudado", "Gastado", "Saldo", ""]} vacio="Aún no hay proyectos.">
          {proyectos.map((p) => (
            <tr key={p.id}>
              <FilaCorta titulo={p.nombre} detalle={p.cerrado ? "Cerrado" : `Gastado ${mxn(p.gastado)}`} valor={p.saldo < 0 ? <span className="text-red">-{mxn(-p.saldo)}</span> : mxn(p.saldo)} />
              <td className={`${celda} font-extrabold`}>
                {p.nombre}
                {p.cerrado && <span className="ml-2 rounded-md bg-track px-2 py-0.5 text-xs font-semibold">Cerrado</span>}
              </td>
              <td className={`${celda} tabular-nums`}>{p.presupuesto === null ? "—" : mxn(p.presupuesto)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(p.facturado)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(p.recaudado + p.otrosIngresos)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(p.gastado)}</td>
              <td className={`${celda} font-extrabold tabular-nums ${p.saldo < 0 ? "text-red" : ""}`}>{p.saldo < 0 ? `-${mxn(-p.saldo)}` : mxn(p.saldo)}</td>
              <td className={celda}>
                <form action={cerrarProyecto.bind(null, p.id, !p.cerrado)}>
                  <BotonConfirmar mensaje={p.cerrado ? `¿Reabrir «${p.nombre}»?` : `¿Cerrar «${p.nombre}»? Ya no aparecerá al registrar gastos o cuotas; su historial se conserva.`} className={botonSecundario}>
                    {p.cerrado ? "Reabrir" : "Cerrar"}
                  </BotonConfirmar>
                </form>
              </td>
            </tr>
          ))}
        </Tabla>
      </div>

      <h2 className="mb-1 text-xl">Cuotas extraordinarias por proyecto</h2>
      <p className="mb-3 max-w-3xl text-sm text-mute">
        Cada renglón son las cuotas extraordinarias que comparten un concepto. Asígnalas al proyecto que pagan. Las cuotas de reservación de áreas comunes no aparecen (cuentan en la cuota ordinaria; en la palapa, la diferencia entre lo pagado y lo reembolsado pasa sola a la extraordinaria al resolver el reembolso en Reservaciones), ni los tags y las multas (van al fondo de reserva). Los gastos se asignan al proyecto al registrarlos o aprobarlos en Gastos.
      </p>
      <div className="mb-8">
        <Tabla columnas={["Concepto", "Cuotas", "Facturado", "Cobrado", "Proyecto"]} vacio="No hay cuotas extraordinarias.">
          {[...conceptos.entries()].map(([concepto, g]) => (
            <tr key={concepto}>
              <FilaCorta titulo={concepto} detalle={g.proyecto ? (nombreProyecto.get(g.proyecto) ?? "Con proyecto") : "Sin proyecto"} valor={mxn(g.cobrado)} />
              <td className={`${celda} font-semibold`}>{concepto}</td>
              <td className={`${celda} tabular-nums`}>{g.cuotas}</td>
              <td className={`${celda} tabular-nums`}>{mxn(g.facturado)}</td>
              <td className={`${celda} tabular-nums`}>{mxn(g.cobrado)}</td>
              <td className={celda}>
                <form key={g.proyecto ?? "sin"} action={asignarCuotasProyecto} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="concepto" value={concepto} />
                  <select key={g.proyecto ?? ""} name="proyecto" defaultValue={g.proyecto ?? ""} aria-label={`Proyecto de ${concepto}`} className="min-h-11 w-56 max-w-full border-2 border-navy bg-bg px-2">
                    <option value="">Sin proyecto</option>
                    {(g.proyecto && !abiertos.some((p) => p.id === g.proyecto) ? [{ id: g.proyecto, nombre: `${nombreProyecto.get(g.proyecto) ?? "Proyecto"} (cerrado)` }, ...abiertos] : abiertos).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                  <BotonEnvio className={botonSecundario} pendiente="Guardando…">Asignar</BotonEnvio>
                </form>
              </td>
            </tr>
          ))}
        </Tabla>
      </div>

      <h2 className="mb-1 text-xl">Traspasos entre fondos</h2>
      <p className="mb-3 max-w-3xl text-sm text-mute">
        Úsalos cuando un fondo le presta a otro (por ejemplo, la reserva cubre un gasto fijo) o cuando se lo devuelve. Solo cambian el saldo de cada fondo; no mueven dinero entre cuentas de banco.
      </p>
      <form action={crearTraspasoFondo} className="mb-4 grid max-w-3xl gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-4 md:items-end">
        <label className="block text-sm font-semibold">
          Sale de
          <select name="origen" defaultValue="reserva" className={campo}>
            {FONDOS.map((f) => (
              <option key={f} value={f}>{NOMBRE_FONDO[f]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Entra a
          <select name="destino" defaultValue="ordinario" className={campo}>
            {FONDOS.map((f) => (
              <option key={f} value={f}>{NOMBRE_FONDO[f]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Monto ($)
          <input name="monto" type="number" inputMode="decimal" min={0.01} step="0.01" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Fecha
          <input name="fecha" type="date" max={hoy} defaultValue={hoy} required className={campo} />
        </label>
        <label className="block text-sm font-semibold md:col-span-3">
          Motivo
          <input name="concepto" maxLength={200} placeholder="Ej. Préstamo para pagar la nómina de diciembre" className={campo} />
        </label>
        <BotonConfirmar mensaje="¿Registrar este traspaso entre fondos?" className={botonPrimario}>Registrar</BotonConfirmar>
      </form>
      <Tabla columnas={["Fecha", "Sale de", "Entra a", "Monto", "Motivo", ""]} vacio="Aún no hay traspasos entre fondos.">
        {(traspasos ?? []).map((t) => (
          <tr key={t.id}>
            <FilaCorta titulo={`${NOMBRE_FONDO[t.origen as "ordinario"]} a ${NOMBRE_FONDO[t.destino as "ordinario"]}`} detalle={fechaCorta(`${t.fecha}T12:00:00`)} valor={mxn(Number(t.monto))} />
            <td className={celda}>{fechaCorta(`${t.fecha}T12:00:00`)}</td>
            <td className={celda}>{NOMBRE_FONDO[t.origen as "ordinario"]}</td>
            <td className={celda}>{NOMBRE_FONDO[t.destino as "ordinario"]}</td>
            <td className={`${celda} font-extrabold tabular-nums`}>{mxn(Number(t.monto))}</td>
            <td className={celda}>{t.concepto ?? "—"}</td>
            <td className={celda}>
              <form action={quitarTraspasoFondo.bind(null, t.id)}>
                <BotonConfirmar mensaje={`¿Quitar este traspaso de ${mxn(Number(t.monto))}?`} className="min-h-11 border-2 border-red px-3 text-sm font-extrabold text-red">
                  Quitar
                </BotonConfirmar>
              </form>
            </td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
