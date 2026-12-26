import { createClient } from "@/lib/supabase/server";
import { BotonConfirmar } from "@/app/admin/componentes";
import { Aviso } from "@/app/admin/ui";
import { revocarInscripcion } from "../acciones";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Inscripciones · Panel maestro" };

const ESTADO: Record<string, string> = {
  invitado: "bg-amber-soft text-amber",
  activo: "bg-green-soft",
  revocado: "bg-red-soft text-red",
};

export default async function Inscripciones({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("inscripciones")
    .select("id, rol, unidad, estado, user_id, condominios(nombre)")
    .order("creado_en", { ascending: false });

  const ids = [...new Set(data?.map((i) => i.user_id))];
  const { data: perfiles } = await supabase.from("perfiles").select("id, nombre").in("id", ids);
  const nombres = new Map(perfiles?.map((p) => [p.id, p.nombre]));

  return (
    <>
    <Aviso ok={ok} error={error} />
    <h2 className="sr-only">Inscripciones</h2>
    <div className="overflow-x-auto border-2 border-navy bg-surface">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b-2 border-navy bg-track">
          <tr>
            {["Usuario", "Condominio", "Rol", "Unidad", "Estado", ""].map((h) => (
              <th key={h} className="p-3 font-extrabold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data?.map((i) => (
            <tr key={i.id} className="border-b border-line">
              <FilaCorta
                titulo={nombres.get(i.user_id) ?? "Sin nombre"}
                detalle={`${(i.condominios as unknown as { nombre: string } | null)?.nombre ?? "Sin condominio"} · ${i.rol}${i.unidad ? ` ${i.unidad}` : ""}`}
                estado={<span className={`px-2 py-1 text-xs font-semibold capitalize ${ESTADO[i.estado]}`}>{i.estado}</span>}
              />
              <td className="p-3 font-semibold">{nombres.get(i.user_id) ?? "—"}</td>
              <td className="p-3">{(i.condominios as unknown as { nombre: string } | null)?.nombre}</td>
              <td className="p-3 capitalize">{i.rol}</td>
              <td className="p-3">{i.unidad ?? "—"}</td>
              <td className="p-3">
                <span className={`px-2 py-1 font-semibold capitalize ${ESTADO[i.estado]}`}>{i.estado}</span>
              </td>
              <td className="p-3">
                {i.estado !== "revocado" && (
                  <form action={revocarInscripcion.bind(null, i.id)}>
                    <BotonConfirmar mensaje={`¿Revocar el acceso de ${nombres.get(i.user_id) ?? "este usuario"}?`} className="min-h-11 border-2 border-navy px-3 font-extrabold">
                      Revocar
                    </BotonConfirmar>
                  </form>
                )}
              </td>
            </tr>
          ))}
          {!data?.length && (
            <tr>
              <td colSpan={6} className="p-6 text-center text-mute">
                Aún no hay inscripciones.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
    </>
  );
}
