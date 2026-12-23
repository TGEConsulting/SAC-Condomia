import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { noContesto, registrarLlegada } from "../acciones";
import { SelectorUnidades } from "../selector-unidades";
import { DatosRepartidor } from "../datos-repartidor";
import { Regreso } from "../regreso";
import { CASA_RESTRINGIDA } from "@/lib/interfon";
import { moduloActivo } from "@/lib/modulos";

export const metadata = { title: "Entregas esperadas · Vigilancia" };

const MODO: Record<string, string> = {
  puerta: "Autorizó entrega en su puerta",
  vigilancia: "Atenderá a la paquetería en vigilancia. No recibir el paquete.",
  llamar: "Llamar al residente cuando llegue",
};

const TONO: Record<string, string> = { recibido: "azul", entregado: "verde", no_recibido: "rojo" };
const MAXIMO = 60;

export default async function PaquetesEsperados({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; p?: string }> }) {
  const { ok, error, p: abierto } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const [{ data: esperados, count }, { data: recientes }, { data: unidades }, { data: adeudo }] = await Promise.all([
    supabase.from("paquetes").select("*", { count: "exact" }).eq("condominio_id", condominioId).eq("estado", "esperado").order("creado_en", { ascending: false }).limit(MAXIMO),
    supabase.from("paquetes").select("*").eq("condominio_id", condominioId).neq("estado", "esperado").order("llegada_en", { ascending: false }).limit(8),
    supabase.rpc("numeros_de_unidad", { p_condominio: condominioId }),
    supabase.rpc("unidades_bloqueadas_caseta", { p_condominio: condominioId }),
  ]);
  const validas = ((unidades ?? []) as string[]).map(String);
  const bloqueadas = (Array.isArray(adeudo) ? adeudo : []).map(String);
  // Con el interfón encendido, a la casa se le llama desde aquí y no por teléfono.
  const conInterfon = moduloActivo(condominio.modulos, "interfon");
  const total = count ?? esperados?.length ?? 0;
  // El aviso de un paquete en particular sale dentro de su tarjeta; si esa tarjeta ya no está, arriba.
  const enTarjeta = !!error && !!abierto && !!esperados?.some((x) => x.id === abierto);
  const textoError = error === "1" ? "No se pudo registrar: el paquete ya no está esperado. Recarga la pantalla." : error;

  return (
    <>
      <Regreso />
      <h1 className="flex items-center justify-between text-2xl">
        Entregas esperadas
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-tinta-fija">{total}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && !enTarjeta && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{textoError}</p>}

      {esperados?.length ? (
        esperados.map((p) => (
          <section key={p.id} aria-label={`Paquete de la unidad ${p.unidad ?? "sin indicar"}`} className="space-y-2 rounded-xl border border-line bg-surface p-4 shadow-[0_6px_16px_rgb(19_44_75/0.1)]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg">Unidad {p.unidad ?? "—"}</h2>
                <p className="break-words text-sm">{p.mensajeria ?? "Empresa sin indicar"}</p>
                <p className="break-all font-mono text-xs text-mute">{p.guia ?? "Sin guía"}</p>
              </div>
              {p.fecha_estimada && <span className="shrink-0 text-xs text-mute">Estimado {fechaCorta(`${p.fecha_estimada}T12:00:00`)}</span>}
            </div>
            {/* La avisó antes de quedar con restricción por adeudo: no se le llama. */}
            {conInterfon && bloqueadas.includes(p.unidad ?? "") ? <p className="rounded-lg bg-red-soft p-2 text-sm font-semibold">{CASA_RESTRINGIDA}</p> : <p className={`rounded-lg p-2 text-sm font-semibold ${p.modo === "vigilancia" ? "bg-amber-soft text-amber" : "bg-blue-soft text-blue"}`}>{p.modo === "llamar" && conInterfon ? "Llama a la casa desde Condomia. Si no contesta, no se recibe." : MODO[p.modo]}</p>}
            {p.modo === "llamar" && conInterfon && p.unidad && !bloqueadas.includes(p.unidad) && (
              <Link href={`/vigilante/interfon?${new URLSearchParams({ casa: p.unidad, llega: p.mensajeria ?? "Entrega", motivo: "entrega" })}`} className="flex min-h-12 touch-manipulation items-center justify-center rounded-lg border border-navy bg-surface px-4 font-extrabold active:bg-track">
                Llamar a la casa {p.unidad}
              </Link>
            )}
            {enTarjeta && abierto === p.id && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{textoError}</p>}
            {/* El formulario del repartidor se abre al tocar «Registrar llegada»: la lista queda corta y sin decenas de campos de foto. */}
            <details open={enTarjeta && abierto === p.id} className="rounded-lg">
              <summary className="con-flecha flex min-h-12 cursor-pointer touch-manipulation items-center rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
                <span>
                  Registrar llegada<span className="sr-only"> del paquete de la unidad {p.unidad ?? "sin indicar"}</span>
                </span>
              </summary>
              <form action={registrarLlegada.bind(null, p.id)} className="space-y-3 pt-3">
                <DatosRepartidor condominioId={condominioId} />
                <details className="rounded-lg border border-line">
                  <summary className="con-flecha flex min-h-11 cursor-pointer touch-manipulation items-center px-3 text-sm font-semibold">
                    <span>También avisar a otras unidades (mismo envío)</span>
                  </summary>
                  <div className="p-3">
                    <SelectorUnidades validas={validas.filter((u) => u !== p.unidad)} bloqueadas={bloqueadas} name="unidades" />
                  </div>
                </details>
                <BotonEnvio className="min-h-12 w-full touch-manipulation rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Registrando…">
                  Guardar llegada y avisar<span className="sr-only"> a la unidad {p.unidad ?? "sin indicar"}</span>
                </BotonEnvio>
              </form>
            </details>
            {p.modo === "llamar" && (
              <form action={noContesto.bind(null, p.id)}>
                <BotonConfirmar mensaje={`¿Marcar como no recibido el paquete de la unidad ${p.unidad ?? "—"}? No se puede deshacer.`} etiqueta={`No contestó: unidad ${p.unidad ?? "sin indicar"}`} className="min-h-11 w-full touch-manipulation rounded-lg border border-mute bg-surface px-3 text-sm font-extrabold">
                  No contestó
                </BotonConfirmar>
              </form>
            )}
          </section>
        ))
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay entregas esperadas.</p>
      )}
      {total > MAXIMO && <p className="text-sm text-mute">Se muestran los {MAXIMO} más recientes de {total}.</p>}

      {!!recientes?.length && (
        <>
          <h2 className="text-lg">Recientes</h2>
          <ul className="space-y-2">
            {recientes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
                <span className="min-w-0 break-words">
                  Unidad {p.unidad ?? "—"} · {p.mensajeria ?? "Entrega"}
                  {p.llegada_en && <span className="block text-xs text-mute">{fechaHora(p.llegada_en)}</span>}
                </span>
                <Etiqueta tono={TONO[p.estado]}>{p.cierre_automatico ? "venció sin llegar" : p.estado.replace("_", " ")}</Etiqueta>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
