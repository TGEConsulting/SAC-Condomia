import { FotoInput } from "@/app/foto-input";
import { campo } from "@/app/admin/ui";
import { CampoPlaca } from "./sin-qr/campo-placa";

/** Registro de la persona que entrega o da el servicio (todo obligatorio): nombre y apellido, foto de su INE y, si llega en vehículo, placa y foto de la placa. */
export function DatosRepartidor({ condominioId }: { condominioId: string }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-extrabold">Registro de la persona</legend>
      <label className="block text-sm font-semibold">
        Nombre y apellido (obligatorio)
        <input name="repartidor" required minLength={5} maxLength={80} pattern="\s*\S{2,}(\s+\S{2,})+\s*" title="Escribe nombre y apellido, por ejemplo Juan Pérez" autoComplete="off" autoCapitalize="words" placeholder="Ej. Juan Pérez" className={campo} />
      </label>
      <CampoPlaca aPie="La persona llega a pie (sin vehículo)" fotoPlaca={{ condominioId }} />
      <div className="space-y-1">
        <FotoInput name="foto_ine" condominioId={condominioId} carpeta="identificaciones" etiqueta="Foto de la INE (obligatoria)" obligatoria="Falta la foto de la INE de la persona. Tómala antes de registrar la entrega." />
        <p className="text-xs text-mute">La foto de la INE solo la ve el administrador.</p>
      </div>
    </fieldset>
  );
}
