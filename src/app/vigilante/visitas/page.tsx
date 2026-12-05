import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import Link from "next/link";
import { TarjetaVisita, type Visita } from "../tarjeta-visita";

export default async function VisitasEsperadas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();
  const [{ data: esperadas }, { count: dentro }] = await Promise.all([
    supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo, fecha_hasta").eq("condominio_id", condominioId).eq("estado", "pendiente").or(`fecha.eq.${hoy},and(fecha.lte.${hoy},fecha_hasta.gte.${hoy})`).order("creado_en"),
    supabase.from("visitas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "ingreso").is("salida_en", null).not("ingreso_en", "is", null),
  ]);

  return (
    <>
      <h1 className="flex items-center justify-between text-2xl">
        Visitas esperadas
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-[#132c4b]">{esperadas?.length ?? 0}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error === "1" ? "No se pudo registrar: el pase ya no es válido." : error}</p>}

      {esperadas?.length ? (
        esperadas.map((v) => <TarjetaVisita key={v.id} v={v as Visita} condominioId={condominioId} volver="/vigilante/visitas" />)
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay visitas esperadas hoy.</p>
      )}

      <Link href="/vigilante/salidas" className="flex min-h-14 touch-manipulation items-center justify-between gap-3 border-2 border-navy bg-surface px-4 font-extrabold active:bg-track">
        Visitas dentro del condominio
        <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 px-2 ${dentro ? "border-navy bg-orange text-[#132c4b]" : "border-line bg-track text-mute"}`}>{dentro ?? 0}</span>
      </Link>
    </>
  );
}
