import { contextoAdmin } from "@/lib/contexto";
import { permitidoAhora, resumenHorario } from "@/lib/proveedores";
import { CamposProveedor } from "../../proveedores-campos";
import { actualizarProveedor, cambiarEstadoProveedor, crearProveedor, eliminarProveedor } from "../proveedores-acciones";
import { BotonConfirmar, BotonEnvio, BuscadorTabla } from "../componentes";
import { Aviso, botonPrimario, Etiqueta, Titulo } from "../ui";

const ESTADO: Record<string, [string, string]> = { pendiente: ["Por aprobar", "ambar"], autorizado: ["Autorizado", "verde"], suspendido: ["Suspendido", "rojo"] };

export default async function Proveedores({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("proveedores_autorizados").select("*").eq("condominio_id", condominioId).order("nombre");
  const lista = [...(data ?? [])].sort((a, b) => (a.estado === "pendiente" ? -1 : 0) - (b.estado === "pendiente" ? -1 : 0));
  const pendientes = lista.filter((p) => p.estado === "pendiente").length;

  return (
    <>
      <Titulo>Proveedores autorizados</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Catálogo de proveedores que pueden entrar al condominio, con sus días, horario y unidades. El vigilante lo consulta en la caseta y registra la entrada con un toque; si llega alguien nuevo, el vigilante lo da de alta y queda <strong>por aprobar</strong> hasta que tú lo autorices.
      </p>
      {pendientes > 0 && <p className="mb-4 rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">{pendientes} proveedor(es) dados de alta por vigilancia esperan tu aprobación.</p>}

      <details className="mb-6 border-2 border-navy bg-surface" open={lista.length === 0}>
        <summary className="flex min-h-11 cursor-pointer items-center px-4 font-extrabold">Dar de alta un proveedor</summary>
        <form action={crearProveedor} className="space-y-3 border-t border-line p-4">
          <CamposProveedor />
          <BotonEnvio className={botonPrimario} pendiente="Guardando…">
            Autorizar proveedor
          </BotonEnvio>
        </form>
      </details>

      <BuscadorTabla tabla="lista-proveedores" placeholder="Buscar por nombre, empresa o servicio…" />
      <ul id="lista-proveedores" className="space-y-3">
        {lista.length === 0 && <li className="border-2 border-navy bg-surface p-6 text-center text-mute">Aún no hay proveedores. Da de alta al primero.</li>}
        {lista.map((p) => {
          const [etiqueta, tono] = ESTADO[p.estado];
          return (
            <li key={p.id} data-fila className="border-2 border-navy bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-extrabold">
                    {p.nombre} <span className="font-semibold text-mute">{p.empresa ? `· ${p.empresa}` : ""}</span>
                  </p>
                  <p className="text-sm text-mute">
                    {p.servicio ?? "Sin servicio indicado"} · {resumenHorario(p)}
                    {p.unidades.length ? ` · unidades ${p.unidades.join(", ")}` : " · áreas comunes o todas"}
                  </p>
                  {(p.telefono || p.identificacion) && (
                    <p className="text-sm text-mute">
                      {p.telefono ? `Tel. ${p.telefono}` : ""}
                      {p.telefono && p.identificacion ? " · " : ""}
                      {p.identificacion ? `ID ${p.identificacion}` : ""}
                    </p>
                  )}
                  {p.notas && <p className="mt-1 text-sm">«{p.notas}»</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Etiqueta tono={tono}>{etiqueta}</Etiqueta>
                  {p.estado === "autorizado" && <Etiqueta tono={permitidoAhora(p) ? "verde" : "gris"}>{permitidoAhora(p) ? "Puede entrar ahora" : "Fuera de horario"}</Etiqueta>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {p.estado !== "autorizado" && (
                  <form action={cambiarEstadoProveedor.bind(null, p.id, "autorizado")}>
                    <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-[#132c4b]" pendiente="…">
                      {p.estado === "pendiente" ? "Aprobar" : "Reactivar"}
                    </BotonEnvio>
                  </form>
                )}
                {p.estado === "autorizado" && (
                  <form action={cambiarEstadoProveedor.bind(null, p.id, "suspendido")}>
                    <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold" mensaje={`¿Suspender a ${p.nombre}? Ya no podrá entrar.`}>
                      Suspender
                    </BotonConfirmar>
                  </form>
                )}
                <form action={eliminarProveedor.bind(null, p.id)}>
                  <BotonConfirmar className="min-h-11 rounded-lg border border-line px-3 font-semibold text-red" mensaje={`¿Eliminar a ${p.nombre} del catálogo?`}>
                    Eliminar
                  </BotonConfirmar>
                </form>
              </div>
              <details className="mt-2">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold underline">Editar</summary>
                <form action={actualizarProveedor.bind(null, p.id)} className="space-y-3 pt-2">
                  <CamposProveedor v={p} />
                  <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-[#132c4b]" pendiente="Guardando…">
                    Guardar cambios
                  </BotonEnvio>
                </form>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
