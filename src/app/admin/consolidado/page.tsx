import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { celda, Datos, enlaceTactil, Etiqueta, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Todos mis condominios · Administración" };

export default async function Consolidado() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.rpc("resumen_condominios");
  const filas = (data ?? []) as { inscripcion_id: string; condominio_id: string; nombre: string; unidades: number; vencido: number; facturado_vencido: number; cobrado_mes: number; incidencias_abiertas: number; avisos_pendientes: number; gastos_pendientes: number }[];
  const total = (k: "vencido" | "cobrado_mes") => filas.reduce((s, f) => s + Number(f[k]), 0);

  return (
    <>
      <Titulo>Todos mis condominios</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Vista de una administradora con varios condominios: lo que hay que atender en cada uno. Entra a cualquiera para trabajar en él.</p>
      <Datos
        className="sm:grid-cols-3"
        sombra={false}
        datos={[
          ["Condominios", filas.length],
          ["Cobrado este mes", mxn(total("cobrado_mes"))],
          ["Vencido por cobrar", mxn(total("vencido")), total("vencido") > 0 ? "text-red" : ""],
        ]}
      />
      <Tabla columnas={["Condominio", "Unidades", "Cobrado del mes", "Vencido", "Por atender", ""]} vacio="No administras otros condominios.">
        {filas.map((f) => {
          const pendientes = Number(f.avisos_pendientes) + Number(f.gastos_pendientes) + Number(f.incidencias_abiertas);
          return (
            <tr key={f.condominio_id}>
              <FilaCorta titulo={f.nombre} detalle={`${f.unidades} unidades · vencido ${mxn(Number(f.vencido))}`} estado={pendientes === 0 ? <Etiqueta tono="verde">Al día</Etiqueta> : <Etiqueta tono="ambar">{`${pendientes} por atender`}</Etiqueta>} />
              <td className={`${celda} font-extrabold`}>
                {f.nombre} {f.condominio_id === condominioId && <Etiqueta tono="verde">actual</Etiqueta>}
              </td>
              <td className={celda}>{f.unidades}</td>
              <td className={celda}>{mxn(Number(f.cobrado_mes))}</td>
              <td className={`${celda} ${Number(f.vencido) > 0 ? "font-extrabold text-red" : ""}`}>{mxn(Number(f.vencido))}</td>
              <td className={`${celda} text-xs`}>
                {pendientes === 0 ? (
                  <Etiqueta tono="verde">Al día</Etiqueta>
                ) : (
                  <>
                    {Number(f.avisos_pendientes) > 0 && <p>{f.avisos_pendientes} avisos de pago</p>}
                    {Number(f.gastos_pendientes) > 0 && <p>{f.gastos_pendientes} gastos por aprobar</p>}
                    {Number(f.incidencias_abiertas) > 0 && <p>{f.incidencias_abiertas} incidencias abiertas</p>}
                  </>
                )}
              </td>
              <td className={celda}>
                <a href={`/seleccionar-condominio/elegir?id=${f.inscripcion_id}`} className="flex min-h-11 items-center font-semibold underline">
                  Entrar
                </a>
              </td>
            </tr>
          );
        })}
      </Tabla>
      <p className="mt-4 text-sm">
        <Link href="/seleccionar-condominio?cambiar=1" className={enlaceTactil}>
          Cambiar de condominio o de rol
        </Link>
      </p>
    </>
  );
}
