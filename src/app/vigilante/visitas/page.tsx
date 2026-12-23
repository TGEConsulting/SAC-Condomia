import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { moduloActivo } from "@/lib/modulos";
import { BuscadorTabla } from "@/app/admin/componentes";
import { TarjetaVisita, type Visita } from "../tarjeta-visita";
import { VisitasDentro } from "../visitas-dentro";

export const metadata = { title: "Visitas esperadas · Vigilancia" };

export default async function VisitasEsperadas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; salida?: string }> }) {
  const { ok, error, salida } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const conPaquetes = moduloActivo(condominio.modulos, "paqueteria");
  const hoy = hoyISO();
  const [{ data: esperadas }, { data: paquetes, count: totalPaquetes }] = await Promise.all([
    supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo, fecha_hasta").eq("condominio_id", condominioId).eq("estado", "pendiente").or(`fecha.eq.${hoy},and(fecha.lte.${hoy},fecha_hasta.gte.${hoy})`).order("creado_en").limit(200),
    conPaquetes
      ? supabase.from("paquetes").select("id, unidad, mensajeria, guia, modo, fecha_estimada", { count: "exact" }).eq("condominio_id", condominioId).eq("estado", "esperado").order("creado_en", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] as never[], count: 0 }),
  ]);
  const MODO: Record<string, string> = { puerta: "Entregar en su puerta", vigilancia: "La atiende en vigilancia: no recibir", llamar: "Llamar a la casa cuando llegue" };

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

      {conPaquetes && (
        <section aria-labelledby="paquetes-esperados" className="space-y-3">
          <h2 id="paquetes-esperados" className="flex items-center justify-between gap-2 text-2xl">
            Paquetes esperados
            <span className="shrink-0 rounded-full bg-orange px-3 py-1 text-lg text-tinta-fija">{totalPaquetes ?? paquetes?.length ?? 0}</span>
          </h2>
          {paquetes?.length ? (
            <ul className="space-y-2">
              {paquetes.map((p) => (
                <li key={p.id} className="space-y-1 rounded-xl border border-line bg-surface p-3">
                  <p className="break-words font-extrabold">Casa {p.unidad ?? "—"} · {p.mensajeria ?? "Entrega"}</p>
                  <p className="text-sm text-mute">
                    {MODO[p.modo] ?? ""}
                    {p.fecha_estimada ? ` · Estimado ${fechaCorta(`${p.fecha_estimada}T12:00:00`)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay paquetes esperados.</p>
          )}
          <Link href="/vigilante/paquetes-esperados" className="flex min-h-12 touch-manipulation items-center justify-center rounded-lg border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija">
            Registrar la llegada de un paquete
          </Link>
        </section>
      )}

      <VisitasDentro supabase={supabase} condominioId={condominioId} volver="/vigilante/visitas" nivel="h2" />
    </>
  );
}
