import { contextoRol } from "@/lib/contexto";
import { PanelFinanzas } from "@/app/finanzas/vistas";

export default async function FinanzasComite({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; anio?: string }>;
}) {
  const { vista, anio } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["comite"]);
  const a = Number(anio);
  return (
    <div className="space-y-3">
      <h1 className="text-2xl">Reportes financieros</h1>
      <div className="-mx-4 overflow-x-auto px-4">
        <div className="min-w-[640px]">
          <PanelFinanzas
            supabase={supabase}
            condominioId={condominioId}
            base="/comite/finanzas"
            anio={Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4))}
            vista={vista === "morosidad" || vista === "unidades" || vista === "detalle" || vista === "presupuesto" ? vista : "estado"}
          />
        </div>
      </div>
    </div>
  );
}
