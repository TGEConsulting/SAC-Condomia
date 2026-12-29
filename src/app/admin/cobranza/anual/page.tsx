import { Enlace as Link } from "@/app/enlace";
import { FilaCorta } from "@/app/renglon";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { cancelarPagoAnual, guardarReglaAnual, registrarPagoAnual } from "../../anual-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Datos, Etiqueta, Tabla, Titulo } from "../../ui";

export const metadata = { title: "Pago anual · Administración" };

type Candidata = {
  unidad: string; propietario: string | null; mes: number; cuota: number; descuento: number; total: number; pagado: number;
  mensual: number; ajuste: number; necesario: number; disponible: number; fecha_pago: string;
};
type Pendiente = {
  unidad: string; propietario: string | null; mes: number; descuento: number; total: number; enero_id: string | null; enero_falta: number; resto: number;
  disponible: number; falta: number; limite: string;
};
type Anual = {
  id: string; unidad: string; descuento: number; cuota_normal: number; total: number; mensual: number; por_aplicar: number; por_aplicar_sin_ingreso: number;
  fecha_pago: string; estado: string; motivo: string | null;
};
const fecha = (f: string) => fechaCorta(`${f}T12:00:00`);
const porCasa = <T extends { unidad: string }>(a: T, b: T) => a.unidad.localeCompare(b.unidad, "es", { numeric: true });

export default async function PagoAnual({ searchParams }: { searchParams: Promise<{ anio?: string; ok?: string; error?: string }> }) {
  const { anio: anioTexto, ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [anioHoy, mesHoy] = hoyISO().split("-").map(Number);
  // En diciembre ya se paga el año que viene
  const propuesto = mesHoy === 12 ? anioHoy + 1 : anioHoy;
  const pedido = Number(anioTexto);
  const anio = [anioHoy - 1, anioHoy, anioHoy + 1].includes(pedido) ? pedido : propuesto;
  const [{ data: r }, { data: c, error: errorCasas }, { data: a }, { data: p, error: errorPendientes }] = await Promise.all([
    supabase.from("cobranza_reglas").select("anual_desc_enero, anual_desc_febrero").eq("condominio_id", condominioId).maybeSingle(),
    supabase.rpc("pago_anual_candidatas", { p_condominio: condominioId, p_anio: anio }),
    supabase.from("pagos_anuales").select("*").eq("condominio_id", condominioId).eq("anio", anio),
    supabase.rpc("pago_anual_pendientes", { p_condominio: condominioId, p_anio: anio }),
  ]);
  const enero = Number(r?.anual_desc_enero ?? 0);
  const febrero = Number(r?.anual_desc_febrero ?? 0);
  const encendida = enero > 0 || febrero > 0;
  const candidatas = ((c ?? []) as Candidata[]).sort(porCasa);
  const pendientes = ((p ?? []) as Pendiente[]).sort(porCasa);
  const registrados = ((a ?? []) as Anual[]).sort((x, y) => Number(x.estado !== "activo") - Number(y.estado !== "activo") || porCasa(x, y));
  const activos = registrados.filter((x) => x.estado === "activo");
  const falta = (x: Anual) => Number(x.por_aplicar) + Number(x.por_aplicar_sin_ingreso);

  return (
    <>
      <Titulo>Pago anual</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        {encendida
          ? `Quien paga el año completo de cuota ordinaria tiene descuento: ${[enero > 0 && `${enero} % hasta el 31 de enero`, febrero > 0 && `${febrero} % en febrero, con enero pagado`].filter(Boolean).join(" y ")}. Cuenta la fecha del depósito.`
          : "La regla está apagada. Escribe abajo los descuentos que aprobó la Asamblea."}
      </p>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Año">
        {[anioHoy - 1, anioHoy, anioHoy + 1].map((n) => (
          <Link key={n} href={`/admin/cobranza/anual?anio=${n}`} aria-current={n === anio ? "page" : undefined} className={`flex min-h-11 items-center border-2 border-navy px-4 text-sm font-extrabold ${n === anio ? "bg-green text-tinta-fija" : "bg-surface"}`}>
            {n}
          </Link>
        ))}
      </nav>
      <Datos
        className="sm:grid-cols-3"
        datos={[
          [`Casas con ${anio} pagado`, activos.length],
          ["Cobrado por adelantado", mxn(activos.reduce((s, x) => s + Number(x.total), 0))],
          ["Falta aplicar a sus cuotas", mxn(activos.reduce((s, x) => s + falta(x), 0))],
        ]}
      />

      <section className="mb-8" aria-labelledby="por-registrar">
        <h2 id="por-registrar" className="mb-1 text-xl">Ya cubren el año</h2>
        <p className="mb-3 max-w-3xl text-sm text-mute">
          Casas cuyo saldo a favor alcanza para {anio} con descuento. Confirma solo si ese dinero es para pagar el año. Para que una casa aparezca, registra su depósito como pago anticipado en su estado de cuenta.
        </p>
        {errorCasas ? (
          <p role="alert" className="border-2 border-navy bg-red-soft p-3 text-sm font-semibold text-red">No se pudieron revisar las casas. Vuelve a cargar la página.</p>
        ) : (
          <Tabla columnas={["Casa", "Propietario", "Depósito", "Saldo a favor", "Descuento", "Total del año", "Cada mes", ""]} vacio={encendida ? `Ninguna casa cubre ${anio} por ahora.` : "Enciende la regla para ver las casas."}>
            {candidatas.map((k) => (
              <tr key={k.unidad}>
                <FilaCorta titulo={`Casa ${k.unidad}`} detalle={k.propietario ?? "Sin propietario"} valor={mxn(Number(k.total))} estado={<Etiqueta tono="ambar">{`${Number(k.descuento)} %`}</Etiqueta>} />
                <td className={`${celda} font-extrabold`}>{k.unidad}</td>
                <td className={celda}>{k.propietario ?? "Sin propietario"}</td>
                <td className={celda}>{fecha(k.fecha_pago)}</td>
                <td className={`${celda} tabular-nums`}>{mxn(Number(k.disponible))}</td>
                <td className={celda}>{Number(k.descuento)} %</td>
                <td className={`${celda} tabular-nums`}>{mxn(Number(k.total))}</td>
                <td className={`${celda} tabular-nums`}>{mxn(Number(k.mensual))}</td>
                <td className={celda}>
                  <form action={registrarPagoAnual.bind(null, k.unidad, anio, k.mes)}>
                    <BotonConfirmar
                      className={botonPrimario}
                      mensaje={`¿Registrar que la casa ${k.unidad} pagó ${anio} con ${Number(k.descuento)} % de descuento? Se apartan ${mxn(Number(k.necesario))} de su saldo a favor y sus cuotas quedan en ${mxn(Number(k.mensual))} al mes, ya cubiertas.`}
                    >
                      Registrar año pagado
                    </BotonConfirmar>
                  </form>
                </td>
              </tr>
            ))}
          </Tabla>
        )}
      </section>

      {(pendientes.length > 0 || errorPendientes) && (
        <section className="mb-8" aria-labelledby="les-falta">
          <h2 id="les-falta" className="mb-1 text-xl">Les falta algo</h2>
          <p className="mb-3 max-w-3xl text-sm text-mute">Casas cuyo saldo a favor ya cubre al menos la mitad de {anio}, pero todavía no se pueden registrar.</p>
          {errorPendientes ? (
            <p role="alert" className="border-2 border-navy bg-red-soft p-3 text-sm font-semibold text-red">No se pudieron revisar estas casas. Vuelve a cargar la página.</p>
          ) : (
            <Tabla columnas={["Casa", "Propietario", "Saldo a favor", "Descuento", "Le falta depositar", "Qué sigue"]} vacio="Ninguna por ahora.">
              {pendientes.map((k) => {
                const enero = Number(k.enero_falta) > 0.009;
                return (
                  <tr key={k.unidad}>
                    <FilaCorta titulo={`Casa ${k.unidad}`} detalle={k.propietario ?? "Sin propietario"} valor={Number(k.falta) > 0.009 ? `Faltan ${mxn(Number(k.falta))}` : "Completo"} estado={<Etiqueta tono="ambar">{enero ? "Falta pagar enero" : "Falta dinero"}</Etiqueta>} />
                    <td className={`${celda} font-extrabold`}>{k.unidad}</td>
                    <td className={celda}>{k.propietario ?? "Sin propietario"}</td>
                    <td className={`${celda} tabular-nums`}>{mxn(Number(k.disponible))}</td>
                    <td className={celda}>{Number(k.descuento)} %</td>
                    <td className={`${celda} tabular-nums`}>{mxn(Number(k.falta))}</td>
                    <td className={celda}>
                      {enero && (
                        <p>
                          <strong>Falta pagar enero:</strong> {mxn(Number(k.enero_falta))}, y luego {mxn(Number(k.resto))} del resto del año.
                          {k.enero_id && <Link href={`/admin/cobranza/${k.enero_id}`} className="flex min-h-11 items-center font-semibold underline">Aplicar su saldo a enero</Link>}
                        </p>
                      )}
                      {Number(k.falta) > 0.009 && <p>Puede depositar lo que falta hasta el {fecha(k.limite)}.</p>}
                    </td>
                  </tr>
                );
              })}
            </Tabla>
          )}
        </section>
      )}

      <section className="mb-8" aria-labelledby="registrados">
        <h2 id="registrados" className="mb-3 text-xl">Con {anio} registrado</h2>
        <Tabla columnas={["Casa", "Depósito", "Descuento", "Pagó", "Cada mes", "Falta aplicar", "Estado", ""]} vacio="Ninguna por ahora.">
          {registrados.map((x) => (
            <tr key={x.id}>
              <FilaCorta titulo={`Casa ${x.unidad}`} detalle={`${Number(x.descuento)} % · ${mxn(Number(x.mensual))} al mes`} valor={mxn(Number(x.total))} estado={x.estado === "activo" ? <Etiqueta tono="verde">Pagado</Etiqueta> : <Etiqueta tono="gris">Cancelado</Etiqueta>} />
              <td className={`${celda} font-extrabold`}>{x.unidad}</td>
              <td className={celda}>{fecha(x.fecha_pago)}</td>
              <td className={celda}>{Number(x.descuento)} %</td>
              <td className={`${celda} tabular-nums`}>{mxn(Number(x.total))}</td>
              <td className={`${celda} tabular-nums`}>{mxn(Number(x.mensual))}</td>
              <td className={`${celda} tabular-nums`}>{mxn(falta(x))}</td>
              <td className={celda}>{x.estado === "activo" ? <Etiqueta tono="verde">Pagado</Etiqueta> : <><Etiqueta tono="gris">Cancelado</Etiqueta>{x.motivo && <span className="mt-1 block text-xs text-mute">{x.motivo}</span>}</>}</td>
              <td className={celda}>
                {x.estado === "activo" && (
                  <details>
                    <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline">Cancelar</summary>
                    <form action={cancelarPagoAnual.bind(null, x.id, anio)} className="mt-2 grid gap-2">
                      <label className="block text-sm font-semibold">
                        Motivo
                        <input name="motivo" required maxLength={300} className={campo} />
                      </label>
                      <BotonConfirmar
                        className={botonSecundario}
                        mensaje={`¿Cancelar el pago anual de la casa ${x.unidad}? Regresan ${mxn(falta(x))} a su saldo a favor y las cuotas siguientes saldrán sin descuento. Las que ya se cubrieron no cambian.`}
                      >
                        Cancelar pago anual
                      </BotonConfirmar>
                    </form>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </Tabla>
      </section>

      <details className="max-w-4xl border-2 border-navy bg-surface" open={!encendida || !!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Regla de descuento</span></summary>
        <form action={guardarReglaAnual} className="space-y-3 border-t border-line p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Porcentaje nombre="enero" valor={enero} ayuda="Depósitos hasta el 31 de enero, también los del año anterior.">Descuento en enero (%)</Porcentaje>
            <Porcentaje nombre="febrero" valor={febrero} ayuda="Depósitos hasta el último día de febrero, con la cuota de enero pagada.">Descuento en febrero (%)</Porcentaje>
          </div>
          <p className="text-xs text-mute">Con 0 no hay descuento ese mes. Cambiar la regla no mueve los años ya registrados.</p>
          <BotonEnvio className={botonPrimario}>Guardar regla</BotonEnvio>
        </form>
      </details>
    </>
  );
}

function Porcentaje({ nombre, valor, ayuda, children }: { nombre: string; valor: number; ayuda: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-semibold">
      {children}
      <input name={nombre} type="number" min={0} max={50} step="0.5" inputMode="decimal" required defaultValue={valor} className={campo} />
      <span className="mt-1 block text-xs font-normal text-mute">{ayuda}</span>
    </label>
  );
}
