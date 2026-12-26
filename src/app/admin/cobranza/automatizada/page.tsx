import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado } from "@/lib/envio";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { ejecutarCobranza, guardarReglas } from "../../acciones";
import { aplicarRecargos, ejecutarAutomatizacion } from "../../finanzas-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Recordatorios y recargos por mora · Administración" };

const CANALES = [
  ["correo", "Correo"],
  ["whatsapp", "WhatsApp"],
  ["push", "Notificación en la app"],
] as const;

export default async function Automatizada({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: reglas }, { data: comunicados }, { data: bitacora }, { data: historial }] = await Promise.all([
    supabase.from("cobranza_reglas").select("*").eq("condominio_id", condominioId).maybeSingle(),
    supabase.from("comunicados").select("id, titulo, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(30),
    supabase.from("automatizacion_log").select("id, fecha, accion, cantidad, detalle").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(15),
    supabase
      .from("cobranza_recordatorios")
      .select("id, tipo, canal, estado, detalle, generado_en, cuotas(unidad, concepto)")
      .eq("condominio_id", condominioId)
      .order("generado_en", { ascending: false })
      .limit(40),
  ]);
  const r = reglas ?? { activa: true, dias_antes: 3, canales: ["correo"], recargo_tipo: "ninguno", recargo_valor: 0, dias_gracia: 0, auto_generar_cuotas: false, dia_generacion: 1, dia_vencimiento: 10, auto_recargos: false, envio_comunicado: false, comunicado_mensual_id: null, envio_estado_cuenta: false, envio_estado_banco: false, envio_firma_aviso: false };
  const pendientes = historial?.filter((h) => h.estado === "pendiente_envio").length ?? 0;

  return (
    <>
      <Titulo>Recordatorios y recargos por mora</Titulo>
      <Aviso ok={ok} error={error} />

      <p className="mb-6 border-2 border-navy bg-amber-soft p-3 text-sm font-semibold text-amber">
        {correoConfigurado()
          ? "Envío por correo activo. Las notificaciones en la app llegan a los residentes con cuenta. WhatsApp se envía solo cuando está conectado con la API oficial; pídelo a soporte."
          : "El envío de correo aún no está configurado en el servidor. Los recordatorios se generan y quedan pendientes de envío."}
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={guardarReglas} className="space-y-4 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Reglas de recordatorio</h2>
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" name="activa" defaultChecked={r.activa} className="size-5 accent-green" />
            Cobranza automatizada activa
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Recordar con cuántos días de anticipación</span>
            <input name="dias_antes" type="number" min={0} max={30} defaultValue={r.dias_antes} className={campo} />
          </label>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Canales</legend>
            {CANALES.map(([k, etiqueta]) => (
              <label key={k} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name={`canal_${k}`}
                  defaultChecked={r.canales.includes(k)}
                  className="size-5 accent-green"
                />
                {etiqueta}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-mute">
            Además del recordatorio previo, las cuotas ya vencidas reciben un recordatorio de mora.
          </p>

          <fieldset className="space-y-3 border-t-2 border-navy pt-4">
            <legend className="text-lg font-extrabold">Recargos por mora</legend>
            <label className="block text-sm font-semibold">
              Tipo de recargo
              <select key={r.recargo_tipo} name="recargo_tipo" defaultValue={r.recargo_tipo} className={campo}>
                <option value="ninguno">Sin recargo</option>
                <option value="porcentaje">Porcentaje del monto, por cada mes de atraso</option>
                <option value="fijo">Monto fijo, por cada mes de atraso</option>
                <option value="fijo_unico">Monto fijo, una sola vez, al cumplir los días de atraso indicados abajo</option>
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Valor (% o pesos, según el tipo)
              <input name="recargo_valor" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={Number(r.recargo_valor)} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Días de gracia (en «una sola vez»: días de atraso en que se cobra)
              <input name="dias_gracia" type="number" min={0} max={90} defaultValue={r.dias_gracia} className={campo} />
            </label>
            <p className="text-xs text-mute">
              Por mes de atraso: cada mes (o fracción) suma un recargo. Una sola vez: se cobra el monto fijo al cumplir los días indicados y no crece. En ambos casos el recargo se calcula al pulsar «Aplicar recargos» y no se duplica si lo repites.
            </p>
          </fieldset>
          <fieldset className="space-y-2 border-t-2 border-navy pt-4">
            <legend className="text-lg font-extrabold">Automatización diaria</legend>
            <p className="text-xs text-mute">Cada día a las 6:00 (hora de México) el sistema hace lo que actives aquí. Todo es idempotente: nunca duplica cuotas, recargos ni recordatorios.</p>
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" name="auto_generar_cuotas" defaultChecked={r.auto_generar_cuotas} className="size-5 accent-green" />
              Generar las cuotas del mes automáticamente
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">
                Generarlas el día
                <input name="dia_generacion" type="number" min={1} max={28} defaultValue={r.dia_generacion} className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Vencen el día
                <input name="dia_vencimiento" type="number" min={1} max={28} defaultValue={r.dia_vencimiento} className={campo} />
              </label>
            </div>
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" name="auto_recargos" defaultChecked={r.auto_recargos} className="size-5 accent-green" />
              Aplicar los recargos por mora
            </label>
          </fieldset>
          <fieldset className="space-y-2 border-t-2 border-navy pt-4">
            <legend className="text-lg font-extrabold">Recordatorios automáticos</legend>
            <p className="text-xs text-mute">Envíos mensuales a los vecinos, a las 9:00 (hora de México). Cada uno sale una sola vez al mes y la administración recibe un resumen de lo enviado.</p>
            <label className="flex min-h-11 items-start gap-3 py-2">
              <input type="checkbox" name="envio_comunicado" defaultChecked={r.envio_comunicado} className="mt-0.5 size-5 shrink-0 accent-green" />
              <span>
                <span className="font-semibold">Día 1 · Comunicado a todos</span>
                <span className="block text-xs text-mute">Por correo a las cuentas activas y a los correos del directorio, y como notificación en la aplicación.</span>
              </span>
            </label>
            <label className="block pl-8 text-sm font-semibold">
              Comunicado que se envía
              <select key={r.comunicado_mensual_id ?? ""} name="comunicado_mensual_id" defaultValue={r.comunicado_mensual_id ?? ""} className={campo}>
                <option value="">Elige un comunicado publicado</option>
                {(comunicados ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titulo} · {fechaCorta(c.creado_en)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-start gap-3 py-2">
              <input type="checkbox" name="envio_estado_cuenta" defaultChecked={r.envio_estado_cuenta} className="mt-0.5 size-5 shrink-0 accent-green" />
              <span>
                <span className="font-semibold">Día 10 · Estado de cuenta de la unidad</span>
                <span className="block text-xs text-mute">Solo a las unidades que deben 2 o más cuotas ordinarias o extraordinarias vencidas.</span>
              </span>
            </label>
            <label className="flex min-h-11 items-start gap-3 py-2">
              <input type="checkbox" name="envio_estado_banco" defaultChecked={r.envio_estado_banco} className="mt-0.5 size-5 shrink-0 accent-green" />
              <span>
                <span className="font-semibold">Día 10 · Estado de cuenta del banco</span>
                <span className="block text-xs text-mute">A quienes firmaron el aviso de privacidad y están al corriente con sus pagos.</span>
              </span>
            </label>
            <label className="flex min-h-11 items-start gap-3 py-2">
              <input type="checkbox" name="envio_firma_aviso" defaultChecked={r.envio_firma_aviso} className="mt-0.5 size-5 shrink-0 accent-green" />
              <span>
                <span className="font-semibold">Día 15 · Recordatorio de firma del aviso de privacidad</span>
                <span className="block text-xs text-mute">A los propietarios de las unidades que aún no lo firman.</span>
              </span>
            </label>
          </fieldset>
          <BotonEnvio className={botonPrimario}>Guardar reglas</BotonEnvio>
        </form>

        <div className="space-y-4 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Ejecución</h2>
          <p className="text-sm">
            Genera los recordatorios que corresponden hoy según las reglas. No duplica los que ya existen.
          </p>
          <form action={ejecutarCobranza}>
            <BotonConfirmar className={botonPrimario} mensaje="¿Generar ahora los recordatorios de hoy? Se envían a los residentes por los canales activos.">Generar recordatorios ahora</BotonConfirmar>
          </form>
          <p className="text-sm text-mute">{pendientes} recordatorios pendientes de envío.</p>
          <div className="space-y-2 border-t-2 border-navy pt-4">
            <h3 className="text-lg">Automatización completa</h3>
            <p className="text-sm">Corre ahora la tarea diaria (cuotas del mes y recargos) según lo que tengas activado.</p>
            <form action={ejecutarAutomatizacion}>
              <BotonConfirmar className={botonPrimario} mensaje="¿Correr ahora la tarea diaria? Según lo que tengas activado, genera las cuotas del mes y aplica recargos a todas las unidades.">Ejecutar automatización ahora</BotonConfirmar>
            </form>
            <ul className="space-y-1 text-sm">
              {(bitacora ?? []).length === 0 && <li className="text-mute">Aún no se ha ejecutado.</li>}
              {(bitacora ?? []).map((b) => (
                <li key={b.id} className="flex justify-between gap-2 border-b border-line py-1">
                  <span>
                    {fechaCorta(`${b.fecha}T12:00:00`)} ·{" "}
                    {b.accion === "generar_cuotas" ? "Cuotas generadas" : b.accion === "aplicar_recargos" ? "Recargos aplicados" : b.accion === "recordatorios" ? "Recordatorios" : "Error"}
                    {b.detalle ? ` · ${b.detalle}` : ""}
                  </span>
                  <span className="font-extrabold">{b.cantidad || ""}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2 border-t-2 border-navy pt-4">
            <h3 className="text-lg">Aplicar recargos</h3>
            <p className="text-sm">
              Calcula el recargo acumulado de todas las cuotas vencidas según la regla guardada. Los pagos posteriores se abonan primero al saldo con recargo.
            </p>
            <form action={aplicarRecargos}>
              <BotonConfirmar className={botonPrimario} mensaje="¿Aplicar recargos a todas las cuotas vencidas según la regla guardada?">Aplicar recargos ahora</BotonConfirmar>
            </form>
          </div>
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-xl">Historial</h2>
      <Tabla columnas={["Fecha", "Unidad", "Concepto", "Tipo", "Canal", "Estado"]} vacio="Aún no se ha ejecutado la cobranza.">
        {(historial ?? []).map((h) => {
          const c = h.cuotas as unknown as { unidad: string; concepto: string } | null;
          return (
            <tr key={h.id}>
              <FilaCorta titulo={`Unidad ${c?.unidad ?? "—"}`} detalle={`${c?.concepto ?? ""} · ${fechaHora(h.generado_en)}`} estado={<Etiqueta tono={h.estado === "enviado" ? "verde" : h.estado === "fallido" ? "rojo" : "gris"}>{h.estado.replace("_", " ")}</Etiqueta>} />
              <td className={celda}>{fechaHora(h.generado_en)}</td>
              <td className={`${celda} font-extrabold`}>{c?.unidad}</td>
              <td className={celda}>{c?.concepto}</td>
              <td className={celda}>
                <Etiqueta tono={h.tipo === "vencida" ? "rojo" : "ambar"}>{h.tipo === "vencida" ? "Mora" : "Previo"}</Etiqueta>
              </td>
              <td className={`${celda} capitalize`}>{h.canal}</td>
              <td className={celda}>
                <Etiqueta tono={h.estado === "enviado" ? "verde" : h.estado === "fallido" ? "rojo" : "gris"}>
                  {h.estado.replace("_", " ")}
                </Etiqueta>
                {h.detalle && <p className="mt-1 text-xs text-mute">{h.detalle}</p>}
              </td>
            </tr>
          );
        })}
      </Tabla>
    </>
  );
}
