import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";

const TONO: Record<string, string> = { pendiente: "ambar", ingreso: "verde", vencida: "gris", cancelada: "rojo" };
const TIPO: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

function permanencia(entrada: string, salida: string) {
  const min = Math.max(0, Math.round((Date.parse(salida) - Date.parse(entrada)) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export default async function Visitas() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("visitas")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("fecha", { ascending: false })
    .limit(100);

  const placas = await urlsFirmadas(supabase, (data ?? []).flatMap((v) => [v.foto_placa, v.foto_ine]));

  return (
    <>
      <Titulo>Bitácora de visitas</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">Registro completo de entradas y salidas. El vigilante ve las visitas que están por entrar o dentro del condominio y, en su bitácora, los ingresos de los últimos 7 días; el historial completo queda aquí.</p>
      <Tabla columnas={["Visitante", "Unidad", "Tipo", "Fecha", "Código", "Estado", "Ingreso", "Salida", "Permanencia", "Placa", "INE"]} vacio="Aún no hay visitas.">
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
            <td className={celda}>{v.salida_en ? (v.salida_automatica ? <span className="text-xs text-mute">Cierre automático</span> : <>{fechaHora(v.salida_en)}{v.salida_por_residente && <span className="block text-xs text-mute">Confirmada por el residente</span>}</>) : v.ingreso_en ? <span className="text-xs text-mute">Sin salida registrada</span> : "—"}</td>
            <td className={celda}>{v.ingreso_en && v.salida_en && !v.salida_automatica ? permanencia(v.ingreso_en, v.salida_en) : "—"}</td>
            <td className={celda}>{placas.get(v.foto_placa ?? "") ? <Miniatura url={placas.get(v.foto_placa ?? "")} alt={`Placa de ${v.visitante}`} /> : "—"}</td>
            <td className={celda}>{placas.get(v.foto_ine ?? "") ? <Miniatura url={placas.get(v.foto_ine ?? "")} alt={`INE de ${v.visitante}`} /> : "—"}</td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
