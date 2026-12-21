import { contextoRol } from "@/lib/contexto";
import { ProgramaGastosVista } from "@/app/finanzas/programa-gastos";

export const metadata = { title: "Programa · Contador" };

/** El contador consulta el programa de gastos mensuales; no registra ni modifica. */
export default async function ProgramaContador({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["contador"]);
  return <ProgramaGastosVista supabase={supabase} condominioId={condominioId} base="/contador/programa" mes={mes} soloLectura />;
}
