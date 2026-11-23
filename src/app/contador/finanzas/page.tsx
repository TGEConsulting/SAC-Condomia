import { contextoRol } from "@/lib/contexto";
import { PanelFinanzas } from "@/app/finanzas/vistas";

export default async function FinanzasContador({ searchParams }: { searchParams: Promise<{ vista?: string; anio?: string }> }) {
  const { vista, anio } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["contador"]);
  const a = Number(anio);
  return (
    <>
      <h1 className="text-3xl">Reportes financieros</h1>
      <PanelFinanzas
        supabase={supabase}
        condominioId={condominioId}
        base="/contador/finanzas"
        anio={Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4))}
        vista={vista === "morosidad" || vista === "unidades" || vista === "detalle" || vista === "presupuesto" ? vista : "estado"}
      />
    </>
  );
}
