"use client";

import { useState } from "react";
import { campo } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";

/** Número de placa obligatorio; solo se omite si la caseta marca que la visita llega a pie (si `aPie` es null, no hay esa opción). */
/** Con `fotoPlaca`, también pide la foto de la placa, obligatoria salvo que llegue a pie. */
export function CampoPlaca({ aPie: textoAPie = "La visita llega a pie (sin vehículo)", fotoPlaca }: { aPie?: string | null; fotoPlaca?: { condominioId: string } }) {
  const [aPie, setAPie] = useState(false);
  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold">
        Número de placa (obligatorio)
        <input
          name="vehiculo"
          required={!aPie}
          disabled={aPie}
          minLength={5}
          maxLength={10}
          pattern="[A-Za-z0-9\- ]{5,10}"
          title="Escribe la placa con letras y números, por ejemplo ABC-123-D"
          autoCapitalize="characters"
          autoCorrect="off"
          placeholder={aPie ? "Llega a pie" : "Ej. ABC-123-D"}
          className={`${campo} uppercase disabled:opacity-60`}
        />
      </label>
      {textoAPie && <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input type="checkbox" name="a_pie" checked={aPie} onChange={(e) => setAPie(e.target.checked)} className="size-5 shrink-0 accent-[#8cc56f]" />
        {textoAPie}
      </label>}
      {fotoPlaca && !aPie && (
        <FotoInput name="foto_placa" condominioId={fotoPlaca.condominioId} carpeta="placas" etiqueta="Foto de la placa (obligatoria)" obligatoria="Falta la foto de la placa. Tómala antes de registrar la entrega." />
      )}
    </div>
  );
}
