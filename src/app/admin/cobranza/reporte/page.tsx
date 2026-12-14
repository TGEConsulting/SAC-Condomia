import { contextoRol } from "@/lib/contexto";
import { CobranzaMesVista } from "@/app/finanzas/cobranza-mes";

export const metadata = { title: "Reporte de cobranza · Administración" };

export default async function ReporteCobranza({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["administrador"]);
  return <CobranzaMesVista supabase={supabase} condominioId={condominioId} base="/admin/cobranza/reporte" mes={mes} />;
}
