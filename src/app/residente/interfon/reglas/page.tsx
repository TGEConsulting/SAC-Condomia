import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { esReglaCasa, nombreRegla, REGLA_INICIAL, reglasPara, TIPOS_REGLA, type ReglasDeCasa } from "@/lib/interfon";
import { BotonEnvio } from "@/app/admin/componentes";
import { EncabezadoInterfon } from "@/app/interfon/encabezado";
import { AvisoSinLlamadas, cargarBloqueo, estaBloqueada } from "../../bloqueo";
import { Tarjeta } from "../../tarjeta";
import { guardarReglasCasa } from "../acciones";

/** Si la cuenta no tiene nombre, la base devuelve su correo: no se enseña a las demás cuentas. */
const quien = (por: string | null | undefined, siNo: string) => (!por || por.includes("@") ? siNo : por);

export const metadata = { title: "Si nadie contesta · Residente" };

const NOMBRE_TIPO = Object.fromEntries(TIPOS_REGLA.map((t) => [t.motivo, t.titulo]));

/** Las reglas de la casa para cuando nadie contesta el interfón. Las ven todas las cuentas de la casa, con quién las cambió. */
export default async function ReglasCasa({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) redirect("/residente/interfon");
  const [{ data }, bloqueo] = await Promise.all([
    supabase.rpc("interfon_reglas_de_casa", { p_condominio: condominioId, p_unidad: unidad }),
    cargarBloqueo(supabase, condominioId, unidad),
  ]);
  const leidas = data as ReglasDeCasa | null;
  // Una opción retirada ya no vale: esa casa está como si no hubiera elegido.
  const r = leidas && { ...leidas, reglas: leidas.reglas.map((x) => (esReglaCasa(x.regla) ? x : { ...x, regla: REGLA_INICIAL, por: null, cuando: null })) };
  return (
    <>
      <EncabezadoInterfon volver="/residente/interfon/llamadas" etiquetaVolver="Llamadas y avisos" titulo="Si nadie contesta" subtitulo={`Casa ${unidad}`} />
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
                  <details className="text-sm text-mute">
                    <summary className="con-flecha flex min-h-11 cursor-pointer items-center font-semibold text-navy">¿Qué significa cada opción?</summary>
                    <ul className="list-disc space-y-1 pl-5">
                      {motivo !== "entrega" && <li>«Dejar pasar»: entra quien diga que viene a tu casa, sin que nadie lo autorice. La caseta anota su identificación y su placa.</li>}
                      {motivo === "entrega" && <li>«Entregar en la puerta»: el repartidor entra y lo deja en tu puerta. La caseta anota su identificación y su placa.</li>}
                      {motivo === "entrega" && <li>«Recibirlo en caseta»: el repartidor te espera en la caseta y tú lo recibes ahí. El vigilante no lo guarda.</li>}
                      {motivo === "entrega" && <li>Si avisaste la entrega con «Llamar cuando llegue», vale ese aviso y no esta regla.</li>}
                    </ul>
                  </details>
                  {cuando && <p className="text-sm text-mute">La eligió {quien(por, "alguien de tu casa")} · {fechaHora(cuando)}</p>}
                </fieldset>
              ))}
              <BotonEnvio className="min-h-12 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-tinta-fija" pendiente="Guardando…">Guardar reglas</BotonEnvio>
              <p className="text-sm text-mute">Cualquier cuenta de tu casa puede cambiarlas y las demás reciben un aviso. Si tu casa está bloqueada por adeudo, la caseta no te llama y estas reglas no aplican: tus visitas, proveedores y entregas se atienden solo si acudes a la caseta.</p>
            </form>
          </Tarjeta>
          {r.cambios.length > 0 && (
            <Tarjeta titulo="Últimos cambios">
              <ul className="divide-y divide-line text-sm">
                {r.cambios.map((c, i) => (
                  <li key={i} className="py-2">
                    <span className="block font-semibold">{NOMBRE_TIPO[c.motivo]}: {nombreRegla(c.regla, c.motivo).toLowerCase()}</span>
                    <span className="block text-mute">{quien(c.por, c.por ? "Alguien de tu casa" : "Una cuenta que ya no existe")} · {fechaHora(c.cuando)}</span>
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
