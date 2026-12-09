import { botonPrimario, campo } from "@/app/admin/ui";
import { contextoRol } from "@/lib/contexto";
import { FotoInput } from "@/app/foto-input";
import { BotonEnvio } from "@/app/admin/componentes";
import { visitaSinQr } from "../acciones";
import { EnvioAlCompletarFotos } from "./envio-automatico";
import { CampoPlaca } from "./campo-placa";

export default async function SinQr({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { condominioId } = await contextoRol(["vigilante"]);
  return (
    <>
      <h1 className="text-2xl">Visita sin QR</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada en la bitácora.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error}</p>}
      <form action={visitaSinQr} className="space-y-3 border-2 border-navy bg-surface p-4">
        <label className="block text-sm font-semibold">
          Nombre y apellido del visitante (obligatorio)
          <input name="visitante" required minLength={5} maxLength={80} pattern="\s*\S{2,}(\s+\S{2,})+\s*" title="Escribe nombre y apellido, por ejemplo Juan Pérez" autoComplete="off" autoCapitalize="words" placeholder="Ej. Juan Pérez" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Número de casa que visita (obligatorio)
          <input name="unidad" required inputMode="numeric" pattern="[0-9]{1,3}" maxLength={3} placeholder="Solo el número de casa, ej. 53" title="Escribe solo el número de casa, sin letras" className={campo} />
          <span className="mt-1 block text-xs font-normal text-mute">Solo el número de casa (sin letras ni comas): así le llega el aviso al residente.</span>
        </label>
        <CampoPlaca />
        <div className="space-y-1 rounded-lg border border-line p-3">
          <FotoInput name="foto_ine" condominioId={condominioId} carpeta="identificaciones" etiqueta="Foto de la INE del visitante (obligatoria)" />
          <p className="text-xs text-mute">Sin la foto no se puede registrar la entrada. La foto de la INE solo la ve el administrador.</p>
        </div>
        <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa" />
        <EnvioAlCompletarFotos campos={["foto_ine", "foto_placa"]} />
        <p className="text-xs text-mute">Confirma con el residente antes de permitir el acceso. Al tomar la foto de la INE y la de la placa, la entrada se guarda sola; si la visita llega a pie, toca «Registrar entrada».</p>
        <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Registrando…">Registrar entrada</BotonEnvio>
      </form>
    </>
  );
}
