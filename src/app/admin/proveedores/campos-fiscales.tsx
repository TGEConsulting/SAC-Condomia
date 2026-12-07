import { ArchivoInput } from "@/app/foto-input";

export type Fiscales = {
  razon_social: string | null;
  rfc: string | null;
  banco: string | null;
  titular: string | null;
  clabe: string | null;
  cuenta: string | null;
  constancia_fiscal: string | null;
  opinion_cumplimiento: string | null;
  caratula_bancaria: string | null;
};

const campo = "mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 font-normal";

/** Documentos fiscales y datos bancarios del proveedor. Solo los ve y captura la administración. */
export function CamposFiscales({ condominioId, v, urls }: { condominioId: string; v?: Fiscales | null; urls?: Map<string, string> }) {
  const url = (ruta: string | null | undefined) => (ruta ? urls?.get(ruta) : undefined);
  return (
    <>
      <fieldset className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
        <legend className="text-base font-extrabold">Datos y documentos fiscales</legend>
        <label className="block text-sm font-semibold">
          Razón social
          <input name="razon_social" maxLength={160} defaultValue={v?.razon_social ?? ""} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          RFC
          <input name="rfc" maxLength={13} autoCapitalize="characters" spellCheck={false} defaultValue={v?.rfc ?? ""} className={`${campo} uppercase`} />
        </label>
        <ArchivoInput name="constancia_fiscal" condominioId={condominioId} carpeta="proveedores" etiqueta="Constancia de situación fiscal" actual={url(v?.constancia_fiscal)} />
        <ArchivoInput name="opinion_cumplimiento" condominioId={condominioId} carpeta="proveedores" etiqueta="Opinión de cumplimiento (SAT)" actual={url(v?.opinion_cumplimiento)} />
      </fieldset>
      <fieldset className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
        <legend className="text-base font-extrabold">Datos bancarios para el pago</legend>
        <label className="block text-sm font-semibold">
          Banco
          <input name="banco" maxLength={80} defaultValue={v?.banco ?? ""} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Titular de la cuenta
          <input name="titular" maxLength={160} defaultValue={v?.titular ?? ""} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          CLABE interbancaria (18 dígitos)
          <input name="clabe" inputMode="numeric" maxLength={22} spellCheck={false} defaultValue={v?.clabe ?? ""} className={`${campo} tabular-nums`} />
        </label>
        <label className="block text-sm font-semibold">
          Número de cuenta (opcional)
          <input name="cuenta" inputMode="numeric" maxLength={30} defaultValue={v?.cuenta ?? ""} className={`${campo} tabular-nums`} />
        </label>
        <div className="sm:col-span-2">
          <ArchivoInput name="caratula_bancaria" condominioId={condominioId} carpeta="proveedores" etiqueta="Carátula del estado de cuenta" actual={url(v?.caratula_bancaria)} />
        </div>
      </fieldset>
    </>
  );
}
