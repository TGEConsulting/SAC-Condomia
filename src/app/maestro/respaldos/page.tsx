import { adminClient } from "@/lib/supabase/admin";
import { BUCKET_RESPALDOS } from "@/lib/respaldo";
import { fechaHora } from "@/lib/fechas";
import { BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, celda, Tabla } from "@/app/admin/ui";
import { respaldarAhora } from "../respaldos-acciones";

export const metadata = { title: "Respaldos · Panel maestro" };

export default async function Respaldos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const configurado = !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.CRON_SECRET);
  const { data } = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? await adminClient().storage.from(BUCKET_RESPALDOS).list("", { limit: 100, sortBy: { column: "name", order: "desc" } })
    : { data: [] };
  const lista = (data ?? []).filter((f) => /^respaldo-.*\.zip$/.test(f.name));

  return (
    <div className="space-y-6">
      <Aviso ok={ok} error={error} />
      <h2 className="sr-only">Respaldos</h2>
      <div className="space-y-2 border-2 border-navy bg-surface p-4 text-sm">
        <p>
          Cada <strong>domingo</strong> se genera un respaldo de todas las tablas de la aplicación y se conservan los últimos 12. Descarga uno cada semana y guárdalo fuera de Supabase (por ejemplo, en OneDrive).
        </p>
        <p className="text-mute">No incluye los archivos subidos (fotos, comprobantes, PDF) ni las cuentas de acceso, que administra Supabase.</p>
        {!configurado && <p className="font-semibold text-amber">Falta CRON_SECRET o SUPABASE_SERVICE_ROLE_KEY en el servidor: el respaldo semanal no correrá solo.</p>}
      </div>
      <form action={respaldarAhora}>
        <BotonEnvio className={botonPrimario} pendiente="Respaldando…">
          Respaldar ahora
        </BotonEnvio>
      </form>
      <Tabla columnas={["Respaldo", "Fecha", "Tamaño", ""]} vacio="Aún no hay respaldos.">
        {lista.map((f) => (
          <tr key={f.name}>
            <td className={`${celda} break-all`}>{f.name}</td>
            <td className={celda}>{f.created_at ? fechaHora(f.created_at) : "—"}</td>
            <td className={celda}>{f.metadata?.size ? `${Math.round(Number(f.metadata.size) / 1024)} KB` : "—"}</td>
            <td className={celda}>
              <a href={`/maestro/respaldos/descargar?archivo=${encodeURIComponent(f.name)}`} className="inline-flex min-h-11 items-center font-semibold underline">
                Descargar
              </a>
            </td>
          </tr>
        ))}
      </Tabla>
    </div>
  );
}
