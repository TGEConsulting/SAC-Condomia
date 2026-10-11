import { contextoRol } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";

type Evento = { cuando: string; texto: string };

export default async function Bitacora() {
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const [visitas, paquetes, rondas, sos] = await Promise.all([
    supabase.from("visitas").select("visitante, unidad, ingreso_en").eq("condominio_id", condominioId).not("ingreso_en", "is", null).order("ingreso_en", { ascending: false }).limit(15),
    supabase.from("paquetes").select("unidad, mensajeria, estado, llegada_en").eq("condominio_id", condominioId).not("llegada_en", "is", null).order("llegada_en", { ascending: false }).limit(15),
    supabase.from("rondas").select("puntos, novedad, cerrada_en").eq("condominio_id", condominioId).not("cerrada_en", "is", null).order("cerrada_en", { ascending: false }).limit(10),
    supabase.from("alertas_sos").select("creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(10),
  ]);

  const eventos: Evento[] = [
    ...(visitas.data ?? []).map((v) => ({ cuando: v.ingreso_en!, texto: `Ingresó ${v.visitante} (unidad ${v.unidad ?? "—"})` })),
    ...(paquetes.data ?? []).map((p) => ({
      cuando: p.llegada_en!,
      texto: `Paquete ${p.mensajeria ?? ""} unidad ${p.unidad ?? "—"}: ${p.estado.replace("_", " ")}`,
    })),
    ...(rondas.data ?? []).map((r) => ({
      cuando: r.cerrada_en!,
      texto: `Ronda cerrada (${(r.puntos as { ok: boolean }[]).filter((p) => p.ok).length}/${(r.puntos as unknown[]).length} puntos)${r.novedad ? `: ${r.novedad}` : ""}`,
    })),
    ...(sos.data ?? []).map((s) => ({ cuando: s.creado_en, texto: "Alerta SOS emitida" })),
  ].sort((a, b) => b.cuando.localeCompare(a.cuando));

  return (
    <>
      <h1 className="text-2xl">Bitácora</h1>
      {eventos.length ? (
        <ul className="space-y-2">
          {eventos.slice(0, 40).map((e, i) => (
            <li key={i} className="border-2 border-navy bg-surface p-3 text-sm">
              <p className="text-xs font-semibold text-mute">{fechaHora(e.cuando)}</p>
              {e.texto}
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-2 border-navy bg-surface p-4 text-mute">Aún no hay eventos.</p>
      )}
    </>
  );
}
