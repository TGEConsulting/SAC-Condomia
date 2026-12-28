import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";
import { Paginacion } from "../visitas/paginacion";
import { autorizacionEntrega, cierreEntrega } from "@/lib/entregas";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Entregas / Servicios · Administración" };

const TONO: Record<string, string> = { esperado: "ambar", recibido: "azul", entregado: "verde", no_recibido: "rojo" };
const POR_PAGINA = 25;

export default async function Paqueteria({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const sp = await searchParams;
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);
  const { supabase, condominioId } = await contextoAdmin();
  const { data, count } = await supabase
    .from("paquetes")
    .select("*", { count: "exact" })
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false })
    .order("id")
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);

  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const primera = total ? (pagina - 1) * POR_PAGINA + 1 : 0;
  const ultima = Math.min(pagina * POR_PAGINA, total);
  const enlace = (n: number) => (n > 1 ? `/admin/paqueteria?pagina=${n}` : "/admin/paqueteria");
  const paquetes = data ?? [];
  const fotos = await urlsFirmadas(supabase, paquetes.flatMap((p) => [p.foto_url, p.foto_placa, p.foto_ine]));
  const estado = (p: { estado: string; cierre_automatico?: boolean | null }) => {
    const cierre = cierreEntrega(p);
    return <Etiqueta tono={cierre?.tono ?? TONO[p.estado]}>{cierre?.texto ?? p.estado.replace("_", " ")}</Etiqueta>;
  };
  /** Lo que contestó la casa, o por qué se cerró sin respuesta. */
  const comentario = (p: { estado: string; cierre_comentario?: string | null; sin_recibir_en?: string | null }) =>
    p.cierre_comentario ? (
      <span className="block text-xs text-mute">{p.cierre_comentario}</span>
    ) : p.estado === "recibido" && p.sin_recibir_en ? (
      <span className="block text-xs font-semibold text-red">El residente dice que no la tiene ({fechaHora(p.sin_recibir_en)})</span>
    ) : null;
  const autorizacion = (p: { origen?: string | null; modo?: string | null; interfon_regla_id?: string | null }) => {
    const a = autorizacionEntrega(p);
    return <Etiqueta tono={a.autorizada ? "verde" : a.porRegla ? "ambar" : "gris"}>{a.porRegla ? "Por regla de la casa" : a.autorizada ? "Autorizada por residente" : "Sin autorización"}</Etiqueta>;
  };
  const foto = (ruta: string | null, alt: string) => (fotos.get(ruta ?? "") ? <Miniatura url={fotos.get(ruta ?? "")} alt={alt} /> : null);

  return (
    <>
      <Titulo>Entregas / Servicios</Titulo>
      <p className="-mt-4 mb-3 text-sm text-mute">Paquetes, comida a domicilio y técnicos de compañías de servicios (Telmex, CFE, gas, agua…) que llegan a la caseta.</p>
      <p className="mb-3 text-sm font-semibold" role="status">
        {total ? `Mostrando ${primera}–${ultima} de ${total} paquetes` : "0 paquetes"}
      </p>
      <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de paquetería (arriba)" className="mb-3" />

      {/* Celular: un renglón por entrega; al tocarlo aparece el resto. */}
      <div className="md:hidden">
        {paquetes.length ? (
          <Renglones>
            {paquetes.map((p) => (
              <Renglon key={p.id} titulo={`Unidad ${p.unidad ?? "—"}`} detalle={[p.mensajeria ?? "Empresa sin indicar", p.llegada_en ? fechaHora(p.llegada_en) : null].filter(Boolean).join(" · ")} estado={estado(p)}>
                <div className="space-y-2">
                  {autorizacion(p)}
                  {comentario(p)}
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    <dt className="font-semibold text-mute">Entrega</dt>
                    <dd>{autorizacionEntrega(p).modo}</dd>
                    {p.guia && (
                      <>
                        <dt className="font-semibold text-mute">Guía</dt>
                        <dd className="font-mono [overflow-wrap:anywhere]">{p.guia}</dd>
                      </>
                    )}
                    {p.repartidor && (
                      <>
                        <dt className="font-semibold text-mute">Persona</dt>
                        <dd>{p.repartidor}</dd>
                      </>
                    )}
                    {p.placa && (
                      <>
                        <dt className="font-semibold text-mute">Placa</dt>
                        <dd>{p.placa}</dd>
                      </>
                    )}
                  </dl>
                  <div className="flex flex-wrap gap-3">
                    {foto(p.foto_placa, `Placa de la persona, unidad ${p.unidad ?? ""}`)}
                    {foto(p.foto_ine, `INE de la persona, unidad ${p.unidad ?? ""}`)}
                    {foto(p.foto_url, `Foto del paquete, unidad ${p.unidad ?? ""}`)}
                  </div>
                </div>
              </Renglon>
            ))}
          </Renglones>
        ) : (
          <p className="border-2 border-navy bg-surface p-6 text-center text-mute">Aún no hay entregas.</p>
        )}
      </div>

      <div className="hidden md:block">
        <Tabla columnas={["Unidad", "Empresa", "Guía", "Autorizada por residente", "Modo de entrega", "Estado", "Llegada", "Persona", "Placa", "Foto placa", "INE", "Foto"]} vacio="Aún no hay entregas.">
          {paquetes.map((p) => (
            <tr key={p.id}>
              <td className={`${celda} font-extrabold`}>{p.unidad ?? "—"}</td>
              <td className={celda}>{p.mensajeria ?? "—"}</td>
              <td className={`${celda} font-mono`}>{p.guia ?? "—"}</td>
              <td className={celda}>{autorizacion(p)}</td>
              <td className={celda}>{autorizacionEntrega(p).modo}</td>
              <td className={celda}>
                <div>
                  {estado(p)}
                  {comentario(p)}
                </div>
              </td>
              <td className={celda}>{p.llegada_en ? fechaHora(p.llegada_en) : "—"}</td>
              <td className={celda}>{p.repartidor ?? "—"}</td>
              <td className={celda}>{p.placa ?? "—"}</td>
              <td className={celda}>{foto(p.foto_placa, `Placa de la persona, unidad ${p.unidad ?? ""}`) ?? "—"}</td>
              <td className={celda}>{foto(p.foto_ine, `INE de la persona, unidad ${p.unidad ?? ""}`) ?? "—"}</td>
              <td className={celda}>{foto(p.foto_url, `Foto del paquete, unidad ${p.unidad ?? ""}`) ?? "—"}</td>
            </tr>
          ))}
        </Tabla>
      </div>
      <Paginacion pagina={pagina} paginas={paginas} enlace={enlace} etiqueta="Páginas de paquetería" className="mt-4" />
    </>
  );
}
