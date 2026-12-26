import { createClient } from "@/lib/supabase/server";
import { Aviso } from "@/app/admin/ui";
import { cambiarTicket } from "../acciones";
import { BotonEstado } from "../controles";
import { Renglon, Renglones } from "@/app/renglon";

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
    <Renglones>
      {data.map((t) => (
        <Renglon
          key={t.id}
          titulo={t.asunto}
          detalle={`${(t.condominios as unknown as { nombre: string } | null)?.nombre ?? "Sin condominio"} · ${new Date(t.creado_en).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" })}`}
          estado={<span className="text-xs font-extrabold text-mute">{ESTADOS.find((e) => e.v === t.estado)?.etiqueta ?? t.estado}</span>}
        >
          <div className="space-y-3">
            <p className="whitespace-pre-line [overflow-wrap:anywhere]">{t.descripcion || "Sin descripción."}</p>
            <div className="flex gap-2">
              {ESTADOS.map((e) => (
                <form key={e.v} action={cambiarTicket.bind(null, t.id, e.v)}>
                  <BotonEstado activo={t.estado === e.v}>{e.etiqueta}</BotonEstado>
                </form>
              ))}
            </div>
          </div>
        </Renglon>
      ))}
    </Renglones>
    </>
  );
}
