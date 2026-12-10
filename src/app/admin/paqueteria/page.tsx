import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";
import { celda, Etiqueta, Tabla, Titulo } from "../ui";

const TONO: Record<string, string> = { esperado: "ambar", recibido: "azul", entregado: "verde", no_recibido: "rojo" };
const MODO: Record<string, string> = {
  puerta: "Entrega en la puerta",
  vigilancia: "Atiende en vigilancia",
  llamar: "Llamar al llegar",
};

export default async function Paqueteria() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("paquetes")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("creado_en", { ascending: false })
    .limit(100);

  const fotos = await urlsFirmadas(supabase, (data ?? []).flatMap((p) => [p.foto_url, p.foto_placa, p.foto_ine]));

  return (
    <>
      <Titulo>Paquetería</Titulo>
      <Tabla columnas={["Unidad", "Mensajería", "Guía", "Modo", "Estado", "Llegada", "Repartidor", "Placa", "Foto placa", "INE", "Foto"]} vacio="Aún no hay paquetes.">
        {(data ?? []).map((p) => (
          <tr key={p.id}>
            <td className={`${celda} font-extrabold`}>{p.unidad ?? "—"}</td>
            <td className={celda}>{p.mensajeria ?? "—"}</td>
            <td className={`${celda} font-mono`}>{p.guia ?? "—"}</td>
            <td className={celda}>{MODO[p.modo]}</td>
            <td className={celda}>
              <Etiqueta tono={TONO[p.estado]}>{p.cierre_automatico ? "venció sin llegar" : p.estado.replace("_", " ")}</Etiqueta>
            </td>
            <td className={celda}>{p.llegada_en ? fechaHora(p.llegada_en) : "—"}</td>
            <td className={celda}>{p.repartidor ?? "—"}</td>
            <td className={celda}>{p.placa ?? "—"}</td>
            <td className={celda}>{fotos.get(p.foto_placa ?? "") ? <Miniatura url={fotos.get(p.foto_placa ?? "")} alt={`Placa del repartidor, unidad ${p.unidad ?? ""}`} /> : "—"}</td>
            <td className={celda}>{fotos.get(p.foto_ine ?? "") ? <Miniatura url={fotos.get(p.foto_ine ?? "")} alt={`INE del repartidor, unidad ${p.unidad ?? ""}`} /> : "—"}</td>
            <td className={celda}>{fotos.get(p.foto_url ?? "") ? <Miniatura url={fotos.get(p.foto_url ?? "")} alt="Foto del paquete" /> : "—"}</td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
