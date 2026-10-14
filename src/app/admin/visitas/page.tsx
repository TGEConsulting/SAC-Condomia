import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";

const TONO: Record<string, string> = { pendiente: "ambar", ingreso: "verde", vencida: "gris", cancelada: "rojo" };
const TIPO: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

export default async function Visitas() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("visitas")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("fecha", { ascending: false })
    .limit(100);

  const placas = await urlsFirmadas(supabase, (data ?? []).map((v) => v.foto_placa));

  return (
    <>
      <Titulo>Visitas</Titulo>
      <Tabla columnas={["Visitante", "Unidad", "Tipo", "Fecha", "Código", "Estado", "Ingreso", "Placa"]} vacio="Aún no hay visitas.">
        {(data ?? []).map((v) => (
          <tr key={v.id}>
            <td className={`${celda} font-extrabold`}>{v.visitante}</td>
            <td className={celda}>{v.unidad ?? "—"}</td>
            <td className={celda}>{TIPO[v.tipo]}</td>
            <td className={celda}>{fechaCorta(`${v.fecha}T12:00:00`)}</td>
            <td className={`${celda} font-mono`}>{v.codigo}</td>
            <td className={celda}>
              <Etiqueta tono={TONO[v.estado]}>{v.estado}</Etiqueta>
            </td>
            <td className={celda}>{v.ingreso_en ? fechaHora(v.ingreso_en) : "—"}</td>
            <td className={celda}>{placas.get(v.foto_placa ?? "") ? <Miniatura url={placas.get(v.foto_placa ?? "")} alt={`Placa de ${v.visitante}`} /> : "—"}</td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
