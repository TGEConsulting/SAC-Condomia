import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { permitidoAhora, resumenHorario } from "@/lib/proveedores";
import { Etiqueta } from "@/app/admin/ui";
import { QR } from "@/app/admin/qr";
import { Tarjeta } from "@/app/residente/tarjeta";

export const metadata = { title: "Inicio · Proveedor" };

type Pase = { codigo: string; nombre: string; empresa: string | null; servicio: string | null; dias: number[]; hora_desde: string; hora_hasta: string; unidades: string[]; estado: string; dentro_desde: string | null };

const HORA = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function InicioProveedor() {
  const { supabase, user, condominioId } = await contextoRol(["proveedor"]);
  const [{ data: pases }, { count: asignadas }, { count: enProceso }] = await Promise.all([
    supabase.rpc("mi_pase_proveedor", { p_condominio: condominioId }),
    supabase.from("incidencias").select("id", { count: "exact", head: true }).eq("proveedor_id", user.id).eq("condominio_id", condominioId).eq("estado", "asignada"),
    supabase.from("incidencias").select("id", { count: "exact", head: true }).eq("proveedor_id", user.id).eq("condominio_id", condominioId).eq("estado", "en_proceso"),
  ]);
  const pase = ((pases as Pase[] | null) ?? [])[0];
  const suspendido = pase?.estado === "suspendido";
  const pendiente = pase?.estado === "pendiente";

  return (
    <>
      <h1 className="sr-only">Inicio</h1>

      <Tarjeta titulo="Tu pase de acceso">
        {pase ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {suspendido ? (
                <Etiqueta tono="rojo">Acceso suspendido</Etiqueta>
              ) : pendiente ? (
                <Etiqueta tono="ambar">Por aprobar</Etiqueta>
              ) : pase.dentro_desde ? (
                <Etiqueta tono="azul">Dentro del condominio</Etiqueta>
              ) : (
                <Etiqueta tono={permitidoAhora(pase) ? "verde" : "gris"}>{permitidoAhora(pase) ? "Puedes entrar ahora" : "Fuera de horario"}</Etiqueta>
              )}
            </div>
            {suspendido ? (
              <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">La administración suspendió tu acceso. Comunícate con ella.</p>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-navy bg-white p-4 text-tinta-fija">
                <QR valor={pase.codigo} tamano={200} />
                <p className="font-mono text-xl font-extrabold tracking-widest">{pase.codigo}</p>
                <p className="text-center text-sm font-semibold">
                  {pase.dentro_desde ? "Muestra este QR en la caseta para registrar tu salida." : "Muestra este QR en la caseta para registrar tu entrada."}
                </p>
              </div>
            )}
            <p className="text-sm">
              <strong>{pase.nombre}</strong>
              {pase.empresa ? ` · ${pase.empresa}` : ""}
              {pase.servicio ? ` · ${pase.servicio}` : ""}
            </p>
            <p className="text-sm text-mute">
              {resumenHorario(pase)} · {pase.unidades.length ? `unidades ${pase.unidades.join(", ")}` : "áreas comunes o todas"}
            </p>
            {pase.dentro_desde && <p className="text-sm text-mute">Entrada registrada: {HORA.format(new Date(pase.dentro_desde))}.</p>}
          </div>
        ) : (
          <p className="text-mute">La administración aún no te asigna un QR de acceso. Pídeselo para registrar tu entrada y salida en la caseta.</p>
        )}
      </Tarjeta>

      <Tarjeta titulo="Tus órdenes">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line bg-bg p-3">
            <p className="text-3xl font-extrabold">{asignadas ?? 0}</p>
            <p className="text-sm text-mute">Por aceptar</p>
          </div>
          <div className="rounded-xl border border-line bg-bg p-3">
            <p className="text-3xl font-extrabold">{enProceso ?? 0}</p>
            <p className="text-sm text-mute">En proceso</p>
          </div>
        </div>
        <Link href="/proveedor/ordenes" className="mt-3 flex min-h-12 w-full items-center justify-center rounded-lg border border-navy bg-green font-extrabold text-tinta-fija touch-manipulation active:brightness-95">
          Ver órdenes y subir evidencia
        </Link>
      </Tarjeta>
    </>
  );
}
