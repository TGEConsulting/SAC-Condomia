import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";

export const metadata = { title: "Unidades bloqueadas · Vigilancia" };

/** Unidades bloqueadas por adeudo: la caseta solo ve el número de casa, no los saldos. */
export default async function UnidadesBloqueadas() {
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const { data, error } = await supabase.rpc("unidades_bloqueadas_caseta", { p_condominio: condominioId });
  const unidades = (data ?? []) as string[];

  return (
    <>
      <Link href="/vigilante" className="inline-flex min-h-11 items-center text-sm underline">
        ← Inicio
      </Link>
      <h1 className="flex items-center justify-between text-2xl">
        Unidades bloqueadas
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-tinta-fija">{unidades.length}</span>
      </h1>
      <p className="text-sm text-mute">Estas casas no pueden generar pases de visita ni recibir paquetería. La lista se actualiza sola cuando se ponen al corriente.</p>
      {moduloActivo(condominio.modulos, "interfon") && (
        <p className="rounded-lg bg-amber-soft p-3 text-sm font-semibold">A estas casas no se les llama. Sus visitas, proveedores y entregas se atienden solo si el residente acude a la caseta.</p>
      )}
      {error ? (
        <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo consultar la lista. Intenta de nuevo o avisa a la administración.</p>
      ) : unidades.length ? (
        <ul className="grid grid-cols-3 gap-2">
          {unidades.map((u) => (
            <li key={u} className="flex min-h-14 items-center justify-center rounded-xl border border-line bg-surface p-2 text-center text-lg font-extrabold">
              Casa {u}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay unidades bloqueadas.</p>
      )}
    </>
  );
}
