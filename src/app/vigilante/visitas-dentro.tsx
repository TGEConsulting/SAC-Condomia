import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyISO } from "@/lib/fechas";
import { registrarSalida } from "./acciones";
import { BotonConfirmar } from "@/app/admin/componentes";
import { TIPO_VISITA } from "./tarjeta-visita";

/** Lista de visitas que están dentro del condominio; la caseta registra aquí su salida. `volver` es la pantalla a la que regresa. */
export async function VisitasDentro({ supabase, condominioId, volver, nivel = "h1" }: { supabase: SupabaseClient; condominioId: string; volver: "/vigilante/salidas" | "/vigilante/visitas"; nivel?: "h1" | "h2" }) {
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
  const Encabezado = nivel;

  return (
    <>
      <Encabezado className="flex items-center justify-between text-2xl">
        Visitas dentro del condominio
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-[#132c4b]">{dentro?.length ?? 0}</span>
      </Encabezado>
      <p className="text-sm text-mute">Toca «Se retiró» cuando la visita salga.</p>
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
                <input type="hidden" name="volver" value={volver} />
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
