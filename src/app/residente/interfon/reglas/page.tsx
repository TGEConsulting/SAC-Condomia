import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { esReglaCasa, nombreRegla, REGLA_INICIAL, reglasPara, TIPOS_REGLA, type ReglasDeCasa } from "@/lib/interfon";
import { BotonEnvio } from "@/app/admin/componentes";
import { AvisoSinLlamadas, cargarBloqueo, estaBloqueada } from "../../bloqueo";
import { Regreso } from "../../regreso";
import { Tarjeta } from "../../tarjeta";
import { guardarReglasCasa } from "../acciones";

export const metadata = { title: "Si nadie contesta · Residente" };

const NOMBRE_TIPO = Object.fromEntries(TIPOS_REGLA.map((t) => [t.motivo, t.titulo]));

/** Las reglas de la casa para cuando nadie contesta el interfón. Las ven todas las cuentas de la casa, con quién las cambió. */
export default async function ReglasCasa({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) redirect("/residente/interfon");
  const [{ data }, bloqueo] = await Promise.all([supabase.rpc("interfon_reglas_de_casa", { p_condominio: condominioId, p_unidad: unidad }), cargarBloqueo(supabase, condominioId, unidad)]);
  const leidas = data as ReglasDeCasa | null;
  // Una opción retirada ya no vale: esa casa está como si no hubiera elegido.
  const r = leidas && { ...leidas, reglas: leidas.reglas.map((x) => (esReglaCasa(x.regla) ? x : { ...x, regla: REGLA_INICIAL, por: null, cuando: null })) };
  return (
    <>
      <Regreso href="/residente/interfon">Caseta</Regreso>
      <h1 className="text-2xl">Si nadie contesta</h1>
      {estaBloqueada(bloqueo) && <AvisoSinLlamadas />}
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}
      {!r ? (
        <Tarjeta>
          <p className="text-mute">No se pudieron leer las reglas de tu casa. Vuelve a intentarlo.</p>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta titulo={`Reglas de la casa ${unidad}`}>
            <form key={JSON.stringify(r.reglas)} action={guardarReglasCasa} className="space-y-5">
              <p className="text-sm text-mute">Cuando la caseta llame y nadie de tu casa conteste, el vigilante verá lo que elijas aquí. Si alguien contesta, vale su respuesta. Mientras no elijas, no se deja pasar.</p>
              {r.reglas.map(({ motivo, regla, por, cuando }) => (
                <fieldset key={motivo} className="space-y-2">
                  <legend className="font-extrabold">{NOMBRE_TIPO[motivo]}</legend>
                  {reglasPara(motivo).map((x) => (
                    <label key={x} className="flex min-h-11 touch-manipulation items-center gap-3 rounded-lg border border-mute p-2 px-3 text-sm has-[:checked]:bg-green-soft has-[:checked]:font-semibold">
                      <input type="radio" name={motivo} value={x} required defaultChecked={x === regla} className="size-4 shrink-0 accent-green" />
                      {nombreRegla(x, motivo)}
                    </label>
                  ))}
                  {motivo !== "entrega" && <p className="text-xs text-mute">Con «Dejar pasar», entra cualquier persona que diga que viene a tu casa, sin que nadie la autorice. La caseta toma su identificación y su placa.</p>}
                  {motivo === "entrega" && <p className="text-xs text-mute">Con «Entregar en la puerta de mi casa», el repartidor entra y lo deja en tu puerta, haya o no alguien. La caseta toma su identificación y su placa.</p>}
                  {motivo === "entrega" && <p className="text-xs text-mute">Con «Recibirlo en caseta», el repartidor te espera en la caseta y tú recibes ahí tu paquete. El vigilante no lo recibe ni lo guarda, y nadie entra. Si nadie llega a recibirlo, el repartidor se lo lleva.</p>}
                  {motivo === "entrega" && <p className="text-xs text-mute">Si avisaste la entrega con «Llamar cuando llegue», manda ese aviso y no esta regla: si nadie contesta, no se recibe.</p>}
                  {cuando && <p className="text-xs text-mute">La eligió {por ?? "alguien de tu casa"} · {fechaHora(cuando)}</p>}
                </fieldset>
              ))}
              <BotonEnvio className="min-h-12 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-tinta-fija" pendiente="Guardando…">Guardar reglas</BotonEnvio>
              <p className="text-xs text-mute">Si tu casa tiene restricción por adeudo, la caseta no te llama y estas reglas no aplican: tus visitas, proveedores y entregas se atienden solo si acudes a la caseta.</p>
              <p className="text-xs text-mute">Cualquier cuenta de tu casa puede cambiarlas, y las demás reciben un aviso. La administración también las ve.</p>
            </form>
          </Tarjeta>
          {r.cambios.length > 0 && (
            <Tarjeta titulo="Últimos cambios">
              <ul className="divide-y divide-line text-sm">
                {r.cambios.map((c, i) => (
                  <li key={i} className="py-2">
                    <span className="block font-semibold">{NOMBRE_TIPO[c.motivo]}: {nombreRegla(c.regla, c.motivo).toLowerCase()}</span>
                    <span className="block text-mute">{c.por ?? "Una cuenta que ya no existe"} · {fechaHora(c.cuando)}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </>
      )}
    </>
  );
}
