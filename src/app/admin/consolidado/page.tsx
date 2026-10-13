import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";

export default async function Consolidado() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.rpc("resumen_condominios");
  const filas = (data ?? []) as { inscripcion_id: string; condominio_id: string; nombre: string; unidades: number; vencido: number; facturado_vencido: number; cobrado_mes: number; incidencias_abiertas: number; avisos_pendientes: number; gastos_pendientes: number }[];
  const total = (k: "vencido" | "cobrado_mes") => filas.reduce((s, f) => s + Number(f[k]), 0);

  return (
    <>
      <Titulo>Todos mis condominios</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Vista de una administradora con varios condominios: lo que hay que atender en cada uno. Entra a cualquiera para trabajar en él.</p>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold text-mute">Condominios</p>
          <p className="text-3xl font-extrabold">{filas.length}</p>
        </div>
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold text-mute">Cobrado este mes</p>
          <p className="text-3xl font-extrabold">{mxn(total("cobrado_mes"))}</p>
        </div>
        <div className="border-2 border-navy bg-surface p-4">
          <p className="text-sm font-semibold text-mute">Vencido por cobrar</p>
          <p className="text-3xl font-extrabold">{mxn(total("vencido"))}</p>
        </div>
      </div>
      <Tabla columnas={["Condominio", "Unidades", "Cobrado del mes", "Vencido", "Por atender", ""]} vacio="No administras otros condominios.">
        {filas.map((f) => {
          const pendientes = Number(f.avisos_pendientes) + Number(f.gastos_pendientes) + Number(f.incidencias_abiertas);
          return (
            <tr key={f.condominio_id}>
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
        <Link href="/seleccionar-condominio?cambiar=1" className="underline">
          Cambiar de condominio o de rol
        </Link>
      </p>
    </>
  );
}
