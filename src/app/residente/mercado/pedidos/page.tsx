import { contextoRol } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { ENTREGA, ESTADO_PEDIDO, FORMA_PAGO, MOTIVOS_REPORTE } from "@/lib/mercado";
import { campo, Etiqueta } from "@/app/admin/ui";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { cambiarEstadoPedido, reportarMercado } from "../../mercado-acciones";
import { Tarjeta } from "../../tarjeta";
import { Regreso } from "../../regreso";

const RUTA = "/residente/mercado/pedidos";

type Pedido = {
  id: string;
  folio: number;
  vendedor_id: string;
  entrega: string;
  hora: string;
  forma_pago: string;
  notas: string;
  total: number;
  estado: string;
  pagado: boolean;
  cancelado_por: string | null;
  motivo_cancelacion: string;
  creado_en: string;
  mercado_partidas: { nombre: string; precio: number; cantidad: number }[];
};

export default async function MisPedidos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const { data } = await supabase
    .from("mercado_pedidos")
    .select("id, folio, vendedor_id, entrega, hora, forma_pago, notas, total, estado, pagado, cancelado_por, motivo_cancelacion, creado_en, mercado_partidas(nombre, precio, cantidad)")
    .eq("comprador_id", user.id)
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false })
    .limit(30);
  const pedidos = (data ?? []) as Pedido[];
  const ids = [...new Set(pedidos.map((p) => p.vendedor_id))];
  // Un vendedor dado de baja o en pausa ya no se ve; el pedido conserva su historial.
  const { data: vendedores } = ids.length
    ? await supabase.from("mercado_vendedores").select("id, negocio, unidad, datos_transferencia").in("id", ids)
    : { data: [] };
  const vendedor = new Map((vendedores ?? []).map((v) => [v.id as string, v]));

  return (
    <>
      <Regreso href="/residente/mercado">Mercado vecinal</Regreso>
      <h1 className="text-2xl">Mis pedidos</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      {!pedidos.length && (
        <Tarjeta>
          <p className="text-mute">Aún no has pedido nada en el Mercado vecinal.</p>
        </Tarjeta>
      )}
      {pedidos.map((p) => {
        const v = vendedor.get(p.vendedor_id);
        const e = ESTADO_PEDIDO[p.estado] ?? { etiqueta: p.estado, tono: "gris" };
        return (
          <Tarjeta key={p.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-extrabold [overflow-wrap:anywhere]">{v?.negocio ?? "Vendedor"}</p>
                <p className="text-xs text-mute">
                  Pedido #{p.folio} · {fechaHora(p.creado_en)}
                  {v?.unidad ? ` · unidad ${v.unidad}` : ""}
                </p>
              </div>
              <Etiqueta tono={e.tono}>{e.etiqueta}</Etiqueta>
            </div>
            <ul className="mt-2 text-sm">
              {p.mercado_partidas.map((x, i) => (
                <li key={i}>
                  {x.cantidad} × {x.nombre} · {mxn(Number(x.precio) * x.cantidad)}
                </li>
              ))}
            </ul>
            <p className="mt-1 font-extrabold">Total: {mxn(Number(p.total))}</p>
            <p className="text-sm text-mute">
              {ENTREGA[p.entrega]}
              {p.hora ? ` · ${p.hora}` : ""} · {FORMA_PAGO[p.forma_pago]}
              {p.pagado ? " · el vendedor lo marcó pagado" : ""}
            </p>
            {p.forma_pago === "transferencia" && p.estado !== "cancelado" && !p.pagado && v?.datos_transferencia && (
              <p className="mt-2 whitespace-pre-line rounded-lg bg-track p-3 text-sm [overflow-wrap:anywhere]">
                <span className="font-semibold">Datos para transferir:</span> {v.datos_transferencia}
              </p>
            )}
            {p.estado === "cancelado" && (
              <p className="mt-1 text-sm">
                Lo canceló {p.cancelado_por === "comprador" ? "tú" : p.cancelado_por === "vendedor" ? "el vendedor" : "la administración"}
                {p.motivo_cancelacion ? `: ${p.motivo_cancelacion}` : "."}
              </p>
            )}
            {p.estado === "nuevo" && (
              <form action={cambiarEstadoPedido.bind(null, p.id, "cancelado", RUTA)} className="mt-3">
                <BotonConfirmar mensaje="¿Cancelar este pedido?" className="min-h-11 w-full rounded-lg border border-line px-3 text-sm font-semibold text-red">
                  Cancelar pedido
                </BotonConfirmar>
              </form>
            )}
            <details className="mt-3">
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">Reportar un problema</summary>
              <form action={reportarMercado} className="mt-2 space-y-2">
                <input type="hidden" name="vendedor_id" value={p.vendedor_id} />
                <input type="hidden" name="pedido_id" value={p.id} />
                <label className="block text-sm font-semibold">
                  Motivo
                  <select name="motivo" required className={campo}>
                    {Object.entries(MOTIVOS_REPORTE).map(([k, t]) => (
                      <option key={k} value={k}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  ¿Qué pasó?
                  <textarea name="detalle" required minLength={5} maxLength={500} rows={3} className={`${campo} py-2`} />
                </label>
                <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold" pendiente="Enviando…">
                  Enviar a la administración
                </BotonEnvio>
              </form>
            </details>
          </Tarjeta>
        );
      })}
    </>
  );
}
