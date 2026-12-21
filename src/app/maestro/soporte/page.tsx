import { createClient } from "@/lib/supabase/server";
import { Aviso } from "@/app/admin/ui";
import { cambiarTicket } from "../acciones";
import { BotonEstado } from "../controles";

export const metadata = { title: "Soporte · Panel maestro" };

const ESTADOS = [
  { v: "abierto", etiqueta: "Abierto" },
  { v: "en_proceso", etiqueta: "En proceso" },
  { v: "resuelto", etiqueta: "Resuelto" },
] as const;

export default async function Soporte({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select("id, asunto, descripcion, estado, creado_en, condominios(nombre)")
    .order("creado_en", { ascending: false });

  if (!data?.length)
    return <p className="border-2 border-navy bg-surface p-6">No hay tickets de soporte.</p>;

  return (
    <>
    <Aviso error={error} />
    <h2 className="sr-only">Tickets de soporte</h2>
    <ul className="space-y-3">
      {data.map((t) => (
        <li key={t.id} className="border-2 border-navy bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-mute">
                {(t.condominios as unknown as { nombre: string } | null)?.nombre} ·{" "}
                {new Date(t.creado_en).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" })}
              </p>
              <p className="break-words font-extrabold">{t.asunto}</p>
              {t.descripcion && <p className="break-words text-sm">{t.descripcion}</p>}
            </div>
            <div className="flex gap-2">
              {ESTADOS.map((e) => (
                <form key={e.v} action={cambiarTicket.bind(null, t.id, e.v)}>
                  <BotonEstado activo={t.estado === e.v}>{e.etiqueta}</BotonEstado>
                </form>
              ))}
            </div>
          </div>
        </li>
      ))}
    </ul>
    </>
  );
}
