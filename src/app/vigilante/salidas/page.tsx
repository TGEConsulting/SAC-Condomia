import { contextoRol } from "@/lib/contexto";
import { VisitasDentro } from "../visitas-dentro";
import { Regreso } from "../regreso";

export const metadata = { title: "Salidas · Vigilancia" };

/** Visitas que están dentro del condominio: aquí la caseta registra su salida. */
export default async function VisitasSeRetiran({ searchParams }: { searchParams: Promise<{ salida?: string }> }) {
  const { salida } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  return (
    <>
      <Regreso />
      {salida === "error" && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar la salida. Intenta de nuevo.</p>}
      {salida && salida !== "error" && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada. La visita queda en la bitácora del administrador.</p>}
      <VisitasDentro supabase={supabase} condominioId={condominioId} volver="/vigilante/salidas" />
    </>
  );
}
