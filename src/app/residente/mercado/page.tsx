import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { urlsFirmadas } from "@/lib/fotos";
import { mxn } from "@/lib/finanzas";
import { CATEGORIAS_MERCADO, puedePublicar } from "@/lib/mercado";
import { ImagenAmpliable } from "@/components/ImagenAmpliable";
import { Tarjeta } from "../tarjeta";
import { Regreso } from "../regreso";

const ANCLA = "inline-flex min-h-11 touch-manipulation items-center rounded-lg border border-mute bg-surface px-3 text-sm font-extrabold active:bg-track";

type Producto = { id: string; vendedor_id: string; nombre: string; descripcion: string; precio: number; categoria: string; alergenos: string; foto_ruta: string | null; disponible: boolean };

export default async function Mercado({ searchParams }: { searchParams: Promise<{ c?: string; error?: string }> }) {
  const { c, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const categoria = c && c in CATEGORIAS_MERCADO ? c : "";
  const [{ data: vendedores }, { data: productos }] = await Promise.all([
    supabase
      .from("mercado_vendedores")
      .select("id, user_id, negocio, descripcion, horario, unidad, estado, exento_suscripcion, suscripcion_estado")
      .eq("condominio_id", condominioId)
      .eq("estado", "aprobado")
      .order("negocio"),
    supabase
      .from("mercado_productos")
      .select("id, vendedor_id, nombre, descripcion, precio, categoria, alergenos, foto_ruta, disponible")
      .eq("condominio_id", condominioId)
      .eq("oculto_por_admin", false)
      .order("nombre"),
  ]);
  const abiertos = (vendedores ?? []).filter((v) => puedePublicar(v) && v.user_id !== user.id);
  const lista = ((productos ?? []) as Producto[]).filter((p) => !categoria || p.categoria === categoria);
  const fotos = await urlsFirmadas(supabase, lista.map((p) => p.foto_ruta));

  return (
    <>
      <Regreso href="/residente/comunidad">Comunidad</Regreso>
      <Tarjeta titulo="Mercado vecinal" principal>
        <p className="text-sm">Compra a tus vecinos sin salir del condominio. Pagas directo al vendedor, en efectivo o por transferencia: la app no cobra ni guarda ese dinero.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/residente/mercado/pedidos" className={ANCLA}>Mis pedidos</Link>
          <Link href="/residente/mercado/vender" className={ANCLA}>Vender en el mercado</Link>
        </div>
      </Tarjeta>
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}

      <nav aria-label="Categorías" className="flex flex-wrap gap-2">
        <Link href="/residente/mercado" aria-current={!categoria ? "page" : undefined} className={`${ANCLA} ${!categoria ? "bg-green text-tinta-fija" : ""}`}>Todo</Link>
        {Object.entries(CATEGORIAS_MERCADO).map(([k, v]) => (
          <Link key={k} href={`/residente/mercado?c=${k}`} aria-current={categoria === k ? "page" : undefined} className={`${ANCLA} ${categoria === k ? "bg-green text-tinta-fija" : ""}`}>
            {v}
          </Link>
        ))}
      </nav>

      {!abiertos.length ? (
        <Tarjeta>
          <p className="text-mute">Aún no hay vecinos vendiendo. ¿Haces algo rico o útil? Pide abrir tu tienda en «Vender en el mercado».</p>
        </Tarjeta>
      ) : (
        abiertos.map((v) => {
          const suyos = lista.filter((p) => p.vendedor_id === v.id);
          if (categoria && !suyos.length) return null;
          return (
            <Tarjeta key={v.id} titulo={v.negocio}>
              <p className="text-xs text-mute">
                {v.unidad ? `Unidad ${v.unidad}` : ""}
                {v.horario ? ` · ${v.horario}` : ""}
              </p>
              {v.descripcion && <p className="mt-1 text-sm [overflow-wrap:anywhere]">{v.descripcion}</p>}
              {suyos.length ? (
                <ul className="mt-3 space-y-3">
                  {suyos.map((p) => (
                    <li key={p.id} className="flex gap-3 border-b border-line pb-3">
                      {p.foto_ruta && fotos.get(p.foto_ruta) && <ImagenAmpliable url={fotos.get(p.foto_ruta)!} alt={p.nombre} className="size-16 shrink-0 overflow-hidden rounded" />}
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold [overflow-wrap:anywhere]">
                          {p.nombre} <span className="font-semibold">· {mxn(Number(p.precio))}</span>
                        </p>
                        <p className="text-xs text-mute">
                          {CATEGORIAS_MERCADO[p.categoria] ?? p.categoria}
                          {!p.disponible ? " · Agotado por hoy" : ""}
                        </p>
                        {p.descripcion && <p className="text-sm [overflow-wrap:anywhere]">{p.descripcion}</p>}
                        {p.alergenos && <p className="text-xs [overflow-wrap:anywhere]"><span className="font-semibold">Ingredientes y alérgenos:</span> {p.alergenos}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-mute">Este vecino aún no publica productos.</p>
              )}
              {suyos.some((p) => p.disponible) && (
                <Link href={`/residente/mercado/${v.id}`} className="mt-3 flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">
                  Hacer un pedido
                </Link>
              )}
            </Tarjeta>
          );
        })
      )}
    </>
  );
}
