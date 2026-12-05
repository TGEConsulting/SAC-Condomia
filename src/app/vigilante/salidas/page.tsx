import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { registrarSalida } from "../acciones";
import { BotonConfirmar } from "@/app/admin/componentes";
import { TIPO_VISITA } from "../tarjeta-visita";

/** Visitas que están dentro del condominio: aquí la caseta registra su salida. */
export default async function VisitasSeRetiran({ searchParams }: { searchParams: Promise<{ salida?: string }> }) {
  const { salida } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const { data: dentro } = await supabase
    .from("visitas")
    .select("id, visitante, unidad, tipo, vehiculo, ingreso_en")
    .eq("condominio_id", condominioId)
    .eq("estado", "ingreso")
    .is("salida_en", null)
    .not("ingreso_en", "is", null)
    .order("ingreso_en", { ascending: false })
    .limit(100);
  const hoy = hoyISO();
  // Las visitas de días anteriores que siguen dentro muestran la fecha antes de la hora.
  const hora = (iso: string) => {
    const d = new Date(iso);
    const dia = d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
    const h = d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" });
    return dia === hoy ? h : `el ${d.toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" })} ${h}`;
  };

  return (
    <>
      <h1 className="flex items-center justify-between text-2xl">
        Visitas dentro del condominio
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-[#132c4b]">{dentro?.length ?? 0}</span>
      </h1>
      <p className="text-sm text-mute">Toca «Se retiró» cuando la visita salga.</p>
      {salida === "error" && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar la salida. Intenta de nuevo.</p>}
      {salida && salida !== "error" && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada. La visita queda en la bitácora del administrador.</p>}

      {dentro?.length ? (
        <ul className="space-y-2">
          {dentro.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3">
              <span>
                <strong className="text-lg">{v.visitante}</strong>
                <span className="block text-sm text-mute">
                  Unidad {v.unidad ?? "—"} · {TIPO_VISITA[v.tipo] ?? v.tipo} · entró {hora(v.ingreso_en as string)}
                </span>
                {v.vehiculo && <span className="block text-sm text-mute">Vehículo: {v.vehiculo}</span>}
              </span>
              <form action={registrarSalida.bind(null, v.id)}>
                <BotonConfirmar mensaje={`¿Registrar la salida de ${v.visitante}?`} className="min-h-11 shrink-0 rounded-lg border border-navy bg-green px-3 font-extrabold text-[#132c4b]">Se retiró</BotonConfirmar>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay visitas dentro del condominio.</p>
      )}
    </>
  );
}
