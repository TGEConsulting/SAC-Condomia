import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { PanelFinanzas } from "@/app/finanzas/vistas";

export default async function FinanzasComite({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; anio?: string }>;
}) {
  const { vista, anio } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["comite"]);
  const a = Number(anio);
  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-5 p-6">
      <header className="pr-14">
        <Link href="/comite" className="text-sm underline">
          ← Comité
        </Link>
        <p className="mt-2 text-sm font-semibold text-orange-dark">{condominio.nombre}</p>
        <h1 className="text-3xl">Reportes financieros</h1>
      </header>
      <PanelFinanzas
        supabase={supabase}
        condominioId={condominioId}
        base="/comite/finanzas"
        anio={Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : new Date().getFullYear()}
        vista={vista === "morosidad" || vista === "unidades" || vista === "detalle" || vista === "presupuesto" ? vista : "estado"}
      />
    </div>
  );
}
