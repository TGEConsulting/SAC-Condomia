import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { permitidoAhora, resumenHorario } from "@/lib/proveedores";
import { Etiqueta } from "@/app/admin/ui";
import { BotonEnvio, BuscadorTabla } from "@/app/admin/componentes";
import { FotoInput } from "@/app/foto-input";
import { entradaProveedor } from "../proveedores-acciones";
import { Regreso } from "../regreso";

export const metadata = { title: "Proveedores · Vigilancia" };

export default async function ProveedoresVigilante({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const { data } = await supabase.from("proveedores_autorizados").select("*").eq("condominio_id", condominioId).neq("estado", "suspendido").order("nombre");
  const lista = data ?? [];

  return (
    <>
      <Regreso />
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl">Proveedores</h1>
        <Link href="/vigilante/proveedores/nuevo" className="flex min-h-11 items-center rounded-lg border border-navy bg-orange px-4 font-extrabold text-tinta-fija">
          Dar de alta
        </Link>
      </div>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      <p className="text-sm text-mute">Telmex, CFE, gas, agua, internet y otras compañías de servicios que van a una casa no se dan de alta aquí: regístralos en <Link href="/vigilante/paquetes" className="font-semibold underline">Entregas / Servicios</Link>.</p>
      <BuscadorTabla tabla="lista-prov-vig" placeholder="Buscar nombre, empresa o servicio…" />
      <ul id="lista-prov-vig" className="space-y-3">
        {lista.length === 0 && <li className="rounded-xl border border-line bg-surface p-5 text-center text-mute">Aún no hay proveedores. Da de alta al primero.</li>}
        {lista.map((p) => {
          const ahora = permitidoAhora(p);
          const pendiente = p.estado === "pendiente";
          return (
            <li key={p.id} data-fila className="space-y-2 rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 break-words">
                  <p className="font-extrabold">{p.nombre}</p>
                  <p className="text-sm text-mute">
                    {[p.empresa, p.servicio].filter(Boolean).join(" · ") || "Sin empresa"}
                  </p>
                </div>
                {pendiente ? <Etiqueta tono="ambar">Por aprobar</Etiqueta> : <Etiqueta tono={ahora ? "verde" : "gris"}>{ahora ? "Puede entrar" : "Fuera de horario"}</Etiqueta>}
              </div>
              <p className="text-xs text-mute">
                {resumenHorario(p)} · {p.unidades.length ? `unidades ${p.unidades.join(", ")}` : "áreas comunes o todas"}
              </p>
              {pendiente ? (
                <p className="text-xs">Pendiente de aprobación del administrador. Para dejarlo pasar usa <Link href="/vigilante/sin-qr" className="underline">Visita sin QR</Link> y confirma con el residente.</p>
              ) : (
                <form action={entradaProveedor.bind(null, p.id)} className="space-y-2">
                  {p.unidades.length > 0 ? (
                    <select name="unidad" required defaultValue={p.unidades[0]} aria-label="Unidad" className="min-h-11 w-full rounded-lg border border-line bg-bg px-3">
                      {p.unidades.map((u: string) => (
                        <option key={u} value={u}>
                          Unidad {u}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <label className="block text-sm font-semibold">
                      Unidad o área
                      <input name="unidad" required defaultValue="Áreas comunes" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 font-normal" />
                    </label>
                  )}
                  {!ahora && (
                    <label className="flex min-h-11 items-center gap-3 rounded-lg bg-amber-soft p-2 text-sm font-semibold text-amber">
                      {/* Obligatoria fuera de horario: el servidor rechazaría la entrada y se perdería la foto de la placa. */}
                      <input type="checkbox" name="excepcion" required className="size-6 shrink-0 accent-[#8cc56f]" />
                      Fuera de horario. Excepción: ya confirmé con el residente o la administración que puede entrar ahora.
                    </label>
                  )}
                  <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa (opcional)" />
                  <BotonEnvio className="min-h-12 w-full touch-manipulation rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Registrando…">
                    Registrar entrada<span className="sr-only"> de {p.nombre}</span>
                  </BotonEnvio>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
