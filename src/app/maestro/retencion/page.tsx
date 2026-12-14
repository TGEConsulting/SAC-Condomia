import { createClient } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { guardarPolitica } from "../acciones";

export const metadata = { title: "Retención de datos · Panel maestro" };

type Fila = {
  clave: string;
  descripcion: string;
  dias: number;
  activa: boolean;
  a_borrar: number;
  ultima_ejecucion: string | null;
  ultima_cantidad: number | null;
};

export default async function Retencion({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("retencion_resumen");
  const filas = (data ?? []) as Fila[];
  const configurado = !!(process.env.CRON_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY);

  return (
    <div className="space-y-6">
      <Aviso ok={ok} error={error} />
      <h2 className="sr-only">Políticas de retención</h2>
      <div className="space-y-2 border-2 border-navy bg-amber-soft p-4 text-sm font-semibold text-amber">
        <p>El borrado es <strong>permanente</strong> y no se puede deshacer. Todas las políticas están desactivadas hasta que TGE confirme los plazos con su asesor legal.</p>
        <p>
          Las cuotas, los pagos y los folios <strong>no</strong> se borran nunca de forma automática (conservación contable).
          {!configurado && " El programador diario aún no está configurado en el servidor (faltan CRON_SECRET y SUPABASE_SERVICE_ROLE_KEY): aunque actives una política, no se ejecutará."}
        </p>
      </div>

      {filas.map((f) => (
        <form key={f.clave} action={guardarPolitica.bind(null, f.clave)} className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <h3 className="text-xl capitalize">{f.clave}</h3>
            <p className="text-sm text-mute">{f.descripcion}</p>
            <p className="mt-2 text-sm">
              Vista previa: <strong>{f.a_borrar}</strong> registro(s) ya superan este plazo.
            </p>
            <p className="text-xs text-mute">
              Última ejecución: {f.ultima_ejecucion ? `${fechaHora(f.ultima_ejecucion)} (${f.ultima_cantidad ?? 0} elementos)` : "nunca"}
            </p>
          </div>
          <label className="block text-sm font-semibold">
            Conservar (días)
            <input name="dias" type="number" min={1} max={3650} defaultValue={f.dias} className={campo} />
          </label>
          <div className="space-y-2">
            <Etiqueta tono={f.activa ? "rojo" : "gris"}>{f.activa ? "Activa" : "Desactivada"}</Etiqueta>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="activa" defaultChecked={f.activa} className="size-5 accent-[#8cc56f]" />
              Activar borrado automático
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="confirmo" className="size-5 shrink-0 accent-[#8cc56f]" />
              Entiendo que el borrado es permanente (necesario para activar)
            </label>
            <BotonEnvio className={botonPrimario}>Guardar</BotonEnvio>
          </div>
        </form>
      ))}
    </div>
  );
}
