import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { urlsFirmadas } from "@/lib/fotos";
import { CATEGORIAS_MERCADO, ENTREGA, ESTADO_PEDIDO, ESTADO_VENDEDOR, FORMA_PAGO, MOTIVOS_REPORTE, puedePublicar } from "@/lib/mercado";
import { ETIQUETA_SUSCRIPCION_VENDEDOR } from "@/lib/mercado-suscripcion";
import { alternarCortesia, atenderReporte, cambiarEstadoVendedor, cancelarPedidoAdmin, ocultarProducto } from "../mercado-acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Datos, Etiqueta, Tabla, Titulo } from "../ui";

type Vendedor = {
  id: string;
  negocio: string;
  descripcion: string;
  horario: string;
  unidad: string | null;
  estado: string;
  motivo_estado: string;
  exento_suscripcion: boolean;
  suscripcion_estado: string;
  periodo_fin: string | null;
  creado_en: string;
};

export default async function MercadoAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId } = await contextoAdmin();
  const [{ data: vend }, { data: prods }, { data: peds }, { data: reps }, { data: perfil }] = await Promise.all([
    supabase
      .from("mercado_vendedores")
      .select("id, negocio, descripcion, horario, unidad, estado, motivo_estado, exento_suscripcion, suscripcion_estado, periodo_fin, creado_en")
      .eq("condominio_id", condominioId)
      .order("creado_en", { ascending: false }),
    supabase.from("mercado_productos").select("id, vendedor_id, nombre, precio, categoria, foto_ruta, disponible, oculto_por_admin, motivo_oculto").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
    supabase
      .from("mercado_pedidos")
      .select("id, folio, vendedor_id, unidad_comprador, entrega, forma_pago, total, estado, pagado, creado_en")
      .eq("condominio_id", condominioId)
      .order("creado_en", { ascending: false })
      .limit(50),
    supabase.from("mercado_reportes").select("id, vendedor_id, pedido_id, motivo, detalle, estado, nota_admin, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(50),
    supabase.from("perfiles").select("es_superadmin").eq("id", user.id).maybeSingle(),
  ]);
  const vendedores = (vend ?? []) as Vendedor[];
  const negocio = new Map(vendedores.map((v) => [v.id, v.negocio]));
  const solicitudes = vendedores.filter((v) => v.estado === "solicitud");
  const resto = vendedores.filter((v) => v.estado !== "solicitud");
  const productos = prods ?? [];
  const pedidos = peds ?? [];
  const reportes = reps ?? [];
  const abiertos = reportes.filter((r) => r.estado === "abierto");
  const fotos = await urlsFirmadas(supabase, productos.map((p) => p.foto_ruta as string | null));
  const superadmin = !!perfil?.es_superadmin;
  const hace30 = Date.now() - 30 * 86400000;
  const pedidosMes = pedidos.filter((p) => Date.parse(p.creado_en) >= hace30 && p.estado !== "cancelado");

  return (
    <>
      <Titulo>Mercado vecinal</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Los vecinos venden y compran entre ellos dentro del condominio. El pago es directo entre vecinos: la app no cobra ni guarda ese dinero. Tú decides quién vende, puedes ocultar productos y atender reportes. Cada vendedor paga a SAC Condomia una suscripción para publicar.
      </p>
      <Datos
        datos={[
          ["Solicitudes por revisar", solicitudes.length, solicitudes.length ? "text-amber" : undefined],
          ["Vendedores publicando", vendedores.filter(puedePublicar).length],
          ["Pedidos en 30 días", pedidosMes.length],
          ["Reportes abiertos", abiertos.length, abiertos.length ? "text-red" : undefined],
        ]}
      />

      <h2 className="mb-3 mt-8 text-2xl">Solicitudes de vendedor</h2>
      {!solicitudes.length ? (
        <p className="text-mute">No hay solicitudes por revisar.</p>
      ) : (
        <div className="grid max-w-4xl gap-4">
          {solicitudes.map((v) => (
            <div key={v.id} className="border-2 border-navy bg-surface p-4">
              <p className="text-lg font-extrabold">{v.negocio}</p>
              <p className="text-sm text-mute">
                Unidad {v.unidad ?? "?"} · pidió el {fechaCorta(v.creado_en)}
                {v.horario ? ` · ${v.horario}` : ""}
              </p>
              {v.descripcion && <p className="mt-1 text-sm">{v.descripcion}</p>}
              <p className="mt-1 text-xs text-mute">Aceptó las reglas del mercado al pedir su alta.</p>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <form action={cambiarEstadoVendedor.bind(null, v.id, "aprobado")}>
                  <BotonEnvio className={botonPrimario}>Aprobar</BotonEnvio>
                </form>
                <form action={cambiarEstadoVendedor.bind(null, v.id, "rechazado")} className="flex flex-wrap items-end gap-2">
                  <label className="block text-sm font-semibold">
                    Motivo (lo ve el vecino)
                    <input name="motivo" maxLength={300} className={campo} />
                  </label>
                  <BotonConfirmar mensaje={`¿No aprobar a «${v.negocio}»?`} className={`${botonSecundario} text-red`}>
                    No aprobar
                  </BotonConfirmar>
                </form>
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-3 mt-8 text-2xl">Vendedores</h2>
      <Tabla columnas={["Vendedor", "Estado", "Suscripción", ""]} vacio="Aún no hay vendedores aprobados.">
        {resto.map((v) => {
          const e = ESTADO_VENDEDOR[v.estado] ?? { etiqueta: v.estado, tono: "gris" };
          return (
            <tr key={v.id}>
              <td className={celda}>
                <p className="font-semibold">{v.negocio}</p>
                <p className="text-xs text-mute">Unidad {v.unidad ?? "?"}</p>
              </td>
              <td className={celda}>
                <Etiqueta tono={e.tono}>{e.etiqueta}</Etiqueta>
                {v.motivo_estado && <p className="mt-1 text-xs text-mute">{v.motivo_estado}</p>}
              </td>
              <td className={celda}>
                {v.exento_suscripcion ? (
                  <Etiqueta tono="azul">Cortesía</Etiqueta>
                ) : (
                  <>
                    {ETIQUETA_SUSCRIPCION_VENDEDOR[v.suscripcion_estado] ?? v.suscripcion_estado}
                    {v.periodo_fin ? <p className="text-xs text-mute">hasta {fechaCorta(v.periodo_fin)}</p> : null}
                  </>
                )}
                {superadmin && (
                  <form action={alternarCortesia.bind(null, v.id, !v.exento_suscripcion)} className="mt-1">
                    <BotonEnvio className="min-h-11 text-xs font-semibold underline">{v.exento_suscripcion ? "Quitar cortesía" : "Dar cortesía (superadmin)"}</BotonEnvio>
                  </form>
                )}
              </td>
              <td className={celda}>
                <div className="flex flex-wrap gap-2">
                  {v.estado === "aprobado" && (
                    <form action={cambiarEstadoVendedor.bind(null, v.id, "pausado")}>
                      <BotonConfirmar mensaje={`¿Pausar a «${v.negocio}»? Sus productos dejan de verse.`} className={botonSecundario}>
                        Pausar
                      </BotonConfirmar>
                    </form>
                  )}
                  {v.estado === "pausado" && (
                    <form action={cambiarEstadoVendedor.bind(null, v.id, "aprobado")}>
                      <BotonEnvio className={botonSecundario}>Reactivar</BotonEnvio>
                    </form>
                  )}
                  {v.estado !== "baja" && v.estado !== "rechazado" && (
                    <form action={cambiarEstadoVendedor.bind(null, v.id, "baja")}>
                      <BotonConfirmar mensaje={`¿Dar de baja a «${v.negocio}»? Su suscripción deja de renovarse.`} className={`${botonSecundario} text-red`}>
                        Dar de baja
                      </BotonConfirmar>
                    </form>
                  )}
                  {v.estado === "baja" && (
                    <form action={cambiarEstadoVendedor.bind(null, v.id, "aprobado")}>
                      <BotonEnvio className={botonSecundario}>Volver a aprobar</BotonEnvio>
                    </form>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </Tabla>

      <h2 className="mb-3 mt-8 text-2xl">Productos</h2>
      <Tabla columnas={["Producto", "Vendedor", "Precio", "Visibilidad", ""]} vacio="Aún no hay productos publicados.">
        {productos.map((p) => (
          <tr key={p.id}>
            <td className={celda}>
              <div className="flex items-center gap-2">
                {p.foto_ruta && fotos.get(p.foto_ruta) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fotos.get(p.foto_ruta)} alt="" className="size-10 rounded object-cover" />
                )}
                <span>
                  <span className="font-semibold">{p.nombre}</span>
                  <span className="block text-xs text-mute">
                    {CATEGORIAS_MERCADO[p.categoria] ?? p.categoria}
                    {!p.disponible ? " · agotado" : ""}
                  </span>
                </span>
              </div>
            </td>
            <td className={celda}>{negocio.get(p.vendedor_id) ?? "—"}</td>
            <td className={celda}>{mxn(Number(p.precio))}</td>
            <td className={celda}>
              {p.oculto_por_admin ? <Etiqueta tono="rojo">Oculto</Etiqueta> : <Etiqueta tono="verde">Visible</Etiqueta>}
              {p.motivo_oculto && <p className="mt-1 text-xs text-mute">{p.motivo_oculto}</p>}
            </td>
            <td className={celda}>
              {p.oculto_por_admin ? (
                <form action={ocultarProducto.bind(null, p.id, false)}>
                  <BotonEnvio className={botonSecundario}>Mostrar</BotonEnvio>
                </form>
              ) : (
                <form action={ocultarProducto.bind(null, p.id, true)} className="flex flex-wrap items-end gap-2">
                  <input name="motivo" maxLength={300} placeholder="Motivo (lo ve el vendedor)" aria-label="Motivo para ocultar" className={`${campo} mt-0 w-48`} />
                  <BotonConfirmar mensaje={`¿Ocultar «${p.nombre}»?`} className={`${botonSecundario} text-red`}>
                    Ocultar
                  </BotonConfirmar>
                </form>
              )}
            </td>
          </tr>
        ))}
      </Tabla>

      <h2 id="reportes" className="mb-3 mt-8 scroll-mt-24 text-2xl">Reportes de vecinos</h2>
      <Tabla columnas={["Reporte", "Vendedor", "Estado", ""]} vacio="No hay reportes.">
        {reportes.map((r) => (
          <tr key={r.id}>
            <td className={celda}>
              <p className="font-semibold">{MOTIVOS_REPORTE[r.motivo] ?? r.motivo}</p>
              <p className="text-xs text-mute">{fechaHora(r.creado_en)}</p>
              <p className="mt-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{r.detalle}</p>
            </td>
            <td className={celda}>{negocio.get(r.vendedor_id) ?? "—"}</td>
            <td className={celda}>
              <Etiqueta tono={r.estado === "abierto" ? "rojo" : "verde"}>{r.estado === "abierto" ? "Abierto" : "Atendido"}</Etiqueta>
              {r.nota_admin && <p className="mt-1 text-xs text-mute">{r.nota_admin}</p>}
            </td>
            <td className={celda}>
              {r.estado === "abierto" && (
                <form action={atenderReporte.bind(null, r.id)} className="flex flex-wrap items-end gap-2">
                  <input name="nota" maxLength={500} placeholder="Qué se hizo" aria-label="Qué se hizo" className={`${campo} mt-0 w-48`} />
                  <BotonEnvio className={botonSecundario}>Marcar atendido</BotonEnvio>
                </form>
              )}
            </td>
          </tr>
        ))}
      </Tabla>

      <h2 className="mb-3 mt-8 text-2xl">Pedidos recientes</h2>
      <p className="mb-3 max-w-3xl text-sm text-mute">Solo para consulta y moderación. Los montos son lo que el vecino pidió; el pago es directo entre ellos.</p>
      <Tabla columnas={["Pedido", "Vendedor", "Total", "Estado", ""]} vacio="Aún no hay pedidos.">
        {pedidos.map((p) => {
          const e = ESTADO_PEDIDO[p.estado] ?? { etiqueta: p.estado, tono: "gris" };
          return (
            <tr key={p.id}>
              <td className={celda}>
                <p className="font-semibold">#{p.folio} · unidad {p.unidad_comprador ?? "?"}</p>
                <p className="text-xs text-mute">
                  {fechaHora(p.creado_en)} · {ENTREGA[p.entrega]} · {FORMA_PAGO[p.forma_pago]}
                </p>
              </td>
              <td className={celda}>{negocio.get(p.vendedor_id) ?? "—"}</td>
              <td className={celda}>
                {mxn(Number(p.total))}
                {p.pagado ? <p className="text-xs text-mute">marcado pagado</p> : null}
              </td>
              <td className={celda}>
                <Etiqueta tono={e.tono}>{e.etiqueta}</Etiqueta>
              </td>
              <td className={celda}>
                {["nuevo", "aceptado", "listo"].includes(p.estado) && (
                  <form action={cancelarPedidoAdmin.bind(null, p.id)} className="flex flex-wrap items-end gap-2">
                    <input name="motivo" maxLength={300} placeholder="Motivo" aria-label="Motivo de la cancelación" className={`${campo} mt-0 w-40`} />
                    <BotonConfirmar mensaje={`¿Cancelar el pedido #${p.folio}? Les avisamos a los dos vecinos.`} className={`${botonSecundario} text-red`}>
                      Cancelar
                    </BotonConfirmar>
                  </form>
                )}
              </td>
            </tr>
          );
        })}
      </Tabla>
    </>
  );
}
