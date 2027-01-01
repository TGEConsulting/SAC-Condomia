import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado } from "@/lib/envio";
import { fechaCorta } from "@/lib/fechas";
import { etiquetaMes, mesAnteriorMx, REPORTES_INCIDENCIAS } from "@/lib/reporte-incidencias";
import { enviarVistaPrevia, guardarReporte } from "../reportes-acciones";
import { BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, Titulo } from "../ui";

export const metadata = { title: "Reportes mensuales · Administración" };

export default async function Reportes({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const meses = Array.from({ length: 12 }, (_, n) => {
    const d = new Date(`${mesAnteriorMx()}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - n);
    const valor = d.toISOString().slice(0, 7);
    return { valor, etiqueta: etiquetaMes(`${valor}-01`) };
  });
  const { data: r } = await supabase.from("reportes_config").select("activo, destinatarios, ultimo_envio, cartera_mes_enviado, cartera_anio_enviado").eq("condominio_id", condominioId).maybeSingle();

  return (
    <>
      <Titulo>Reportes mensuales</Titulo>
      <Aviso ok={ok} error={error} />
      <section className="mb-8 max-w-2xl border-2 border-navy bg-surface p-4">
        <h2 className="mb-1 text-xl">Informe para residentes</h2>
        <p className="mb-3 text-sm text-mute">
          Ingresos, gastos, saldos, presupuesto, morosidad por casa sin nombres, casas bloqueadas, mantenimiento y avisos de un mes, con el logo del condominio. Lo imprimes, lo guardas en PDF o lo bajas en Excel; no se envía solo.
        </p>
        <Link href="/admin/reportes/residentes" className={`${botonPrimario} inline-flex items-center`}>Ver el informe de {etiquetaMes(mesAnteriorMx())}</Link>
      </section>
      <section className="mb-8 max-w-2xl border-2 border-navy bg-surface p-4">
        <h2 className="mb-1 text-xl">Recuperación de cartera</h2>
        <p className="mb-3 text-sm text-mute">
          Cuánto se debía al iniciar el mes, cuánto se recuperó, qué venció nuevo y cómo cerró, con antigüedad, casas al corriente y convenios. Es para la administración, el Presidente y el contador; en PDF o Excel.
        </p>
        <p className="mb-3 text-sm text-mute">
          El día 2 de cada mes se envía por correo con el cierre del último día del mes anterior, y cada 2 de enero también el reporte anual. Llega a los correos de «Resumen por correo», más abajo, si el envío está activo.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/reportes/cartera" className={`${botonPrimario} inline-flex items-center`}>Ver recuperación de cartera</Link>
          <Link href="/admin/reportes/cartera/anual" className={`${botonSecundario} inline-flex items-center`}>Ver reporte anual</Link>
        </div>
        {r?.cartera_mes_enviado && <p className="mt-3 text-sm text-mute">Último enviado: {etiquetaMes(r.cartera_mes_enviado)}{r.cartera_anio_enviado ? `; anual ${r.cartera_anio_enviado}` : ""}.</p>}
      </section>
      <section className="mb-8 max-w-2xl border-2 border-navy bg-surface p-4">
        <h2 className="mb-1 text-xl">Estado de cuenta bancario</h2>
        <p className="mb-3 text-sm text-mute">
          Todos los ingresos y egresos de una cuenta en un mes, en orden cronológico, con saldo inicial, saldo después de cada movimiento y saldo final. Es para la administración, el Presidente y el contador; en PDF o Excel.
        </p>
        <Link href="/admin/reportes/estado-cuenta" className={`${botonPrimario} inline-flex items-center`}>Ver estado de cuenta</Link>
      </section>
      <h2 className="mb-2 text-2xl">Resumen por correo a la mesa directiva</h2>
      <p className="mb-4 max-w-3xl text-sm text-mute">
        El día 1 de cada mes se envía a la mesa directiva un resumen del mes anterior: cobrado, otros ingresos, gastos aprobados, flujo, gastos por categoría, cuotas vencidas y los diez mayores adeudos. El Excel completo se descarga desde Finanzas.
      </p>
      {!correoConfigurado() && <p className="mb-4 rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">El envío de correo no está configurado en el servidor.</p>}
      <form action={guardarReporte} className="mb-6 max-w-2xl space-y-3 border-2 border-navy bg-surface p-4">
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="activo" defaultChecked={r?.activo ?? false} className="size-5 accent-green" />
          Enviar el resumen y la recuperación de cartera cada mes
        </label>
        <label className="block text-sm font-semibold">
          Correos que lo reciben (separados por coma o espacio)
          <textarea name="destinatarios" rows={3} defaultValue={(r?.destinatarios ?? []).join(", ")} placeholder="presidente@ejemplo.com, tesorero@ejemplo.com" className={`${campo} py-2`} />
        </label>
        {r?.ultimo_envio && <p className="text-sm text-mute">Último envío: {fechaCorta(`${r.ultimo_envio}T12:00:00`)}.</p>}
        <BotonEnvio className={botonPrimario} pendiente="Guardando…">
          Guardar
        </BotonEnvio>
      </form>
      <form method="get" className="mb-6 max-w-2xl border-2 border-navy bg-surface p-4">
        <h2 className="mb-1 text-xl">Reportes de incidencias (Word)</h2>
        <p className="mb-3 text-sm text-mute">
          Cada mes se genera un reporte del mes anterior por cada origen: incidencias de residentes, de la administración, del comité y de vigilancia. Se adjuntan al correo mensual de arriba y puedes descargarlos de cualquier mes aquí.
        </p>
        <label className="mb-3 block text-sm font-semibold">
          Mes
          <select name="mes" defaultValue={meses[0].valor} className={campo}>
            {meses.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {REPORTES_INCIDENCIAS.map((r) => (
            <button key={r.origen} formAction={`/admin/reportes/incidencias/${r.origen}`} className="min-h-11 border-2 border-navy bg-surface px-3 py-1 text-sm font-extrabold">
              {r.titulo}
            </button>
          ))}
        </div>
      </form>
      <form action={enviarVistaPrevia} className="max-w-2xl border-2 border-navy bg-surface p-4">
        <h2 className="mb-1 text-xl">Vista previa</h2>
        <p className="mb-3 text-sm text-mute">Envía el resumen del mes anterior solo a tu correo, para ver cómo se ve.</p>
        <BotonEnvio className="min-h-11 rounded-lg border border-line px-4 font-semibold" pendiente="Enviando…">
          Enviarme una vista previa
        </BotonEnvio>
      </form>
    </>
  );
}
