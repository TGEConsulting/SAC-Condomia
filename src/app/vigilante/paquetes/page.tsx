import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { registrarPaqueteCaseta } from "../acciones";
import { BotonEnvio } from "@/app/admin/componentes";
import { SelectorUnidades } from "../selector-unidades";
import { DatosRepartidor } from "../datos-repartidor";

export default async function RegistrarPaquete({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  // El vigilante no puede leer la tabla de unidades (tiene datos del propietario); la función solo devuelve los números
  const { data } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  const validas = ((data ?? []) as string[]).map(String);
  const { count: esperados } = await supabase.from("paquetes").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "esperado");

  return (
    <>
      <h1 className="text-2xl">Paquetería</h1>
      <Link href="/vigilante/paquetes-esperados" className="flex min-h-14 touch-manipulation items-center justify-between gap-3 border-2 border-navy bg-surface px-4 font-extrabold active:bg-track">
        Paquetes esperados
        <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 px-2 ${esperados ? "border-navy bg-orange text-[#132c4b]" : "border-line bg-track text-mute"}`}>{esperados ?? 0}</span>
      </Link>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}

      <section className="space-y-3 rounded-xl border border-navy bg-surface p-4">
        <p className="text-sm text-mute">Registra un paquete que llegó a la caseta para una o más unidades. Se avisa a los residentes de cada unidad.</p>
        <form action={registrarPaqueteCaseta} className="space-y-3">
          <div>
            <p className="mb-1 text-sm font-semibold">Unidades</p>
            <SelectorUnidades validas={validas} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold">
              Mensajería
              <input name="mensajeria" placeholder="DHL, Estafeta…" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
            </label>
            <label className="block text-sm font-semibold">
              Guía
              <input name="guia" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Nota (opcional)
            <input name="nota" maxLength={200} placeholder="Caja grande, a nombre de…" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
          </label>
          <DatosRepartidor condominioId={condominioId} />
          <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-[#132c4b]" pendiente="Registrando…">Registrar y avisar</BotonEnvio>
        </form>
      </section>
    </>
  );
}
