import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { BotonConfirmar, BotonEnvio, BuscadorTabla } from "@/app/admin/componentes";
import { noContesto, registrarLlegada } from "../acciones";
import { SelectorUnidades } from "../selector-unidades";
import { DatosRepartidor } from "../datos-repartidor";
import { Regreso } from "../regreso";
import { CASA_BLOQUEADA } from "@/lib/interfon";
import { moduloActivo } from "@/lib/modulos";
import { Renglon, Renglones } from "@/app/renglon";
import { cierreEntrega } from "@/lib/entregas";

export const metadata = { title: "Entregas esperadas · Vigilancia" };

const MODO: Record<string, string> = {
  puerta: "Autorizó entrega en su puerta",
  vigilancia: "Atenderá a la paquetería en vigilancia. No recibir el paquete.",
  llamar: "Llamar al residente cuando llegue",
};

/** Lo mismo en dos palabras, para el renglón. */
const MODO_CORTO: Record<string, string> = { puerta: "En su puerta", vigilancia: "No recibir", llamar: "Llamar" };

const TONO: Record<string, string> = { recibido: "azul", entregado: "verde", no_recibido: "rojo" };
const ESTADO: Record<string, string> = { recibido: "Recibido", entregado: "Entregado", no_recibido: "No recibido" };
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
        <>
        {esperados.length > 5 && <BuscadorTabla tabla="lista-entregas" placeholder="Buscar unidad, empresa o guía…" />}
        <Renglones id="lista-entregas">
        {esperados.map((p) => (
          <Renglon
            key={p.id}
            id={`paquete-${p.id}`}
            abierto={esperados.length === 1 || (enTarjeta && abierto === p.id)}
            titulo={`Unidad ${p.unidad ?? "—"}`}
            detalle={p.mensajeria ?? "Empresa sin indicar"}
            estado={<Etiqueta tono={p.modo === "vigilancia" ? "ambar" : p.modo === "llamar" ? "azul" : "verde"}>{MODO_CORTO[p.modo] ?? "Sin modo"}</Etiqueta>}
          >
            <div className="space-y-2">
            <p className="break-all text-mute">
              Guía: {p.guia ? <span className="font-mono">{p.guia}</span> : "sin guía"}
              {p.fecha_estimada && ` · se espera el ${fechaCorta(`${p.fecha_estimada}T12:00:00`)}`}
            </p>
            {/* La avisó antes de quedar bloqueada: no se le llama. */}
            {conInterfon && bloqueadas.includes(p.unidad ?? "") ? <p className="rounded-lg bg-red-soft p-2 text-sm font-semibold">{CASA_BLOQUEADA}</p> : <p className={`rounded-lg p-2 text-sm font-semibold ${p.modo === "vigilancia" ? "bg-amber-soft text-amber" : "bg-blue-soft text-blue"}`}>{p.modo === "llamar" && conInterfon ? "Llama a la casa desde Condomia. Si no contesta, no se recibe." : MODO[p.modo]}</p>}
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
            </div>
          </Renglon>
        ))}
        </Renglones>
        </>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay entregas esperadas.</p>
      )}
      {total > MAXIMO && <p className="text-sm text-mute">Se muestran los {MAXIMO} más recientes de {total}.</p>}

      {!!recientes?.length && (
        <>
          <h2 className="text-lg">Recientes</h2>
          <Renglones>
            {recientes.map((p) => (
              <Renglon
                key={p.id}
                titulo={`Unidad ${p.unidad ?? "—"}`}
                detalle={p.mensajeria ?? "Entrega"}
                estado={<Etiqueta tono={cierreEntrega(p)?.tono ?? TONO[p.estado]}>{cierreEntrega(p)?.texto ?? ESTADO[p.estado] ?? p.estado}</Etiqueta>}
              >
                <p>{p.llegada_en ? `Llegó el ${fechaHora(p.llegada_en)}.` : "Sin hora de llegada registrada."}</p>
                <p className="break-all">Guía: {p.guia ?? "sin guía"}</p>
                {MODO[p.modo] && <p className="text-mute">{MODO[p.modo]}</p>}
                {p.cierre_comentario && <p className="text-mute">{p.cierre_comentario}</p>}
              </Renglon>
            ))}
          </Renglones>
        </>
      )}
    </>
  );
}
