import Link from "next/link";
import { BotonEnvio, BuscadorTabla } from "../../componentes";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { Aviso, botonPrimario, campo, Titulo } from "../../ui";
import { actualizarUnidad, aplicarCuotaATodas, crearUnidad, importarUnidades } from "../../finanzas-acciones";

export default async function Unidades({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("unidades")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("numero", { ascending: true });

  // Orden natural: 2 antes que 10
  const unidades = [...(data ?? [])].sort((a, b) => a.numero.localeCompare(b.numero, "es", { numeric: true }));
  const activas = unidades.filter((u) => u.activa);
  const esperado = activas.reduce((s, u) => s + Number(u.cuota_mensual), 0);
  const sinCuota = activas.filter((u) => Number(u.cuota_mensual) === 0).length;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Unidades y cuotas</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/cobranza/bloqueadas" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Unidades bloqueadas
          </Link>
          <Link href="/admin/directorio" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Directorio
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <p className="text-sm font-semibold text-mute">Unidades activas</p>
          <p className="text-3xl font-extrabold">{activas.length}</p>
        </div>
        <div className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <p className="text-sm font-semibold text-mute">Cuotas mensuales esperadas</p>
          <p className="text-3xl font-extrabold">{mxn(esperado)}</p>
        </div>
        <div className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <p className="text-sm font-semibold text-mute">Sin cuota asignada</p>
          <p className={`text-3xl font-extrabold ${sinCuota ? "text-red" : ""}`}>{sinCuota}</p>
        </div>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <form action={importarUnidades} className="space-y-3 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Importar o actualizar varias unidades</h2>
          <p className="text-sm text-mute">
            Una por línea: <code>número; cuota</code> (también con coma o tabulador). Si la unidad ya existe, se actualiza su cuota. Puedes pegar dos columnas desde Excel.
          </p>
          <textarea name="lista" rows={6} placeholder={"1; 1850\n2; 1850\n3; 2100"} className={`${campo} py-2 font-mono text-sm`} />
          <BotonEnvio className={botonPrimario}>Importar</BotonEnvio>
        </form>

        <div className="space-y-6">
          <form action={crearUnidad} className="grid gap-3 border-2 border-navy bg-surface p-5 sm:grid-cols-3 sm:items-end">
            <h2 className="text-xl sm:col-span-3">Agregar una unidad</h2>
            <label className="block text-sm font-semibold">
              Número
              <input name="numero" required maxLength={40} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Cuota mensual
              <input name="cuota_mensual" type="number" min={0} step="0.01" defaultValue={0} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Coeficiente (%)
              <input name="coeficiente" type="number" min={0} step="0.00001" placeholder="opcional" className={campo} />
            </label>
            <BotonEnvio className={`${botonPrimario} sm:col-span-3`}>Agregar</BotonEnvio>
          </form>

          <form action={aplicarCuotaATodas} className="grid gap-3 border-2 border-navy bg-surface p-5 sm:grid-cols-[1fr_auto] sm:items-end">
            <h2 className="text-xl sm:col-span-2">La misma cuota para todas</h2>
            <label className="block text-sm font-semibold">
              Cuota mensual
              <input name="cuota_mensual" type="number" min={0} step="0.01" required className={campo} />
            </label>
            <BotonEnvio className={botonPrimario}>Aplicar a las activas</BotonEnvio>
          </form>
        </div>
      </div>

      <BuscadorTabla tabla="tabla-unidades" placeholder="Buscar unidad o propietario…" />
      <div id="tabla-unidades" className="overflow-x-auto border-2 border-navy bg-surface">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b-2 border-navy bg-track">
            <tr>
              {["Unidad", "Propietario", "Cuota mensual", "Coeficiente (%)", "Notas", "Activa", ""].map((h) => (
                <th key={h} className="p-3 font-extrabold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {unidades.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4 text-mute">
                  Aún no hay unidades. Impórtalas arriba o agrégalas una por una.
                </td>
              </tr>
            )}
            {unidades.map((u) => {
              const formId = `u-${u.id}`;
              return (
                <tr key={u.id} className="border-b border-line align-middle">
                  <td className="p-3 font-extrabold">
                    <form id={formId} action={actualizarUnidad.bind(null, u.id)} />
                    {u.numero}
                  </td>
                  <td className="p-2">
                    <input form={formId} name="propietario" defaultValue={u.propietario ?? ""} aria-label={`Propietario de la unidad ${u.numero}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="cuota_mensual" type="number" min={0} step="0.01" defaultValue={Number(u.cuota_mensual)} aria-label={`Cuota de la unidad ${u.numero}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="coeficiente" type="number" min={0} step="0.00001" defaultValue={u.coeficiente ?? ""} aria-label={`Coeficiente de la unidad ${u.numero}`} className={campo} />
                  </td>
                  <td className="p-2">
                    <input form={formId} name="notas" defaultValue={u.notas ?? ""} aria-label={`Notas de la unidad ${u.numero}`} className={campo} />
                  </td>
                  <td className="p-3">
                    <input form={formId} type="checkbox" name="activa" defaultChecked={u.activa} aria-label={`Unidad ${u.numero} activa`} className="size-5 accent-[#8cc56f]" />
                  </td>
                  <td className="p-2">
                    <button form={formId} className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">
                      Guardar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
