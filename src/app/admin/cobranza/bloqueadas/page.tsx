/* eslint-disable @next/next/no-html-link-for-pages -- los enlaces a /excel descargan un archivo (route handler) */
import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { BuscadorTabla } from "../../componentes";
import { contarRecordatorios, enviarRecordatorioPago, guardarFechasBloqueo, programarRecordatorioFondo } from "../../bloqueo-acciones";
import { BotonEnvio } from "../../componentes";
import { CheckConvenio } from "./check-convenio";
import { Aviso, botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../../ui";
import { FilaCorta } from "@/app/renglon";
import { ABIERTOS, fechaPago, etiquetaDe, type Convenio } from "@/lib/convenios";

export const metadata = { title: "Unidades bloqueadas: reservaciones y pases · Administración" };

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

type Fila = { unidad: string; propietario: string | null; meses_adeudo: number; saldo_morosidad: number; saldo_fondo: number; por_morosidad: boolean; por_fondo: boolean; fondo_desde: string | null; moroso: boolean; convenio: boolean; fondo_vencido: boolean; convenio_fondo: boolean };

export default async function UnidadesBloqueadas({ searchParams }: { searchParams: Promise<{ motivo?: string; ok?: string; error?: string }> }) {
  const { motivo, ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data }, { data: reglas }, { data: convenios }, { data: marcas }] = await Promise.all([
    supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId }),
    supabase.from("cobranza_reglas").select("bloqueo_ordinarias_desde, bloqueo_extraordinarias_desde, bloqueo_fondo_desde, bloqueo_fondo_segunda_desde, bloqueo_fondo_umbral, bloqueo_ordinarias_meses, convenio_marca_hasta, recordatorio_fondo_el").eq("condominio_id", condominioId).maybeSingle(),
    supabase.rpc("convenios_lista", { p_condominio: condominioId }),
    supabase.from("unidades").select("numero, convenio_pago, convenio_fondo").eq("condominio_id", condominioId),
  ]);
  // Convenio con montos y fechas de cada casa; las casillas son la marca manual de antes
  const formal = new Map(((convenios ?? []) as Convenio[]).filter((c) => ABIERTOS.includes(c.estado)).map((c) => [c.unidad, c]));
  const marca = new Map((marcas ?? []).map((u) => [u.numero as string, u]));
  const recordatorio = await contarRecordatorios();
  const todasConProximas =((data ?? []) as Fila[]).map((f) => ({ ...f, saldo_morosidad: Number(f.saldo_morosidad), saldo_fondo: Number(f.saldo_fondo) }));
  const todas = todasConProximas;
  const filtro = motivo === "morosidad" || motivo === "fondo" || motivo === "proximas" || motivo === "convenio" ? motivo : "todas";
  const filas = todas.filter((f) => (filtro === "morosidad" ? f.por_morosidad : filtro === "fondo" ? f.por_fondo : filtro === "proximas" ? !!f.fondo_desde && !f.fondo_vencido : filtro === "convenio" ? f.convenio || f.convenio_fondo : f.por_morosidad || f.por_fondo));
  const nMor = todas.filter((f) => f.por_morosidad).length;
  const nFon = todas.filter((f) => f.por_fondo).length;
  const nConv = todas.filter((f) => f.convenio || f.convenio_fondo).length;
  const nProx = todas.filter((f) => f.fondo_desde && !f.fondo_vencido).length;
  const chip = (clave: string, texto: string) => (
    <Link
      href={clave === "todas" ? "/admin/cobranza/bloqueadas" : `/admin/cobranza/bloqueadas?motivo=${clave}`}
      aria-current={filtro === clave ? "page" : undefined}
      className={`flex min-h-11 items-center border-2 border-navy px-4 text-sm font-extrabold ${filtro === clave ? "bg-green text-tinta-fija" : "bg-surface"}`}
    >
      {texto}
    </Link>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Unidades bloqueadas: reservaciones y pases</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/cobranza/convenios" className={botonPrimario}>Convenios de pago</Link>
          <a href="/admin/cobranza/bloqueadas/excel?motivo=morosidad" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Excel: morosidad
          </a>
          <a href="/admin/cobranza/bloqueadas/excel?motivo=fondo" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Excel: fondo de reserva
          </a>
          <a href="/admin/cobranza/bloqueadas/excel" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Excel: ambos
          </a>
        </div>
      </div>
      <Aviso ok={ok} error={error} />
      {/* Recordatorio y fechas van plegados para que la lista quede a la vista; se abren si hubo un error. */}
      <details className="mb-3 max-w-4xl border-2 border-navy bg-surface" open={!!error}>
      <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Enviar recordatorio de pago</span></summary>
      <form action={enviarRecordatorioPago} className="space-y-3 border-t border-line p-4">
        <div className="text-sm">
          <p>Llega por correo y como notificación en la app, con el desglose por concepto, e indica cómo evitar (o revertir) el bloqueo. No se repite a quien se avisó en los últimos 7 días por ese concepto. Las unidades con convenio se omiten.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {([["ord", "Cuota ordinaria vencida", recordatorio.ord], ["ext", "Cuota extraordinaria vencida", recordatorio.ext], ["fondo", "Fondo de reserva", recordatorio.fondo]] as const).map(([k, t, n]) => (
            <label key={k} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name={k} defaultChecked={k === "fondo"} className="size-5 accent-green" />
              {t} ({n.total} unidades, {n.pendientes} por avisar)
            </label>
          ))}
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="confirmo" required className="size-5 accent-green" />
          Confirmo el envío (hasta 25 unidades por vez)
        </label>
        <BotonEnvio className="min-h-11 border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija" pendiente="Enviando…">
          Enviar recordatorio
        </BotonEnvio>
      </form>
      <form action={programarRecordatorioFondo} className="space-y-3 border-t border-line p-4">
        {reglas?.recordatorio_fondo_el ? (
          <>
            <p className="text-sm"><strong>Recordatorio del fondo programado para el {fechaPago(reglas.recordatorio_fondo_el)}</strong>, entre 9 y 10 de la mañana. Llega solo a las casas que deban el fondo ese día.</p>
            <input type="hidden" name="cancelar" value="1" />
            <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-4 font-extrabold" pendiente="Cancelando…">
              Cancelar envío programado
            </BotonEnvio>
          </>
        ) : (
          <>
            <label className="block max-w-xs text-sm font-semibold">
              Programar solo el del fondo de reserva
              <input name="dia" type="date" required className={campo} />
              <span className="mt-1 block text-xs font-normal text-mute">Sale una vez, entre 9 y 10 de la mañana, a las casas que lo deban ese día.</span>
            </label>
            <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-4 font-extrabold" pendiente="Guardando…">
              Programar envío
            </BotonEnvio>
          </>
        )}
      </form>
      </details>
      <details className="mb-3 max-w-4xl border-2 border-navy bg-surface">
      <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Cómo funciona el bloqueo</span></summary>
      <p className="max-w-3xl border-t border-line p-4 text-sm text-mute">
        Se calcula sola con las cuotas de hoy. Bloquear significa que la unidad no puede hacer reservaciones, generar pases de visita ni recibir paquetería (la caseta no la registra y el residente no puede avisar paquetes); al pagar, sale de la lista. Los pases ya generados siguen vigentes. Para pagar a plazos está <strong>Convenios de pago</strong>: la casa lo pide, el Presidente lo autoriza, se desbloquea con el primer pago y el bloqueo regresa solo si no cumple. Las casillas de convenio son la marca manual de antes: desbloquean ese concepto {reglas?.convenio_marca_hasta ? `hasta el ${fechaPago(reglas.convenio_marca_hasta)}` : "hasta que las quites"}.
      </p>
      </details>
      <details className="mb-6 max-w-4xl border-2 border-navy bg-surface" open={!!error}>
      <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 py-2 text-lg font-extrabold"><span>Fechas de inicio del bloqueo</span></summary>
      <form action={guardarFechasBloqueo} className="space-y-3 border-t border-line p-4">
        <p className="text-sm text-mute">Desde cada fecha se bloquean las unidades con adeudo vencido de ese tipo de cuota. Deja una fecha vacía para no bloquear por ese concepto.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-sm font-semibold">
            Cuotas ordinarias: bloquear desde
            <input name="ordinarias" type="date" defaultValue={reglas?.bloqueo_ordinarias_desde ?? ""} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Cuotas ordinarias: meses vencidos para bloquear
            <input name="meses" type="number" min={1} max={36} step={1} required defaultValue={Number(reglas?.bloqueo_ordinarias_meses ?? 1)} className={campo} />
            <span className="mt-1 block text-xs font-normal text-mute">Se cuentan los meses anteriores al actual con cuota ordinaria vencida sin pagar. Con 2, se bloquea a quien deba 2 meses o más.</span>
          </label>
          <label className="block text-sm font-semibold">
            Cuotas extraordinarias (vencidas)
            <input name="extraordinarias" type="date" defaultValue={reglas?.bloqueo_extraordinarias_desde ?? ""} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Fondo de reserva: quien debe más de la segunda mitad
            <input name="fondo" type="date" defaultValue={reglas?.bloqueo_fondo_desde ?? ""} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Fondo de reserva: quien solo debe la segunda mitad
            <input name="fondo_segunda" type="date" defaultValue={reglas?.bloqueo_fondo_segunda_desde ?? ""} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Monto de la segunda mitad del fondo ($)
            <input name="umbral" type="number" min={0} step="0.01" inputMode="decimal" required defaultValue={Number(reglas?.bloqueo_fondo_umbral ?? 1000)} className={campo} />
          </label>
        </div>
        <BotonEnvio className={botonPrimario} pendiente="Guardando…">
          Guardar fechas
        </BotonEnvio>
      </form>
      </details>
      <div className="mb-4 flex flex-wrap gap-2">
        {chip("todas", `Bloqueadas hoy (${todas.filter((f) => f.por_morosidad || f.por_fondo).length})`)}
        {chip("morosidad", `Por morosidad (${nMor})`)}
        {chip("fondo", `Por fondo de reserva (${nFon})`)}
        {chip("convenio", `Con convenio (${nConv})`)}
        {chip("proximas", `Próximas por fondo (${nProx})`)}
      </div>
      <BuscadorTabla tabla="tabla-bloqueadas" placeholder="Buscar unidad o propietario…" />
      <div id="tabla-bloqueadas">
        <Tabla columnas={["Unidad", "Propietario", "Motivo", "Meses de adeudo", "Saldo morosidad", "Saldo fondo de reserva", "Convenio de pago", "Marca manual: morosidad", "Marca manual: fondo", ""]} vacio="Ninguna unidad bloqueada.">
          {filas.map((f) => (
            <tr key={f.unidad}>
              <FilaCorta titulo={`Unidad ${f.unidad}`} detalle={f.propietario} valor={f.por_morosidad || f.moroso ? MXN.format(f.saldo_morosidad) : f.fondo_desde ? MXN.format(f.saldo_fondo) : undefined} estado={f.por_morosidad ? <Etiqueta tono="rojo">morosidad</Etiqueta> : f.por_fondo ? <Etiqueta tono="ambar">fondo de reserva</Etiqueta> : f.convenio || f.convenio_fondo ? <Etiqueta tono="azul">convenio</Etiqueta> : <Etiqueta tono="gris">próxima</Etiqueta>} />
              <td className={`${celda} font-extrabold`}>{f.unidad}</td>
              <td className={celda}>{f.propietario ?? "—"}</td>
              <td className={celda}>
                <div className="flex flex-wrap gap-1">
                  {f.por_morosidad && <Etiqueta tono="rojo">morosidad</Etiqueta>}
                  {f.convenio && f.moroso && <Etiqueta tono="azul">convenio de pago</Etiqueta>}
                  {f.por_fondo && <Etiqueta tono="ambar">fondo de reserva</Etiqueta>}
                  {f.convenio_fondo && f.fondo_vencido && <Etiqueta tono="azul">convenio fondo de reserva</Etiqueta>}
                  {f.fondo_desde && !f.fondo_vencido && <Etiqueta tono="gris">fondo desde {new Date(`${f.fondo_desde}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}</Etiqueta>}
                </div>
              </td>
              <td className={celda}>{f.moroso ? f.meses_adeudo : "—"}</td>
              <td className={celda}>{f.moroso ? MXN.format(f.saldo_morosidad) : "—"}</td>
              <td className={celda}>{f.fondo_desde ? MXN.format(f.saldo_fondo) : "—"}</td>
              <td className={celda}>
                {formal.get(f.unidad) ? (
                  <Link href={`/admin/cobranza/convenios/${formal.get(f.unidad)!.id}`} className="inline-flex min-h-11 items-center gap-2 font-semibold underline">
                    {etiquetaDe(formal.get(f.unidad)!).texto}
                  </Link>
                ) : (
                  <Link href={`/admin/cobranza/convenios/nuevo?unidad=${encodeURIComponent(f.unidad)}`} className="inline-flex min-h-11 items-center underline">Capturar</Link>
                )}
              </td>
              <td className={celda}>
                <CheckConvenio unidad={f.unidad} activo={!!marca.get(f.unidad)?.convenio_pago} tipo="morosidad" />
              </td>
              <td className={celda}>
                <CheckConvenio unidad={f.unidad} activo={!!marca.get(f.unidad)?.convenio_fondo} tipo="fondo" />
              </td>
              <td className={celda}>
                <Link href={`/admin/cobranza/unidad/${encodeURIComponent(f.unidad)}`} className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                  Ver cuotas
                </Link>
              </td>
            </tr>
          ))}
        </Tabla>
      </div>
    </>
  );
}
