import { createClient } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { BotonEnvio } from "@/app/admin/componentes";
import { Aviso, celda, Etiqueta, Tabla } from "@/app/admin/ui";
import { atenderDemo } from "../acciones";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Demostraciones · Panel maestro" };

export default async function Demos({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("solicitudes_demo").select("*").order("creado_en", { ascending: false }).limit(100);

  return (
    <>
    <Aviso error={error} />
    <h2 className="sr-only">Solicitudes de demostración</h2>
    <Tabla columnas={["Fecha", "Nombre", "Correo", "Condominio", "Unidades", "Estado"]} vacio="Aún no hay solicitudes de demostración.">
      {(data ?? []).map((d) => (
        <tr key={d.id}>
          <FilaCorta titulo={d.nombre} detalle={`${d.condominio} · ${fechaHora(d.creado_en)}`} estado={d.atendida ? <Etiqueta tono="verde">Atendida</Etiqueta> : <Etiqueta tono="ambar">Por atender</Etiqueta>} />
          <td className={celda}>{fechaHora(d.creado_en)}</td>
          <td className={`${celda} font-extrabold`}>{d.nombre}</td>
          <td className={`${celda} break-all`}>{d.correo}</td>
          <td className={celda}>{d.condominio}</td>
          <td className={celda}>{d.unidades ?? "—"}</td>
          <td className={celda}>
            {d.atendida ? (
              <Etiqueta tono="verde">Atendida</Etiqueta>
            ) : (
              <form action={atenderDemo.bind(null, d.id)}>
                <BotonEnvio className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Marcar atendida</BotonEnvio>
              </form>
            )}
          </td>
        </tr>
      ))}
    </Tabla>
    </>
  );
}
