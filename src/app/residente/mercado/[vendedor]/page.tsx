import { notFound } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { ENTREGA, FORMA_PAGO, puedePublicar } from "@/lib/mercado";
import { campo } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { hacerPedido } from "../../mercado-acciones";
import { Tarjeta } from "../../tarjeta";
import { Regreso } from "../../regreso";

export default async function PedirAVendedor({ params, searchParams }: { params: Promise<{ vendedor: string }>; searchParams: Promise<{ error?: string }> }) {
  const { vendedor: id } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const { data: v } = await supabase
    .from("mercado_vendedores")
    .select("id, user_id, negocio, horario, unidad, estado, exento_suscripcion, suscripcion_estado, acepta_efectivo, datos_transferencia")
    .eq("id", id)
    .eq("condominio_id", condominioId)
    .maybeSingle();
  if (!v || !puedePublicar(v)) notFound();
  const { data: productos } = await supabase
    .from("mercado_productos")
    .select("id, nombre, precio")
    .eq("vendedor_id", v.id)
    .eq("disponible", true)
    .eq("oculto_por_admin", false)
    .order("nombre");
  const propio = v.user_id === user.id;
  const pagos = Object.entries(FORMA_PAGO).filter(([k]) => (k === "efectivo" ? v.acepta_efectivo : !!v.datos_transferencia));

  return (
    <>
      <Regreso href="/residente/mercado">Mercado vecinal</Regreso>
      <Tarjeta titulo={`Pedido a ${v.negocio}`} principal>
        <p className="text-xs text-mute">
          {v.unidad ? `Unidad ${v.unidad}` : ""}
          {v.horario ? ` · ${v.horario}` : ""}
        </p>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
        {propio ? (
          <p className="mt-3 text-mute">Esta es tu tienda. Los pedidos que recibas aparecen en «Vender en el mercado».</p>
        ) : !productos?.length ? (
          <p className="mt-3 text-mute">Este vecino no tiene productos disponibles por ahora.</p>
        ) : (
          <form action={hacerPedido.bind(null, v.id)} className="mt-3 space-y-4">
            <fieldset className="space-y-2">
              <legend className="mb-1 font-extrabold">¿Qué quieres?</legend>
              {productos.map((p) => (
                <label key={p.id} className="flex min-h-11 items-center gap-3 border-b border-line pb-2">
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {p.nombre} <span className="text-sm text-mute">· {mxn(Number(p.precio))}</span>
                  </span>
                  <input name={`cant_${p.id}`} type="number" inputMode="numeric" min={0} max={50} defaultValue={0} aria-label={`Cantidad de ${p.nombre}`} className="min-h-11 w-20 border-2 border-navy bg-bg px-2 text-center" />
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend className="mb-1 font-extrabold">¿Cómo lo recibes?</legend>
              {Object.entries(ENTREGA).map(([k, t], i) => (
                <label key={k} className="flex min-h-11 items-center gap-3">
                  <input type="radio" name="entrega" value={k} defaultChecked={i === 0} required className="size-5 accent-green" />
                  {t}
                </label>
              ))}
            </fieldset>
            <label className="block text-sm font-semibold">
              ¿A qué hora?
              <input name="hora" maxLength={60} placeholder="Hoy 7 pm" className={campo} />
            </label>
            <fieldset>
              <legend className="mb-1 font-extrabold">¿Cómo pagas?</legend>
              {pagos.map(([k, t], i) => (
                <label key={k} className="flex min-h-11 items-center gap-3">
                  <input type="radio" name="forma_pago" value={k} defaultChecked={i === 0} required className="size-5 accent-green" />
                  {t}
                </label>
              ))}
              {!!v.datos_transferencia && (
                <p className="mt-1 whitespace-pre-line rounded-lg bg-track p-3 text-sm [overflow-wrap:anywhere]">
                  <span className="font-semibold">Datos para transferir:</span> {v.datos_transferencia}
                </p>
              )}
              <p className="mt-1 text-xs text-mute">Le pagas directo al vecino. La app no cobra ni guarda ese dinero.</p>
            </fieldset>
            <label className="block text-sm font-semibold">
              Notas para el vendedor (opcional)
              <textarea name="notas" rows={2} maxLength={300} className={`${campo} py-2`} />
            </label>
            <BotonEnvio className="flex min-h-11 w-full items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija" pendiente="Enviando…">
              Enviar pedido
            </BotonEnvio>
          </form>
        )}
      </Tarjeta>
    </>
  );
}
