import { Enlace as Link } from "@/app/enlace";
import { ArrowDown } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { casasBloqueadas } from "@/app/interfon/datos";
import { CASA_BLOQUEADA } from "@/lib/interfon";
import { moduloActivo } from "@/lib/modulos";
import { BotonEnvio, BuscadorTabla } from "@/app/admin/componentes";
import { registrarLlegada } from "../acciones";
import { DatosRepartidor } from "../datos-repartidor";
import { RenglonVisita, type Visita } from "../tarjeta-visita";
import { VisitasDentro } from "../visitas-dentro";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Visitas esperadas · Vigilancia" };

export default async function VisitasEsperadas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; salida?: string; paquete?: string; p?: string; unidad?: string }> }) {
  const { ok, error, salida, paquete: okPaquete, p: abierto, unidad: buscada } = await searchParams;
  // Buscador por casa: muestra solo lo que se espera para esa unidad.
  const casa = String(buscada ?? "").trim().slice(0, 10);
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const conPaquetes = moduloActivo(condominio.modulos, "paqueteria");
  const hoy = hoyISO();
  const [{ data: esperadas }, { data: paquetes, count: totalPaquetes }] = await Promise.all([
    supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo, fecha_hasta").eq("condominio_id", condominioId).eq("estado", "pendiente").or(`fecha.eq.${hoy},and(fecha.lte.${hoy},fecha_hasta.gte.${hoy})`).match(casa ? { unidad: casa } : {}).order("creado_en").limit(200),
    conPaquetes
      ? supabase.from("paquetes").select("id, unidad, mensajeria, guia, modo, fecha_estimada", { count: "exact" }).eq("condominio_id", condominioId).eq("estado", "esperado").match(casa ? { unidad: casa } : {}).order("creado_en", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] as never[], count: 0 }),
  ]);
  // Con el interfón encendido, a una casa bloqueada no se le llama, aunque haya avisado «Llamar cuando llegue».
  const bloqueadas = conPaquetes && moduloActivo(condominio.modulos, "interfon") ? await casasBloqueadas(supabase, condominioId) : [];
  const MODO: Record<string, string> = { puerta: "Entregar en su puerta", vigilancia: "La atiende en vigilancia: no recibir", llamar: "Llamar a la casa cuando llegue" };

  return (
    <>
      <form role="search" action="/vigilante/visitas" className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Buscar por unidad</span>
          <input name="unidad" defaultValue={casa} inputMode="numeric" autoComplete="off" maxLength={10} placeholder="Buscar por unidad: ¿qué espera la casa…?" className="min-h-12 w-full rounded-lg border-2 border-navy bg-surface px-3 text-base" />
        </label>
        <button type="submit" className="min-h-12 shrink-0 touch-manipulation rounded-lg border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija">Buscar</button>
      </form>
      {casa && (
        <p className="flex items-center justify-between gap-2 rounded-lg bg-blue-soft p-3 text-sm font-semibold text-blue">
          Lo que se espera para la casa {casa}
          <Link href="/vigilante/visitas" className="min-h-11 shrink-0 content-center underline">Ver todo</Link>
        </p>
      )}
      <h1 className="flex items-center justify-between gap-2 text-2xl">
        Visitas esperadas
        <span className="shrink-0 rounded-full bg-orange px-3 py-1 text-lg text-tinta-fija">{esperadas?.length ?? 0}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {salida === "error" && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar la salida. Intenta de nuevo.</p>}
      {salida && salida !== "error" && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada. La visita queda en la bitácora del administrador.</p>}
      {error && !abierto && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error === "1" ? "No se pudo registrar: el pase ya no es válido." : error}</p>}
      {okPaquete && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">{okPaquete}</p>}
      {/* La lista de quienes ya están dentro va al final: con muchas visitas esperadas, este enlace la deja a un toque. */}
      <Link href="#dentro" className="flex min-h-12 w-full touch-manipulation items-center justify-center gap-2 rounded-xl border-2 border-navy bg-surface px-4 font-extrabold text-navy active:bg-track focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
        <ArrowDown size={18} aria-hidden />
        Ir a las visitas dentro del condominio
      </Link>

      {(esperadas?.length ?? 0) > 5 && <BuscadorTabla tabla="lista-esperadas" placeholder="Buscar nombre, unidad o código…" />}
      {esperadas?.length ? (
        <Renglones id="lista-esperadas">
          {esperadas.map((v) => (
            <RenglonVisita key={v.id} v={v as Visita} condominioId={condominioId} abierto={esperadas.length === 1} />
          ))}
        </Renglones>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">{casa ? `No hay visitas esperadas hoy para la casa ${casa}.` : "No hay visitas esperadas hoy."}</p>
      )}

      {conPaquetes && (
        <section aria-labelledby="paquetes-esperados" className="space-y-3">
          <h2 id="paquetes-esperados" className="flex items-center justify-between gap-2 text-2xl">
            Paquetes esperados
            <span className="shrink-0 rounded-full bg-orange px-3 py-1 text-lg text-tinta-fija">{totalPaquetes ?? paquetes?.length ?? 0}</span>
          </h2>
          {paquetes?.length ? (
            <Renglones>
              {paquetes.map((p) => (
                <Renglon
                  key={p.id}
                  id={`paquete-${p.id}`}
                  abierto={abierto === p.id || paquetes.length === 1}
                  titulo={`Casa ${p.unidad ?? "—"} · ${p.mensajeria ?? "Entrega"}`}
                  detalle={bloqueadas.includes(p.unidad ?? "") ? "Casa bloqueada: no se le llama" : (MODO[p.modo] ?? "")}
                >
                  <div className="space-y-2">
                  {p.fecha_estimada && <p className="text-mute">Se espera el {fechaCorta(`${p.fecha_estimada}T12:00:00`)}</p>}
                  {error && abierto === p.id && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
                  {bloqueadas.includes(p.unidad ?? "") && <p className="rounded-lg bg-red-soft p-2 text-sm font-semibold">{CASA_BLOQUEADA}</p>}
                  {p.modo === "vigilancia" && <p className="rounded-lg bg-amber-soft p-2 text-sm font-semibold text-amber">El residente lo atiende en vigilancia: no recibir el paquete.</p>}
                    <details open={!!error && abierto === p.id}>
                      <summary className="con-flecha flex min-h-12 cursor-pointer touch-manipulation items-center rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                        <span>
                          Registrar llegada<span className="sr-only"> del paquete de la casa {p.unidad ?? "sin indicar"}</span>
                        </span>
                      </summary>
                      <form action={registrarLlegada.bind(null, p.id)} className="space-y-3 pt-3">
                        <input type="hidden" name="volver" value="/vigilante/visitas" />
                        <DatosRepartidor condominioId={condominioId} />
                        <BotonEnvio className="min-h-12 w-full touch-manipulation rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Registrando…">
                          Guardar llegada y avisar<span className="sr-only"> a la casa {p.unidad ?? "sin indicar"}</span>
                        </BotonEnvio>
                      </form>
                    </details>
                  </div>
                </Renglon>
              ))}
            </Renglones>
          ) : (
            <p className="rounded-xl border border-line bg-surface p-4 text-mute">{casa ? `No hay paquetes esperados para la casa ${casa}.` : "No hay paquetes esperados."}</p>
          )}
          <Link href="/vigilante/paquetes-esperados" className="flex min-h-12 touch-manipulation items-center justify-center rounded-lg border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija">
            Ver todas las entregas esperadas
          </Link>
        </section>
      )}

      <VisitasDentro supabase={supabase} condominioId={condominioId} volver="/vigilante/visitas" nivel="h2" />
    </>
  );
}
