import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { BuscadorTabla } from "@/app/admin/componentes";
import { TarjetaVisita, type Visita } from "../tarjeta-visita";
import { VisitasDentro } from "../visitas-dentro";

export const metadata = { title: "Visitas esperadas · Vigilancia" };

export default async function VisitasEsperadas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; salida?: string }> }) {
  const { ok, error, salida } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();
  const [{ data: esperadas }] = await Promise.all([
    supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo, fecha_hasta").eq("condominio_id", condominioId).eq("estado", "pendiente").or(`fecha.eq.${hoy},and(fecha.lte.${hoy},fecha_hasta.gte.${hoy})`).order("creado_en").limit(200),
  ]);

  return (
    <>
      <h1 className="flex items-center justify-between gap-2 text-2xl">
        Visitas esperadas
        <span className="shrink-0 rounded-full bg-orange px-3 py-1 text-lg text-tinta-fija">{esperadas?.length ?? 0}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {salida === "error" && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar la salida. Intenta de nuevo.</p>}
      {salida && salida !== "error" && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada. La visita queda en la bitácora del administrador.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error === "1" ? "No se pudo registrar: el pase ya no es válido." : error}</p>}
      {/* La lista de quienes ya están dentro va al final: con muchas visitas esperadas, este enlace la deja a un toque. */}
      <Link href="#dentro" className="flex min-h-11 touch-manipulation items-center text-sm font-semibold underline">
        Ir a las visitas dentro del condominio ↓
      </Link>

      {(esperadas?.length ?? 0) > 5 && <BuscadorTabla tabla="lista-esperadas" placeholder="Buscar nombre, unidad o código…" />}
      {esperadas?.length ? (
        <div id="lista-esperadas" className="space-y-4">
          {esperadas.map((v) => (
            <TarjetaVisita key={v.id} v={v as Visita} condominioId={condominioId} volver="/vigilante/visitas" />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay visitas esperadas hoy.</p>
      )}

      <VisitasDentro supabase={supabase} condominioId={condominioId} volver="/vigilante/visitas" nivel="h2" />
    </>
  );
}
