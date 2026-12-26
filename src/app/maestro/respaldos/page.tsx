import { adminClient } from "@/lib/supabase/admin";
import { BUCKET_RESPALDOS } from "@/lib/respaldo";
import { fechaHora } from "@/lib/fechas";
import { BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, celda, Tabla } from "@/app/admin/ui";
import { desconectarOneDrive, respaldarAhora, respaldarOneDriveAhora } from "../respaldos-acciones";
import { oneDriveConfigurado } from "@/lib/onedrive";
import { CARPETA_RAIZ, type ResultadoOneDrive } from "@/lib/respaldo-onedrive";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Respaldos · Panel maestro" };
export const maxDuration = 60;

export default async function Respaldos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const configurado = !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.CRON_SECRET);
  const { data } = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? await adminClient().storage.from(BUCKET_RESPALDOS).list("", { limit: 100, sortBy: { column: "name", order: "desc" } })
    : { data: [] };
  const lista = (data ?? []).filter((f) => /^respaldo-.*\.zip$/.test(f.name));
  const { data: od } = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? await adminClient().from("onedrive_conexion").select("cuenta, conectado_en, ultimo_intento, ultimo_resultado").eq("id", 1).maybeSingle()
    : { data: null };
  const ultimo = (od?.ultimo_resultado ?? null) as ResultadoOneDrive | null;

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
      <section aria-labelledby="onedrive" className="space-y-3 border-2 border-navy bg-surface p-4 text-sm">
        <h3 id="onedrive" className="text-lg">Respaldo en OneDrive</h3>
        <p>
          Cada noche se copian a la carpeta <strong>{CARPETA_RAIZ}</strong> de OneDrive los archivos nuevos (comprobantes de pago, imágenes de comunicados, documentos, estados bancarios, fotos de incidencias y rondas), ordenados por condominio y módulo. Una vez por semana se actualiza un Excel por módulo con todos los registros.
        </p>
        <p className="text-mute">No se copian las fotos de identificaciones ni de placas de las visitas.</p>
        {!oneDriveConfigurado() ? (
          <p className="font-semibold text-amber">Falta configurar MS_CLIENT_ID y MS_CLIENT_SECRET en el servidor (registro de la aplicación en Microsoft).</p>
        ) : od ? (
          <>
            <p>
              Conectado a <strong>{od.cuenta}</strong> desde {fechaHora(od.conectado_en)}.
            </p>
            {ultimo && (
              <p className={ultimo.errores.length ? "font-semibold text-amber" : "text-mute"}>
                Última copia: {fechaHora(ultimo.fecha)} · {ultimo.excel} Excel · {ultimo.archivos} archivos{ultimo.pendientes ? " · quedan archivos por copiar" : ""}
                {ultimo.errores.length ? ` · ${ultimo.errores.length} con error: ${ultimo.errores[0]}` : ""}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <form action={respaldarOneDriveAhora}>
                <BotonEnvio className={botonPrimario} pendiente="Copiando a OneDrive…">
                  Respaldar en OneDrive ahora
                </BotonEnvio>
              </form>
              <form action={desconectarOneDrive}>
                <BotonEnvio className="inline-flex min-h-11 items-center rounded-lg border-2 border-navy px-4 font-semibold" pendiente="Desconectando…">
                  Desconectar
                </BotonEnvio>
              </form>
            </div>
          </>
        ) : (
          <a href="/api/onedrive/conectar" className={`${botonPrimario} inline-flex`}>
            Conectar OneDrive
          </a>
        )}
      </section>
      <form action={respaldarAhora}>
        <BotonEnvio className={botonPrimario} pendiente="Respaldando…">
          Respaldar ahora
        </BotonEnvio>
      </form>
      <Tabla columnas={["Respaldo", "Fecha", "Tamaño", ""]} vacio="Aún no hay respaldos.">
        {lista.map((f) => (
          <tr key={f.name}>
            <FilaCorta titulo={f.created_at ? fechaHora(f.created_at) : f.name} detalle={f.metadata?.size ? `${Math.round(Number(f.metadata.size) / 1024)} KB` : undefined} />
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
