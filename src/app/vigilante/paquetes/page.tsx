import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { registrarPaqueteCaseta } from "../acciones";
import { BotonEnvio } from "@/app/admin/componentes";
import { SelectorUnidades } from "../selector-unidades";
import { DatosRepartidor } from "../datos-repartidor";
import { Regreso } from "../regreso";
import { llamadaSinRespuesta, llamadaVigente } from "@/app/interfon/datos";
import { MODO_ENTREGA } from "@/lib/entregas";
import { recordatorioRegistro } from "@/lib/interfon";

export const metadata = { title: "Entregas / Servicios · Vigilancia" };

export default async function RegistrarPaquete({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; llamada?: string; sin_respuesta?: string }> }) {
  const { ok, error, llamada: llamadaId, sin_respuesta: perdidaId } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  // El vigilante no puede leer la tabla de unidades (tiene datos del propietario); la función solo devuelve los números
  const { data } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  const validas = ((data ?? []) as string[]).map(String);
  // Viene de una llamada del interfón: solo si esa casa la autorizó se llenan la unidad y la autorización.
  const llamada = llamadaId ? await llamadaVigente(supabase, condominioId, llamadaId) : null;
  // Nadie contestó y la regla permite recibirla: queda como no autorizada por la casa.
  const perdida = !llamada && perdidaId ? await llamadaSinRespuesta(supabase, condominioId, perdidaId) : null;
  // Regla de la casa: se recibe en caseta. La casa y el modo quedan fijos; el servidor los vuelve a poner al guardar.
  const enCaseta = perdida?.regla === "caseta";
  // Las unidades bloqueadas por adeudo no reciben paquetería: se avisa al agregarlas, antes de tomar las fotos.
  const { data: adeudo } = await supabase.rpc("unidades_bloqueadas_caseta", { p_condominio: condominioId });
  const bloqueadas = (Array.isArray(adeudo) ? adeudo : []).map(String);
  const { data: listaEsperadas, count: esperados } = await supabase.from("paquetes").select("unidad, mensajeria, modo", { count: "exact" }).eq("condominio_id", condominioId).eq("estado", "esperado").limit(200);
  // Entregas que autorizó el residente, por unidad: se avisa al vigilante si elige una de esas unidades.
  const esperadasPorUnidad: Record<string, string[]> = {};
  for (const e of listaEsperadas ?? []) {
    if (!e.unidad) continue;
    (esperadasPorUnidad[e.unidad] ??= []).push(`${e.mensajeria ?? "empresa sin indicar"} (${(MODO_ENTREGA[e.modo ?? ""] ?? "sin modo").toLowerCase()})`);
  }

  return (
    <>
      <Regreso />
      <h1 className="text-2xl">Entregas / Servicios</h1>
      <Link href="/vigilante/paquetes-esperados" className="flex min-h-14 touch-manipulation items-center justify-between gap-3 border-2 border-navy bg-surface px-4 font-extrabold active:bg-track">
        Entregas esperadas
        <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 px-2 ${esperados ? "border-navy bg-orange text-tinta-fija" : "border-line bg-track text-mute"}`}>{esperados ?? 0}</span>
      </Link>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}

      <section className="space-y-3 rounded-xl border border-navy bg-surface p-4">
        <p className="text-sm text-mute">Registra lo que llegó a la caseta para una o más unidades: un paquete, comida a domicilio o una compañía de servicios (Telmex, CFE, gas, agua, internet…). Se avisa a los residentes de cada unidad.</p>
        <form action={registrarPaqueteCaseta} className="space-y-3">
          {llamada ? (
            <>
              <input type="hidden" name="llamada" value={llamada.id} />
              <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">La casa {llamada.unidad} autorizó esta entrega: {llamada.visitante}.</p>
            </>
          ) : (
            <div>
              {perdida && (
                <p role="status" className="mb-3 rounded-lg bg-amber-soft p-3 text-sm font-semibold">
                  La casa {perdida.unidad} no contestó: {perdida.visitante}. {recordatorioRegistro(perdida)} Queda como no autorizada por la casa.
                  <input type="hidden" name="sin_respuesta" value={perdida.id} />
                </p>
              )}
              {enCaseta ? (
                <input type="hidden" name="unidades" value={perdida.unidad} />
              ) : (
                <>
                  <p className="mb-1 text-sm font-semibold">Unidades (obligatorio)</p>
                  <SelectorUnidades validas={validas} bloqueadas={bloqueadas} requerida esperadas={esperadasPorUnidad} inicial={perdida ? [perdida.unidad] : undefined} />
                </>
              )}
            </div>
          )}
          <label className="block text-sm font-semibold">
            Empresa
            <input name="mensajeria" maxLength={60} autoComplete="off" placeholder="DHL, Uber Eats, Telmex, CFE…" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            Guía (si aplica)
            <input name="guia" maxLength={60} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 font-mono font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            Nota (opcional)
            <input name="nota" maxLength={200} placeholder="Caja grande, pedido de comida, instalación…" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 font-normal" />
          </label>
          {!llamada && !perdida && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">¿El residente autorizó la entrega? (obligatorio)</legend>
              <div className="grid grid-cols-2 gap-2">
                {[["si", "Sí, autorizada"], ["no", "No autorizada"]].map(([v, t]) => (
                  <label key={v} className="flex min-h-11 items-center gap-2 rounded-lg border border-mute bg-surface p-2 text-sm has-[:checked]:bg-green-soft has-[:checked]:font-semibold">
                    <input type="radio" name="autorizada" value={v} required className="size-4 shrink-0 accent-green" />
                    {t}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {enCaseta && <input type="hidden" name="modo" value="vigilancia" />}
          {!enCaseta && <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Modo de entrega (obligatorio)</legend>
            {Object.entries(MODO_ENTREGA).map(([v, t]) => (
              <label key={v} className="flex min-h-11 items-center gap-2 rounded-lg border border-mute bg-surface p-2 text-sm has-[:checked]:bg-green-soft has-[:checked]:font-semibold">
                <input type="radio" name="modo" value={v} required className="size-4 shrink-0 accent-green" />
                {t}
              </label>
            ))}
          </fieldset>}
          <DatosRepartidor condominioId={condominioId} />
          <BotonEnvio className="min-h-12 w-full touch-manipulation rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Registrando…">Registrar y avisar</BotonEnvio>
        </form>
      </section>
    </>
  );
}
