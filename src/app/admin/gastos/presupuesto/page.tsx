import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { guardarPresupuesto } from "../../finanzas-acciones";
import { BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, Titulo } from "../../ui";

export const metadata = { title: "Presupuesto · Administración" };

const GRUPOS: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };

export default async function Presupuesto({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; anio?: string }>;
}) {
  const { ok, error, anio } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const a = Number(anio) >= 2020 && Number(anio) <= 2100 ? Number(anio) : Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4));
  const [{ data: categorias }, { data: pres }] = await Promise.all([
    supabase.from("categorias_gasto").select("id, nombre, tipo").eq("condominio_id", condominioId).eq("activa", true).order("orden"),
    supabase.from("presupuestos").select("categoria_id, monto_mensual").eq("condominio_id", condominioId).eq("anio", a),
  ]);
  const monto = new Map((pres ?? []).map((p) => [p.categoria_id, Number(p.monto_mensual)]));
  const totalMensual = [...monto.values()].reduce((s, v) => s + v, 0);

  return (
    <>
      <Link href="/admin/gastos" className="inline-flex min-h-11 items-center text-sm underline">
        ← Gastos
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Titulo>Presupuesto {a}</Titulo>
        <div className="flex items-center gap-2">
          <Link href={`/admin/gastos/presupuesto?anio=${a - 1}`} className="flex min-h-11 min-w-11 items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold" aria-label="Año anterior">
            ‹
          </Link>
          <Link href={`/admin/gastos/presupuesto?anio=${a + 1}`} className="flex min-h-11 min-w-11 items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold" aria-label="Año siguiente">
            ›
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Captura cuánto planeas gastar <strong>cada mes</strong> por categoría. En Finanzas → Presupuesto se compara contra el gasto real acumulado.
      </p>

      <form action={guardarPresupuesto.bind(null, a)} className="space-y-6">
        <div className="grid gap-6 md:grid-cols-3">
          {Object.entries(GRUPOS).map(([tipo, titulo]) => (
            <section key={tipo} className="space-y-3 border-2 border-navy bg-surface p-4">
              <h2 className="text-lg">{titulo}</h2>
              {(categorias ?? []).filter((c) => c.tipo === tipo).map((c) => (
                <label key={c.id} className="block text-sm font-semibold">
                  {c.nombre}
                  <input name={`cat_${c.id}`} type="number" min={0} step="0.01" inputMode="decimal" defaultValue={monto.get(c.id) ?? 0} className={campo} />
                </label>
              ))}
              {!(categorias ?? []).some((c) => c.tipo === tipo) && <p className="text-sm text-mute">Sin categorías activas.</p>}
            </section>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <BotonEnvio className={botonPrimario}>Guardar presupuesto</BotonEnvio>
          <p className="text-sm font-semibold">Total mensual guardado: {mxn(totalMensual)} · anual: {mxn(totalMensual * 12)}</p>
        </div>
      </form>
    </>
  );
}
