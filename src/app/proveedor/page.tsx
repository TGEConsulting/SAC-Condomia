import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { cerrarSesion } from "@/app/acciones";
import { campo, Etiqueta } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";
import { aceptarOrden, completarOrden } from "./acciones";

const PRIORIDAD: Record<string, string> = { baja: "gris", media: "ambar", alta: "rojo" };

export default async function Proveedor() {
  const { supabase, user, condominio, condominioId } = await contextoRol(["proveedor"]);
  // Solo las órdenes asignadas a este proveedor (lo exige también la base de datos).
  const { data } = await supabase
    .from("incidencias")
    .select("*")
    .eq("proveedor_id", user.id)
    .order("creado_en", { ascending: false });

  const activas = data?.filter((o) => o.estado === "asignada" || o.estado === "en_proceso") ?? [];
  const terminadas = data?.filter((o) => o.estado === "resuelta" || o.estado === "cerrada") ?? [];

  return (
    <div className="mx-auto min-h-screen w-full max-w-[420px] bg-bg">
      <header className="border-b-2 border-navy bg-navy px-4 py-3 pr-16 text-surface">
        <p className="text-xs font-semibold opacity-80">Proveedor</p>
        <p className="font-extrabold">{condominio.nombre}</p>
      </header>

      <div className="space-y-4 p-4">
        <h1 className="text-2xl">Órdenes asignadas</h1>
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
                <Etiqueta tono={PRIORIDAD[o.prioridad]}>{o.prioridad}</Etiqueta>
              </div>
              {o.descripcion && <p className="text-sm">{o.descripcion}</p>}

              {o.estado === "asignada" ? (
                <form action={aceptarOrden.bind(null, o.id)}>
                  <button className="min-h-12 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">
                    Aceptar y comenzar
                  </button>
                </form>
              ) : (
                <form action={completarOrden.bind(null, o.id)} className="space-y-2">
                  <Etiqueta tono="azul">En proceso</Etiqueta>
                  <label className="block text-sm font-semibold">
                    Evidencia del trabajo
                    <textarea name="evidencia" required rows={3} placeholder="Describe lo realizado" className={`${campo} py-2`} />
                  </label>
                  <FotoInput name="foto" condominioId={condominioId} carpeta="evidencias" etiqueta="Foto de evidencia" />
                  <button className="min-h-12 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">
                    Subir evidencia y completar
                  </button>
                </form>
              )}
            </section>
          ))
        ) : (
          <p className="border-2 border-navy bg-surface p-4 text-mute">No tienes órdenes pendientes.</p>
        )}

        {!!terminadas.length && (
          <>
            <h2 className="text-lg">Completadas</h2>
            <ul className="space-y-2">
              {terminadas.map((o) => (
                <li key={o.id} className="border-2 border-navy bg-surface p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{o.categoria}</span>
                    <Etiqueta tono="verde">{o.estado}</Etiqueta>
                  </div>
                  {o.evidencia && <p className="mt-1 text-mute">{o.evidencia}</p>}
                </li>
              ))}
            </ul>
          </>
        )}

        <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center text-sm font-semibold underline">
          Cambiar de rol o usar un código de invitación
        </Link>

        <form action={cerrarSesion}>
          <button className="min-h-11 w-full text-sm font-semibold underline">Cerrar sesión</button>
        </form>
      </div>
    </div>
  );
}
