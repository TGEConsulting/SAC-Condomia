import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";
import { Paginacion } from "../visitas/paginacion";
import { autorizacionEntrega } from "@/lib/entregas";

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
  const estado = (p: { estado: string; cierre_automatico?: boolean | null }) => <Etiqueta tono={TONO[p.estado]}>{p.cierre_automatico ? "venció sin llegar" : p.estado.replace("_", " ")}</Etiqueta>;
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

      {/* Celular: lo esencial a la vista y el resto plegado. */}
      <ul className="space-y-3 md:hidden">
        {paquetes.map((p) => {
          const hayMas = p.repartidor || p.placa || fotos.get(p.foto_placa ?? "") || fotos.get(p.foto_ine ?? "") || fotos.get(p.foto_url ?? "");
          return (
            <li key={p.id} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="font-extrabold">Unidad {p.unidad ?? "—"}</p>
                {estado(p)}
              </div>
              <p className="mt-1 text-sm">
                {p.mensajeria ?? "Empresa sin indicar"}
                {p.guia ? <span className="font-mono"> · {p.guia}</span> : ""}
              </p>
              <div className="mt-1">{autorizacion(p)}</div>
              <p className="text-sm text-mute">
                {autorizacionEntrega(p).modo}
                {p.llegada_en ? ` · llegó ${fechaHora(p.llegada_en)}` : ""}
              </p>
              {hayMas && (
                <details className="mt-1">
                  <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                    <span>Registro de la persona</span>
                  </summary>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="font-semibold text-mute">Nombre</dt>
                    <dd>{p.repartidor ?? "—"}</dd>
                    <dt className="font-semibold text-mute">Placa</dt>
                    <dd>{p.placa ?? "—"}</dd>
                  </dl>
                  <div className="flex flex-wrap gap-3">
                    {foto(p.foto_placa, `Placa de la persona, unidad ${p.unidad ?? ""}`)}
                    {foto(p.foto_ine, `INE de la persona, unidad ${p.unidad ?? ""}`)}
                    {foto(p.foto_url, `Foto del paquete, unidad ${p.unidad ?? ""}`)}
                  </div>
                </details>
              )}
            </li>
          );
        })}
        {!paquetes.length && <li className="border-2 border-navy bg-surface p-6 text-center text-mute">Aún no hay entregas.</li>}
      </ul>

      <div className="hidden md:block">
        <Tabla columnas={["Unidad", "Empresa", "Guía", "Autorizada por residente", "Modo de entrega", "Estado", "Llegada", "Persona", "Placa", "Foto placa", "INE", "Foto"]} vacio="Aún no hay entregas.">
          {paquetes.map((p) => (
            <tr key={p.id}>
              <td className={`${celda} font-extrabold`}>{p.unidad ?? "—"}</td>
              <td className={celda}>{p.mensajeria ?? "—"}</td>
              <td className={`${celda} font-mono`}>{p.guia ?? "—"}</td>
              <td className={celda}>{autorizacion(p)}</td>
              <td className={celda}>{autorizacionEntrega(p).modo}</td>
              <td className={celda}>{estado(p)}</td>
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
