import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { PanelFinanzas } from "@/app/finanzas/vistas";

/** Sección del comité dentro de la aplicación del residente: reporte financiero de solo lectura. */
export default async function ComiteResidente({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; anio?: string }>;
}) {
  const { vista, anio } = await searchParams;
  const { supabase, condominioId, comite } = await contextoRol(["residente"]);
  if (!comite) redirect("/residente");
  const a = Number(anio);

  return (
    <>
      <div>
        <h1 className="text-2xl">Comité</h1>
        <p className="text-sm text-mute">Reporte financiero del condominio, solo para consulta. Los gastos los aprueba el Presidente.</p>
      </div>

      <PanelFinanzas
        supabase={supabase}
        condominioId={condominioId}
        base="/residente/comite"
        anio={Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : Number(hoyISO().slice(0, 4))}
        vista={vista === "fondos" || vista === "morosidad" || vista === "unidades" || vista === "detalle" || vista === "presupuesto" ? vista : "estado"}
      />
    </>
  );
}
