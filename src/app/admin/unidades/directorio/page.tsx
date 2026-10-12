import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { Titulo } from "../../ui";

export default async function Directorio() {
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("contactos_unidad")
    .select("id, unidad, nombre, tipo, correo, telefono, celular, verificado")
    .eq("condominio_id", condominioId);
  const filas = [...(data ?? [])].sort((a, b) => a.unidad.localeCompare(b.unidad, "es", { numeric: true }) || a.nombre.localeCompare(b.nombre, "es"));
  const sinCorreo = new Set(filas.map((f) => f.unidad)).size - new Set(filas.filter((f) => f.correo).map((f) => f.unidad)).size;

  return (
    <>
      <Link href="/admin/unidades" className="text-sm underline">
        ← Unidades
      </Link>
      <Titulo>Directorio</Titulo>
      <p className="mb-4 max-w-3xl text-sm text-mute">
        {filas.length} contactos. {sinCorreo} unidades no tienen ningún correo. Son datos personales: solo los ve el administrador del condominio.
      </p>
      <div className="overflow-x-auto border-2 border-navy bg-surface">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b-2 border-navy bg-track">
            <tr>
              {["Unidad", "Nombre", "Tipo", "Correo", "Teléfono", "Celular"].map((h) => (
                <th key={h} className="p-3 font-extrabold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-mute">
                  Aún no hay contactos.
                </td>
              </tr>
            )}
            {filas.map((f) => (
              <tr key={f.id} className="border-b border-line">
                <td className="p-3 font-extrabold">{f.unidad}</td>
                <td className="p-3">{f.nombre}</td>
                <td className="p-3 capitalize">{f.tipo}</td>
                <td className="p-3">{f.correo ?? "–"}</td>
                <td className="p-3">{f.telefono ?? "–"}</td>
                <td className="p-3">{f.celular ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
