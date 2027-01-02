import { contextoAdmin } from "@/lib/contexto";
import { EstadoCuentaVista } from "@/app/finanzas/estado-cuenta";

export const metadata = { title: "Estado de cuenta bancario · Administración" };

export default async function EstadoCuentaAdmin({ searchParams }: { searchParams: Promise<{ cuenta?: string; mes?: string }> }) {
  const { cuenta, mes } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  return <EstadoCuentaVista supabase={supabase} condominioId={condominioId} condominio={condominio} base="/admin/reportes/estado-cuenta" volver={{ href: "/admin/reportes", texto: "Reportes" }} cuenta={cuenta} mes={mes} />;
}
