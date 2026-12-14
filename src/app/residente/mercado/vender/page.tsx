import { contextoRol } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { urlsFirmadas } from "@/lib/fotos";
import { CATEGORIAS_MERCADO, ENTREGA, ESTADO_PEDIDO, ESTADO_VENDEDOR, FORMA_PAGO, puedePublicar, REGLAS_MERCADO, SIGUIENTE_PASO } from "@/lib/mercado";
import { ETIQUETA_SUSCRIPCION_VENDEDOR } from "@/lib/mercado-suscripcion";
import { centavosConIva, suscripcionesConfiguradas } from "@/lib/suscripciones";
import { campo, Etiqueta } from "@/app/admin/ui";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import {
  alternarDisponible,
  cambiarEstadoPedido,
  cancelarSuscripcionMercado,
  eliminarProducto,
  guardarProducto,
  guardarTienda,
  marcarPagado,
  portalMercado,
  solicitarVendedor,
  suscribirseMercado,
} from "../../mercado-acciones";
import { Tarjeta } from "../../tarjeta";
import { Regreso } from "../../regreso";

const RUTA = "/residente/mercado/vender";
const BOTON = "flex min-h-11 w-full items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija";
const BOTON_2 = "min-h-11 rounded-lg border border-line px-3 text-sm font-semibold";

type Vendedor = {
  id: string;
  negocio: string;
  descripcion: string;
  horario: string;
  datos_transferencia: string;
  acepta_efectivo: boolean;
  estado: string;
  motivo_estado: string;
  exento_suscripcion: boolean;
  suscripcion_estado: string;
  suscripcion_monto: number | null;
  periodo_fin: string | null;
  cancelar_al_final: boolean;
  stripe_subscription_id: string | null;
};
type Producto = { id: string; nombre: string; descripcion: string; precio: number; categoria: string; alergenos: string; foto_ruta: string | null; disponible: boolean; oculto_por_admin: boolean; motivo_oculto: string };
type Pedido = {
  id: string;
  folio: number;
  unidad_comprador: string | null;
  entrega: string;
  hora: string;
  forma_pago: string;
  notas: string;
  total: number;
  estado: string;
  pagado: boolean;
  creado_en: string;
  mercado_partidas: { nombre: string; precio: number; cantidad: number }[];
};

function DatosTienda({ v }: { v?: Vendedor }) {
  return (
    <>
      <label className="block text-sm font-semibold">
        Nombre de tu negocio
        <input name="negocio" required minLength={2} maxLength={80} defaultValue={v?.negocio} placeholder="Pasteles de la 12" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        ¿Qué vendes?
        <textarea name="descripcion" maxLength={500} rows={2} defaultValue={v?.descripcion} className={`${campo} py-2`} />
      </label>
      <label className="block text-sm font-semibold">
        Horario
        <input name="horario" maxLength={120} defaultValue={v?.horario} placeholder="Lunes a sábado, 9 am a 7 pm" className={campo} />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input type="checkbox" name="acepta_efectivo" defaultChecked={v?.acepta_efectivo ?? true} className="size-5 accent-green" />
        Acepto efectivo al entregar
      </label>
      <label className="block text-sm font-semibold">
        Datos para transferencia (opcional: banco, titular y CLABE). Los ven tus vecinos al pedirte.
        <textarea name="datos_transferencia" maxLength={300} rows={2} defaultValue={v?.datos_transferencia} className={`${campo} py-2`} />
      </label>
    </>
  );
}

function FormProducto({ p }: { p?: Producto }) {
  return (
    <form action={guardarProducto.bind(null, p?.id ?? null)} className="space-y-3">
      <label className="block text-sm font-semibold">
        Nombre
        <input name="nombre" required minLength={2} maxLength={80} defaultValue={p?.nombre} className={campo} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold">
          Precio (MXN)
          <input name="precio" type="number" inputMode="decimal" min={0.01} max={100000} step="0.01" required defaultValue={p?.precio} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Categoría
          <select name="categoria" defaultValue={p?.categoria ?? "comida"} className={campo}>
            {Object.entries(CATEGORIAS_MERCADO).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold">
        Descripción
        <textarea name="descripcion" maxLength={500} rows={2} defaultValue={p?.descripcion} className={`${campo} py-2`} />
      </label>
      <label className="block text-sm font-semibold">
        Ingredientes y alérgenos (si es comida)
        <input name="alergenos" maxLength={300} defaultValue={p?.alergenos} placeholder="Trigo, huevo, leche, nuez" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Foto {p?.foto_ruta ? "(nueva, para reemplazar la actual)" : "(opcional)"} · PNG, JPG o WebP, máx. 5 MB
        <input name="foto" type="file" accept="image/png,image/jpeg,image/webp" className={campo} />
      </label>
      <BotonEnvio className={BOTON} pendiente="Guardando…">
        {p ? "Guardar cambios" : "Publicar producto"}
      </BotonEnvio>
    </form>
  );
}

export default async function Vender({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoRol(["residente"]);
  const [{ data: vend }, { data: config }] = await Promise.all([
    supabase
      .from("mercado_vendedores")
      .select("id, negocio, descripcion, horario, datos_transferencia, acepta_efectivo, estado, motivo_estado, exento_suscripcion, suscripcion_estado, suscripcion_monto, periodo_fin, cancelar_al_final, stripe_subscription_id")
      .eq("condominio_id", condominioId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("mercado_config").select("precio_mensual").maybeSingle(),
  ]);
  const v = vend as Vendedor | null;
  const precio = config?.precio_mensual != null && Number(config.precio_mensual) > 0 ? Number(config.precio_mensual) : null;

  const avisos = (
    <>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
    </>
  );

  // Aún no vende (o su solicitud no se aprobó): formulario para pedir abrir su tienda.
  if (!v || v.estado === "rechazado") {
    return (
      <>
        <Regreso href="/residente/mercado">Mercado vecinal</Regreso>
        {avisos}
        <Tarjeta titulo="Vender en el mercado" principal>
          {v?.estado === "rechazado" && (
            <p className="mb-3 rounded-lg bg-amber-soft p-3 text-sm">
              La administración no aprobó tu solicitud anterior{v.motivo_estado ? `: ${v.motivo_estado}` : "."} Puedes corregir tus datos y pedirlo de nuevo.
            </p>
          )}
          <p className="text-sm">
            Abre tu tienda para vender a tus vecinos dentro del condominio. La administración revisa tu solicitud. Tus vecinos te pagan directo a ti.
          </p>
          <p className="mt-2 text-sm">
            Para publicar pagas una suscripción mensual a SAC Condomia:{" "}
            <span className="font-extrabold">{precio === null ? "precio por definir" : `${mxn(precio)} al mes + IVA`}</span>. La pagas cuando la administración te apruebe.
          </p>
          <form action={solicitarVendedor} className="mt-4 space-y-3">
            <DatosTienda v={v ?? undefined} />
            <details className="border-2 border-navy p-3">
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-extrabold">Reglas del mercado</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {REGLAS_MERCADO.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ol>
            </details>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="acepto_reglas" required className="size-5 accent-green" />
              Leí y acepto las reglas del mercado
            </label>
            <BotonEnvio className={BOTON} pendiente="Enviando…">
              Pedir abrir mi tienda
            </BotonEnvio>
          </form>
        </Tarjeta>
      </>
    );
  }

  const publica = puedePublicar(v);
  const [{ data: prods }, { data: peds }] = await Promise.all([
    supabase.from("mercado_productos").select("id, nombre, descripcion, precio, categoria, alergenos, foto_ruta, disponible, oculto_por_admin, motivo_oculto").eq("vendedor_id", v.id).order("nombre"),
    supabase
      .from("mercado_pedidos")
      .select("id, folio, unidad_comprador, entrega, hora, forma_pago, notas, total, estado, pagado, creado_en, mercado_partidas(nombre, precio, cantidad)")
      .eq("vendedor_id", v.id)
      .order("creado_en", { ascending: false })
      .limit(40),
  ]);
  const productos = (prods ?? []) as Producto[];
  const pedidos = (peds ?? []) as Pedido[];
  const abiertos = pedidos.filter((p) => ["nuevo", "aceptado", "listo"].includes(p.estado));
  const cerrados = pedidos.filter((p) => !["nuevo", "aceptado", "listo"].includes(p.estado));
  const fotos = await urlsFirmadas(supabase, productos.map((p) => p.foto_ruta));
  const ev = ESTADO_VENDEDOR[v.estado] ?? { etiqueta: v.estado, tono: "gris" };
  const vivaSuscripcion = !!v.stripe_subscription_id && ["active", "trialing", "past_due", "unpaid", "paused"].includes(v.suscripcion_estado);

  const tarjetaPedido = (p: Pedido) => {
    const e = ESTADO_PEDIDO[p.estado] ?? { etiqueta: p.estado, tono: "gris" };
    const paso = SIGUIENTE_PASO[p.estado];
    return (
      <li key={p.id} className="border-b border-line pb-3">
        <div className="flex items-start justify-between gap-2">
          <p className="font-extrabold">
            #{p.folio} · unidad {p.unidad_comprador ?? "?"}
          </p>
          <Etiqueta tono={e.tono}>{e.etiqueta}</Etiqueta>
        </div>
        <p className="text-xs text-mute">{fechaHora(p.creado_en)}</p>
        <ul className="mt-1 text-sm">
          {p.mercado_partidas.map((x, i) => (
            <li key={i}>
              {x.cantidad} × {x.nombre}
            </li>
          ))}
        </ul>
        <p className="text-sm">
          <span className="font-extrabold">{mxn(Number(p.total))}</span> · {FORMA_PAGO[p.forma_pago]} · {ENTREGA[p.entrega]}
          {p.hora ? ` · ${p.hora}` : ""}
        </p>
        {p.notas && <p className="text-sm [overflow-wrap:anywhere]">Notas: {p.notas}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {paso && (
            <form action={cambiarEstadoPedido.bind(null, p.id, paso.estado, RUTA)}>
              <BotonEnvio className="min-h-11 border-2 border-navy bg-green px-3 text-sm font-extrabold text-tinta-fija" pendiente="Un momento…">
                {paso.etiqueta}
              </BotonEnvio>
            </form>
          )}
          {p.estado !== "cancelado" && (
            <form action={marcarPagado.bind(null, p.id, !p.pagado)}>
              <BotonEnvio className={BOTON_2} pendiente="Guardando…">
                {p.pagado ? "Pagado ✓ (deshacer)" : "Marcar pagado"}
              </BotonEnvio>
            </form>
          )}
        </div>
        {paso && (
          <details className="mt-2">
            <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold text-red">Cancelar pedido</summary>
            <form action={cambiarEstadoPedido.bind(null, p.id, "cancelado", RUTA)} className="mt-2 space-y-2">
              <input name="motivo" maxLength={300} placeholder="Motivo (lo ve tu vecino)" className={campo} />
              <BotonConfirmar mensaje="¿Cancelar este pedido? Le avisamos a tu vecino." className={`${BOTON_2} text-red`}>
                Confirmar cancelación
              </BotonConfirmar>
            </form>
          </details>
        )}
      </li>
    );
  };

  return (
    <>
      <Regreso href="/residente/mercado">Mercado vecinal</Regreso>
      {avisos}
      <Tarjeta titulo={v.negocio} principal>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta tono={ev.tono}>{ev.etiqueta}</Etiqueta>
          {publica ? <Etiqueta tono="verde">Tus productos se ven</Etiqueta> : <Etiqueta tono="gris">Tus productos no se ven</Etiqueta>}
        </div>
        {v.estado === "solicitud" && <p className="mt-2 text-sm">La administración está revisando tu solicitud. Te avisamos cuando la apruebe.</p>}
        {(v.estado === "pausado" || v.estado === "baja") && (
          <p className="mt-2 text-sm">
            La administración {v.estado === "pausado" ? "puso tu tienda en pausa" : "dio de baja tu tienda"}
            {v.motivo_estado ? `: ${v.motivo_estado}` : "."} Si tienes dudas, búscala.
          </p>
        )}
      </Tarjeta>

      {(v.estado === "aprobado" || v.estado === "pausado") && (
        <Tarjeta titulo="Suscripción para publicar">
          {v.exento_suscripcion ? (
            <p className="text-sm">Tu tienda tiene cortesía: publicas sin pagar suscripción.</p>
          ) : (
            <>
              <p className="text-sm">
                Estado: <span className="font-extrabold">{ETIQUETA_SUSCRIPCION_VENDEDOR[v.suscripcion_estado] ?? v.suscripcion_estado}</span>
                {v.suscripcion_monto ? ` · ${mxn(Number(v.suscripcion_monto))} al mes, IVA incluido` : ""}
              </p>
              {v.periodo_fin && vivaSuscripcion && (
                <p className="text-sm">
                  {v.cancelar_al_final ? "Termina el" : "Se renueva el"} {fechaCorta(v.periodo_fin)}
                </p>
              )}
              {!vivaSuscripcion && (
                <>
                  <p className="mt-2 text-sm">
                    Precio: <span className="font-extrabold">{precio === null ? "por definir" : `${mxn(precio)} al mes + IVA (${mxn(centavosConIva(precio) / 100)} en total)`}</span>
                  </p>
                  {precio !== null && suscripcionesConfiguradas() && v.estado === "aprobado" ? (
                    <form action={suscribirseMercado} className="mt-3">
                      <BotonEnvio className={BOTON} pendiente="Abriendo el pago…">
                        Pagar suscripción con tarjeta
                      </BotonEnvio>
                    </form>
                  ) : (
                    <p className="mt-2 text-sm text-mute">Aún no se puede pagar en línea. Te avisaremos cuando esté listo.</p>
                  )}
                </>
              )}
              {vivaSuscripcion && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={portalMercado}>
                    <BotonEnvio className={BOTON_2} pendiente="Abriendo…">
                      Cambiar tarjeta y ver recibos
                    </BotonEnvio>
                  </form>
                  <form action={cancelarSuscripcionMercado.bind(null, !v.cancelar_al_final)}>
                    {v.cancelar_al_final ? (
                      <BotonEnvio className={BOTON_2}>Seguir con la suscripción</BotonEnvio>
                    ) : (
                      <BotonConfirmar mensaje="¿Cancelar tu suscripción? Sigues publicando hasta el final del mes pagado." className={`${BOTON_2} text-red`}>
                        Cancelar suscripción
                      </BotonConfirmar>
                    )}
                  </form>
                </div>
              )}
            </>
          )}
        </Tarjeta>
      )}

      {pedidos.length > 0 && (
        <Tarjeta titulo={`Pedidos recibidos${abiertos.length ? ` (${abiertos.length} por atender)` : ""}`} id="pedidos">
          {abiertos.length ? <ul className="space-y-3">{abiertos.map(tarjetaPedido)}</ul> : <p className="text-sm text-mute">No tienes pedidos por atender.</p>}
          {cerrados.length > 0 && (
            <details className="mt-3">
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">Pedidos anteriores ({cerrados.length})</summary>
              <ul className="mt-2 space-y-3">{cerrados.map(tarjetaPedido)}</ul>
            </details>
          )}
        </Tarjeta>
      )}

      {v.estado !== "solicitud" && v.estado !== "baja" && (
        <Tarjeta titulo="Mis productos">
          {!publica && <p className="mb-3 rounded-lg bg-amber-soft p-3 text-sm">Tus productos no se ven mientras tu tienda no esté aprobada con la suscripción al corriente.</p>}
          {productos.length ? (
            <ul className="space-y-3">
              {productos.map((p) => (
                <li key={p.id} className="border-b border-line pb-3">
                  <div className="flex gap-3">
                    {p.foto_ruta && fotos.get(p.foto_ruta) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={fotos.get(p.foto_ruta)} alt={p.nombre} className="size-14 shrink-0 rounded object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold [overflow-wrap:anywhere]">
                        {p.nombre} · {mxn(Number(p.precio))}
                      </p>
                      <p className="text-xs text-mute">
                        {CATEGORIAS_MERCADO[p.categoria] ?? p.categoria} · {p.disponible ? "Disponible" : "Agotado"}
                      </p>
                      {p.oculto_por_admin && <p className="text-xs font-semibold text-red">La administración lo ocultó{p.motivo_oculto ? `: ${p.motivo_oculto}` : ""}</p>}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <form action={alternarDisponible.bind(null, p.id, !p.disponible)}>
                      <BotonEnvio className={BOTON_2}>{p.disponible ? "Marcar agotado" : "Marcar disponible"}</BotonEnvio>
                    </form>
                    <form action={eliminarProducto.bind(null, p.id)}>
                      <BotonConfirmar mensaje={`¿Eliminar «${p.nombre}»?`} className={`${BOTON_2} text-red`}>
                        Eliminar
                      </BotonConfirmar>
                    </form>
                  </div>
                  {publica && (
                    <details className="mt-2">
                      <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">Editar</summary>
                      <div className="mt-2">
                        <FormProducto p={p} />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-mute">Aún no publicas productos.</p>
          )}
          {publica && (
            <details className="mt-4 border-2 border-navy p-3" open={!productos.length}>
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-extrabold">Publicar un producto</summary>
              <div className="mt-2">
                <FormProducto />
              </div>
            </details>
          )}
        </Tarjeta>
      )}

      {v.estado !== "baja" && (
        <Tarjeta titulo="Datos de mi tienda">
          <form action={guardarTienda} className="space-y-3">
            <DatosTienda v={v} />
            <BotonEnvio className={BOTON}>Guardar datos</BotonEnvio>
          </form>
        </Tarjeta>
      )}
    </>
  );
}
