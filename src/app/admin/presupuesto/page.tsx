import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { VistaPresupuesto } from "@/app/finanzas/vistas";
import { crearCategoriaPresupuesto, guardarPresupuesto } from "../finanzas-acciones";
import { BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, Titulo } from "../ui";

export const metadata = { title: "Presupuesto · Administración" };

const GRUPOS: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };

/** Presupuesto: el avance (contra gasto real y cobranza supuesta) y la captura, en un solo módulo debajo de Finanzas. */
export default async function Presupuesto({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; anio?: string; vista?: string }>;
}) {
  const { ok, error, anio, vista } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const a = Number(anio) >= 2020 && Number(anio) <= 2100 ? Number(anio) : Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4));
  const captura = vista === "captura";
  const enlace = (v: "avance" | "captura", anioDestino = a) => `/admin/presupuesto?vista=${v}&anio=${anioDestino}`;
  const pestana = (v: "avance" | "captura", texto: string) => {
    const activa = (v === "captura") === captura;
    return (
      <Link
        href={enlace(v)}
        aria-current={activa ? "page" : undefined}
        className={`flex min-h-11 touch-manipulation items-center border-2 border-navy px-4 font-extrabold active:brightness-95 ${activa ? "bg-green text-tinta-fija shadow-[inset_0_-4px_0_var(--tinta-fija)]" : "bg-surface"}`}
      >
        {texto}
      </Link>
    );
  };

  let cuerpo: React.ReactNode;
  if (captura) {
    const [{ data: categorias }, { data: pres }] = await Promise.all([
      supabase.from("categorias_gasto").select("id, nombre, tipo").eq("condominio_id", condominioId).eq("activa", true).order("orden"),
      supabase.from("presupuestos").select("categoria_id, monto_mensual").eq("condominio_id", condominioId).eq("anio", a),
    ]);
    const monto = new Map((pres ?? []).map((p) => [p.categoria_id, Number(p.monto_mensual)]));
    const totalMensual = [...monto.values()].reduce((s, v) => s + v, 0);
    cuerpo = (
      <>
        <p className="max-w-3xl text-sm text-mute">
          Captura cuánto planeas gastar <strong>cada mes</strong> por categoría. Al guardar, el avance se actualiza con estas cantidades.
        </p>
        <form action={guardarPresupuesto.bind(null, a)} className="space-y-6">
          <div className="grid gap-6 md:grid-cols-3">
            {Object.entries(GRUPOS).map(([tipo, titulo]) => {
              const delGrupo = (categorias ?? []).filter((c) => c.tipo === tipo);
              const subtotal = delGrupo.reduce((s, c) => s + (monto.get(c.id) ?? 0), 0);
              return (
                <section key={tipo} className="space-y-3 border-2 border-navy bg-surface p-4">
                  <h2 className="text-lg">{titulo}</h2>
                  {delGrupo.map((c) => (
                    <label key={c.id} className="block text-sm font-semibold">
                      {c.nombre}
                      <input name={`cat_${c.id}`} type="number" min={0} step="0.01" inputMode="decimal" defaultValue={monto.get(c.id) ?? 0} className={campo} />
                    </label>
                  ))}
                  {delGrupo.length === 0 ? (
                    <p className="text-sm text-mute">Sin categorías activas.</p>
                  ) : (
                    <p className="border-t border-line pt-2 text-sm font-extrabold">Total guardado: {mxn(subtotal)} al mes</p>
                  )}
                </section>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <BotonEnvio className={botonPrimario}>Guardar presupuesto</BotonEnvio>
            <p className="text-sm font-semibold">
              Total mensual guardado: {mxn(totalMensual)} · anual: {mxn(totalMensual * 12)}
            </p>
          </div>
        </form>
        <form action={crearCategoriaPresupuesto.bind(null, a)} className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
          <h2 className="text-lg md:col-span-4">Agregar categoría</h2>
          <p className="-mt-2 text-sm text-mute md:col-span-4">
            Se crea la categoría de gasto (también aparece en Gastos para registrar) con su presupuesto mensual de {a}. Guarda antes los cambios de arriba.
          </p>
          <label className="block text-sm font-semibold">
            Nombre
            <input name="nombre" required minLength={2} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Tipo
            <select name="tipo" className={campo}>
              <option value="fijo">Gasto fijo</option>
              <option value="variable">Gasto variable</option>
              <option value="otro">Otros egresos</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Presupuesto mensual
            <input name="monto" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={0} className={campo} />
          </label>
          <BotonEnvio className={botonPrimario} pendiente="Agregando…">
            Agregar
          </BotonEnvio>
        </form>
      </>
    );
  } else {
    cuerpo = <VistaPresupuesto supabase={supabase} condominioId={condominioId} anio={a} />;
  }

  return (
    <div className="@container space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Titulo>Presupuesto {a}</Titulo>
        <div className="flex items-center gap-2">
          <Link href={enlace(captura ? "captura" : "avance", a - 1)} className="flex min-h-11 min-w-11 items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold" aria-label="Año anterior">
            ‹
          </Link>
          <Link href={enlace(captura ? "captura" : "avance", a + 1)} className="flex min-h-11 min-w-11 items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold" aria-label="Año siguiente">
            ›
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />
      <nav aria-label="Presupuesto" className="flex flex-wrap gap-2">
        {pestana("avance", "Avance")}
        {pestana("captura", "Capturar")}
      </nav>
      {cuerpo}
    </div>
  );
}
