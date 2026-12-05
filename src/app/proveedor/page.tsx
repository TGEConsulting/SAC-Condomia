import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { campo, Etiqueta } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";
import { BotonEnvio } from "@/app/admin/componentes";
import { aceptarOrden, completarOrden } from "./acciones";

const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };
const HECHO: Record<string, string> = { aceptada: "Orden aceptada. Ya está en proceso.", completada: "Orden completada. La administración verá tu evidencia." };
const FALLO: Record<string, string> = {
  aceptar: "No se pudo aceptar la orden. Recarga la pantalla e intenta de nuevo.",
  completar: "No se pudo completar la orden. Intenta de nuevo.",
  evidencia: "Describe el trabajo realizado antes de completar la orden.",
};

export default async function Proveedor({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoRol(["proveedor"]);
  // Solo las órdenes asignadas a este proveedor (lo exige también la base de datos).
  const { data } = await supabase
    .from("incidencias")
    .select("*")
    .eq("proveedor_id", user.id)
    .order("creado_en", { ascending: false });

  const activas = data?.filter((o) => o.estado === "asignada" || o.estado === "en_proceso") ?? [];

  return (
    <>
        <h1 className="text-2xl">Órdenes asignadas</h1>
        {ok && HECHO[ok] && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{HECHO[ok]}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{FALLO[error] ?? "No se pudo guardar. Intenta de nuevo."}</p>}
        {activas.length ? (
          activas.map((o) => (
            <section key={o.id} className="space-y-3 border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold">{o.categoria}</p>
                  <p className="text-sm text-mute">
                    {o.ubicacion ?? "Sin ubicación"} · {fechaCorta(o.creado_en)}
                  </p>
                </div>
                <Etiqueta tono={PRIORIDAD[o.prioridad]}>Prioridad {o.prioridad}</Etiqueta>
              </div>
              {o.descripcion && <p className="break-words text-sm">{o.descripcion}</p>}

              {o.estado === "asignada" ? (
                <form action={aceptarOrden.bind(null, o.id)}>
                  <BotonEnvio className="min-h-12 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]" pendiente="Aceptando…">
                    Aceptar y comenzar
                  </BotonEnvio>
                </form>
              ) : (
                <form action={completarOrden.bind(null, o.id)} className="space-y-2">
                  <Etiqueta tono="azul">En proceso</Etiqueta>
                  <label className="block text-sm font-semibold">
                    Evidencia del trabajo
                    <textarea name="evidencia" required rows={3} placeholder="Describe lo realizado" className={`${campo} py-2`} />
                  </label>
                  <FotoInput name="foto" condominioId={condominioId} carpeta="evidencias" etiqueta="Foto de evidencia" />
                  <BotonEnvio className="min-h-12 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]" pendiente="Guardando…">
                    Subir evidencia y completar
                  </BotonEnvio>
                </form>
              )}
            </section>
          ))
        ) : (
          <p className="border-2 border-navy bg-surface p-4 text-mute">No tienes órdenes pendientes.</p>
        )}


    </>
  );
}
