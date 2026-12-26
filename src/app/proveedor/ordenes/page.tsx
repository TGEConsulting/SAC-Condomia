import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { aceptarOrden, completarOrden } from "../acciones";
import { FormularioCompletar } from "./formulario-completar";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Órdenes asignadas · Proveedor" };

const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };
const HECHO: Record<string, string> = { aceptada: "Orden aceptada. Ya está en proceso.", completada: "Orden completada. La administración verá tu evidencia." };
const FALLO: Record<string, string> = {
  aceptar: "No se pudo aceptar la orden. Recarga la pantalla e intenta de nuevo.",
  completar: "No se pudo completar la orden. Intenta de nuevo.",
  evidencia: "Describe el trabajo realizado o sube al menos una foto antes de completar la orden.",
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
          <Renglones>
          {activas.map((o, i) => (
            <Renglon
              key={o.id}
              abierto={i === 0}
              titulo={`${o.numero ? `#${o.numero} · ` : ""}${o.categoria}`}
              detalle={`${o.ubicacion ?? "Sin ubicación"} · ${o.estado === "asignada" ? "por aceptar" : "en proceso"}`}
              estado={<Etiqueta tono={PRIORIDAD[o.prioridad]}>Prioridad {o.prioridad}</Etiqueta>}
            >
              <div className="space-y-3">
              <p className="text-mute">Reportada el {fechaCorta(o.creado_en)}</p>
              {o.descripcion && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{o.descripcion}</p>}

              {o.estado === "asignada" ? (
                <form action={aceptarOrden.bind(null, o.id)}>
                  <BotonEnvio className="min-h-12 w-full border-2 border-navy bg-green font-extrabold text-tinta-fija" pendiente="Aceptando…">
                    Aceptar y comenzar
                  </BotonEnvio>
                </form>
              ) : (
                <FormularioCompletar accion={completarOrden.bind(null, o.id)} condominioId={condominioId} />
              )}
              </div>
            </Renglon>
          ))}
          </Renglones>
        ) : (
          <p className="border-2 border-navy bg-surface p-4 text-mute">No tienes órdenes pendientes.</p>
        )}
    </>
  );
}
