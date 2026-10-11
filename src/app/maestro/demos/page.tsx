import { createClient } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { celda, Etiqueta, Tabla } from "@/app/admin/ui";
import { atenderDemo } from "../acciones";

export default async function Demos() {
  const supabase = await createClient();
  const { data } = await supabase.from("solicitudes_demo").select("*").order("creado_en", { ascending: false }).limit(100);

  return (
    <Tabla columnas={["Fecha", "Nombre", "Correo", "Condominio", "Unidades", "Estado"]} vacio="Aún no hay solicitudes de demostración.">
      {(data ?? []).map((d) => (
        <tr key={d.id}>
          <td className={celda}>{fechaHora(d.creado_en)}</td>
          <td className={`${celda} font-extrabold`}>{d.nombre}</td>
          <td className={celda}>{d.correo}</td>
          <td className={celda}>{d.condominio}</td>
          <td className={celda}>{d.unidades ?? "—"}</td>
          <td className={celda}>
            {d.atendida ? (
              <Etiqueta tono="verde">Atendida</Etiqueta>
            ) : (
              <form action={atenderDemo.bind(null, d.id)}>
                <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Marcar atendida</button>
              </form>
            )}
          </td>
        </tr>
      ))}
    </Tabla>
  );
}
