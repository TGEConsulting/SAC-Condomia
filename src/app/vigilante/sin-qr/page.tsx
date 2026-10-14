import { botonPrimario, campo } from "@/app/admin/ui";
import { contextoRol } from "@/lib/contexto";
import { FotoInput } from "@/app/foto-input";
import { visitaSinQr } from "../acciones";

export default async function SinQr({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const { condominioId } = await contextoRol(["vigilante"]);
  return (
    <>
      <h1 className="text-2xl">Visita sin QR</h1>
      {ok && <p role="status" className="bg-green-soft p-3 font-semibold">Entrada registrada en la bitácora.</p>}
      <form action={visitaSinQr} className="space-y-3 border-2 border-navy bg-surface p-4">
        <label className="block text-sm font-semibold">
          Nombre del visitante
          <input name="visitante" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Unidad que visita
          <input name="unidad" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Vehículo (opcional)
          <input name="vehiculo" className={campo} />
        </label>
        <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa (opcional)" />
        <p className="text-xs text-mute">Confirma con el residente antes de permitir el acceso.</p>
        <button className={`${botonPrimario} w-full`}>Registrar entrada</button>
      </form>
    </>
  );
}
