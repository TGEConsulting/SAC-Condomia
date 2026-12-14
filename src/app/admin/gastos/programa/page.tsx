import { contextoAdmin } from "@/lib/contexto";
import { ProgramaGastosVista } from "@/app/finanzas/programa-gastos";

export const metadata = { title: "Programa · Administración" };

export default async function ProgramaGastos({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; mes?: string }>;
}) {
  const { ok, error, mes } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  return <ProgramaGastosVista supabase={supabase} condominioId={condominioId} base="/admin/gastos/programa" mes={mes} ok={ok} error={error} />;
}
