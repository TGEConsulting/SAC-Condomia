import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado } from "@/lib/envio";
import { fechaCorta } from "@/lib/fechas";
import { enviarVistaPrevia, guardarReporte } from "../reportes-acciones";
import { BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, Titulo } from "../ui";

export default async function Reportes({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: r } = await supabase.from("reportes_config").select("activo, destinatarios, ultimo_envio").eq("condominio_id", condominioId).maybeSingle();

  return (
    <>
      <Titulo>Reporte mensual por correo</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        El día 1 de cada mes se envía a la mesa directiva un resumen del mes anterior: cobrado, otros ingresos, gastos aprobados, flujo, gastos por categoría, cuotas vencidas y los diez mayores adeudos. El Excel completo se descarga desde Finanzas.
      </p>
      {!correoConfigurado() && <p className="mb-4 rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">El envío de correo no está configurado en el servidor.</p>}
      <form action={guardarReporte} className="mb-6 max-w-2xl space-y-3 border-2 border-navy bg-surface p-4">
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="activo" defaultChecked={r?.activo ?? false} className="size-5 accent-[#8cc56f]" />
          Enviar el resumen cada mes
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
