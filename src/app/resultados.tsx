import { createClient } from "@/lib/supabase/server";

/** Barras con porcentaje por opción. Usa la función agregada para no exponer quién votó. */
export async function Resultados({ encuestaId, opciones }: { encuestaId: string; opciones: string[] }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("resultados_encuesta", { p_encuesta: encuestaId });
  const votos = new Map<number, number>(
    ((data ?? []) as { opcion: number; votos: number }[]).map((r) => [r.opcion, Number(r.votos)]),
  );
  const total = [...votos.values()].reduce((a, b) => a + b, 0);

  return (
    <ul className="space-y-2">
      {opciones.map((o, i) => {
        const n = votos.get(i) ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <li key={o}>
            <div className="flex justify-between text-sm font-semibold">
              <span>{o}</span>
              <span>{pct}%</span>
            </div>
            <div className="h-3 border-2 border-navy bg-track">
              <div className="h-full bg-orange" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
      <li className="text-xs text-mute">{total} votos</li>
    </ul>
  );
}
