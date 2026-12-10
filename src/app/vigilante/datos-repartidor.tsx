import { FotoInput } from "@/app/foto-input";
import { campo } from "@/app/admin/ui";
import { CampoPlaca } from "./sin-qr/campo-placa";

/** Datos de quien entrega un paquete: nombre y apellido, placa, foto de su INE (obligatoria) y foto de la placa. */
export function DatosRepartidor({ condominioId }: { condominioId: string }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-extrabold">Repartidor</legend>
      <label className="block text-sm font-semibold">
        Nombre y apellido del repartidor (obligatorio)
        <input name="repartidor" required minLength={5} maxLength={80} pattern="\s*\S{2,}(\s+\S{2,})+\s*" title="Escribe nombre y apellido, por ejemplo Juan Pérez" autoComplete="off" autoCapitalize="words" placeholder="Ej. Juan Pérez" className={campo} />
      </label>
      <CampoPlaca aPie="El repartidor llega a pie (sin vehículo)" />
      <div className="space-y-1">
        <FotoInput name="foto_ine" condominioId={condominioId} carpeta="identificaciones" etiqueta="Foto de la INE del repartidor (obligatoria)" obligatoria="Falta la foto de la INE del repartidor. Tómala antes de registrar el paquete." />
        <p className="text-xs text-mute">La foto de la INE solo la ve el administrador.</p>
      </div>
      <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa" />
    </fieldset>
  );
}
