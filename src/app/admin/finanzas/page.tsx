import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { PanelFinanzas } from "@/app/finanzas/vistas";
import { Titulo } from "../ui";

export const metadata = { title: "Finanzas · Administración" };

export default async function Finanzas({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; anio?: string }>;
}) {
  const { vista, anio } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const a = Number(anio);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Finanzas</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/finanzas/cuentas" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Cuentas
          </Link>
          <Link href="/admin/finanzas/conciliacion" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Conciliación
          </Link>
          <Link href="/admin/finanzas/cierres" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Cierres de periodo
          </Link>
          <Link href="/admin/finanzas/ingresos" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Otros ingresos
          </Link>
          <Link href="/admin/finanzas/fondos" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Fondos y proyectos
          </Link>
        </div>
      </div>
      <PanelFinanzas
        supabase={supabase}
        condominioId={condominioId}
        base="/admin/finanzas"
        anio={Number.isInteger(a) && a >= 2020 && a <= 2100 ? a : Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4))}
        vista={vista === "fondos" || vista === "morosidad" || vista === "unidades" || vista === "detalle" || vista === "presupuesto" ? vista : "estado"}
      />
    </>
  );
}
