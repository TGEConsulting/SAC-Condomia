import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { PanelFinanzas } from "@/app/finanzas/vistas";
import { botonPrimario, botonSecundario, Titulo } from "../ui";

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
        {/* Lo que se administra va en un solo menú; los reportes son las pestañas de abajo. */}
        <nav aria-label="Administrar finanzas" className="flex flex-wrap gap-2">
          <Link href="/admin/finanzas/conciliacion" className={botonPrimario}>
            Conciliar con el banco
          </Link>
          <details className="relative">
            <summary className={`${botonSecundario} con-flecha cursor-pointer list-none`}>
              <span>Administrar</span>
            </summary>
            <ul className="absolute left-0 z-30 mt-1 w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-lg sm:left-auto sm:right-0">
              {[
                ["/admin/finanzas/cuentas", "Cuentas de banco y caja"],
                ["/admin/finanzas/ingresos", "Otros ingresos"],
                ["/admin/finanzas/fondos", "Fondos y proyectos"],
                ["/admin/finanzas/cierres", "Cierres de periodo"],
              ].map(([href, texto]) => (
                <li key={href} className="border-b border-line last:border-b-0">
                  <Link href={href} className="flex min-h-12 items-center px-4 font-semibold hover:bg-track active:bg-track">
                    {texto}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </nav>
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
