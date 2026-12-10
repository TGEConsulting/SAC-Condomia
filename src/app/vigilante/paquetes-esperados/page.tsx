import { contextoRol } from "@/lib/contexto";
import { fechaCorta, fechaHora } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { noContesto, registrarLlegada } from "../acciones";
import { SelectorUnidades } from "../selector-unidades";
import { DatosRepartidor } from "../datos-repartidor";

const MODO: Record<string, string> = {
  puerta: "Autorizó entrega en su puerta",
  vigilancia: "Atenderá a la paquetería en vigilancia. No recibir el paquete.",
  llamar: "Llamar al residente cuando llegue",
};

const TONO: Record<string, string> = { recibido: "azul", entregado: "verde", no_recibido: "rojo" };

export default async function PaquetesEsperados({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const [{ data: esperados }, { data: recientes }, { data: unidades }] = await Promise.all([
    supabase.from("paquetes").select("*").eq("condominio_id", condominioId).eq("estado", "esperado").order("creado_en", { ascending: false }),
    supabase.from("paquetes").select("*").eq("condominio_id", condominioId).neq("estado", "esperado").order("llegada_en", { ascending: false }).limit(8),
    supabase.rpc("numeros_de_unidad", { p_condominio: condominioId }),
  ]);
  const validas = ((unidades ?? []) as string[]).map(String);

  return (
    <>
      <h1 className="flex items-center justify-between text-2xl">
        Paquetes esperados
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-[#132c4b]">{esperados?.length ?? 0}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error === "1" ? "No se pudo registrar: el paquete ya no está esperado. Recarga la pantalla." : error}</p>}

      {esperados?.length ? (
        esperados.map((p) => (
          <section key={p.id} className="space-y-2 rounded-xl border border-line bg-surface p-4 shadow-[0_6px_16px_rgb(19_44_75/0.1)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-extrabold">Unidad {p.unidad ?? "—"}</p>
                <p className="text-sm">{p.mensajeria ?? "Mensajería sin indicar"}</p>
                <p className="font-mono text-xs text-mute">{p.guia ?? "Sin guía"}</p>
              </div>
              {p.fecha_estimada && <span className="text-xs text-mute">Estimado {fechaCorta(`${p.fecha_estimada}T12:00:00`)}</span>}
            </div>
            <p className={`rounded-lg p-2 text-sm font-semibold ${p.modo === "vigilancia" ? "bg-amber-soft text-amber" : "bg-blue-soft text-blue"}`}>{MODO[p.modo]}</p>
            <form action={registrarLlegada.bind(null, p.id)} className="space-y-2">
              <details className="rounded-lg border border-line">
                <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold">También avisar a otras unidades (mismo envío)</summary>
                <div className="p-3">
                  <SelectorUnidades validas={validas} name="unidades" />
                </div>
              </details>
              <DatosRepartidor condominioId={condominioId} />
              <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-[#132c4b]" pendiente="Registrando…">Registrar llegada</BotonEnvio>
            </form>
            {p.modo === "llamar" && (
              <form action={noContesto.bind(null, p.id)}>
                <BotonConfirmar mensaje="¿Marcar el paquete como no recibido? No se puede deshacer." className="min-h-11 w-full rounded-lg border border-navy px-3 text-sm font-extrabold">No contestó</BotonConfirmar>
              </form>
            )}
          </section>
        ))
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay paquetes esperados.</p>
      )}

      {!!recientes?.length && (
        <>
          <h2 className="text-lg">Recientes</h2>
          <ul className="space-y-2">
            {recientes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
                <span>
                  Unidad {p.unidad ?? "—"} · {p.mensajeria ?? "Paquete"}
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
