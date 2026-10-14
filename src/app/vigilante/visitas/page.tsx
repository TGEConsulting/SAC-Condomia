import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { registrarSalida } from "../acciones";
import { TarjetaVisita, TIPO_VISITA, type Visita } from "../tarjeta-visita";

export default async function VisitasEsperadas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; salida?: string }> }) {
  const { ok, error, salida } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();
  const [{ data: esperadas }, { data: dentro }] = await Promise.all([
    supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo").eq("condominio_id", condominioId).eq("estado", "pendiente").eq("fecha", hoy).order("creado_en"),
    supabase.from("visitas").select("id, visitante, unidad, tipo, ingreso_en").eq("condominio_id", condominioId).eq("estado", "ingreso").is("salida_en", null).not("ingreso_en", "is", null).order("ingreso_en", { ascending: false }).limit(50),
  ]);
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });

  return (
    <>
      <h1 className="flex items-center justify-between text-2xl">
        Visitas esperadas
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-[#132c4b]">{esperadas?.length ?? 0}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {salida && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada. La visita ya no aparece aquí; queda en la bitácora del administrador.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar: el pase ya no es válido.</p>}

      {esperadas?.length ? (
        esperadas.map((v) => <TarjetaVisita key={v.id} v={v as Visita} condominioId={condominioId} volver="/vigilante/visitas" />)
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay visitas esperadas hoy.</p>
      )}

      <h2 className="flex items-center justify-between text-lg">
        Dentro del condominio
        <span className="rounded-full bg-blue-soft px-3 py-0.5 text-sm text-blue">{dentro?.length ?? 0}</span>
      </h2>
      {dentro?.length ? (
        <ul className="space-y-2">
          {dentro.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
              <span>
                <strong>{v.visitante}</strong>
                <span className="block text-xs text-mute">
                  Unidad {v.unidad ?? "—"} · {TIPO_VISITA[v.tipo] ?? v.tipo} · entró {hora(v.ingreso_en as string)}
                </span>
              </span>
              <form action={registrarSalida.bind(null, v.id)}>
                <button className="min-h-11 rounded-lg border border-navy bg-surface px-3 font-extrabold">Se retiró</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm text-mute">No hay visitas dentro del condominio.</p>
      )}
    </>
  );
}
