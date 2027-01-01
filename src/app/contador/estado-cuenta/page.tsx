import { contextoRol } from "@/lib/contexto";
import { EstadoCuentaVista } from "@/app/finanzas/estado-cuenta";

export const metadata = { title: "Estado de cuenta bancario · Contador" };

export default async function EstadoCuentaContador({ searchParams }: { searchParams: Promise<{ cuenta?: string; mes?: string }> }) {
  const { cuenta, mes } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["contador"]);
  return <EstadoCuentaVista supabase={supabase} condominioId={condominioId} condominio={condominio} base="/contador/estado-cuenta" volver={{ href: "/contador/finanzas", texto: "Reportes financieros" }} cuenta={cuenta} mes={mes} />;
}
