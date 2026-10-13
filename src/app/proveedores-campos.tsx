import { DIAS } from "@/lib/proveedores";

type Valores = {
  nombre?: string;
  empresa?: string | null;
  servicio?: string | null;
  telefono?: string | null;
  identificacion?: string | null;
  unidades?: string[];
  dias?: number[];
  hora_desde?: string;
  hora_hasta?: string;
  notas?: string | null;
};

const campo = "mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3";

/** Campos del proveedor autorizado, compartidos por el administrador y el vigilante. */
export function CamposProveedor({ v = {} }: { v?: Valores }) {
  const dias = v.dias ?? [0, 1, 2, 3, 4, 5, 6];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-semibold">
        Nombre de la persona
        <input name="nombre" required maxLength={120} defaultValue={v.nombre ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Empresa
        <input name="empresa" maxLength={120} defaultValue={v.empresa ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Servicio
        <input name="servicio" maxLength={120} placeholder="Jardinería, limpieza, gas…" defaultValue={v.servicio ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Teléfono
        <input name="telefono" inputMode="tel" maxLength={30} defaultValue={v.telefono ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold sm:col-span-2">
        Identificación (INE o número de gafete)
        <input name="identificacion" maxLength={60} defaultValue={v.identificacion ?? ""} className={campo} />
      </label>
      <label className="block text-sm font-semibold sm:col-span-2">
        Unidades que atiende (separadas por coma; vacío = áreas comunes o todas)
        <input name="unidades" placeholder="12, 13, 45" defaultValue={(v.unidades ?? []).join(", ")} className={campo} />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-semibold">Días permitidos</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {DIAS.map((d, i) => (
            <label key={d} className="flex min-h-11 items-center gap-2 rounded-lg border border-line bg-bg px-3 text-sm font-semibold">
              <input type="checkbox" name={`dia_${i}`} defaultChecked={dias.includes(i)} className="size-5 accent-[#8cc56f]" />
              {d}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-semibold">
        Entrada desde
        <input name="hora_desde" type="time" required defaultValue={(v.hora_desde ?? "07:00").slice(0, 5)} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Hasta
        <input name="hora_hasta" type="time" required defaultValue={(v.hora_hasta ?? "19:00").slice(0, 5)} className={campo} />
      </label>
      <label className="block text-sm font-semibold sm:col-span-2">
        Notas (opcional)
        <input name="notas" maxLength={300} defaultValue={v.notas ?? ""} className={campo} />
      </label>
    </div>
  );
}
