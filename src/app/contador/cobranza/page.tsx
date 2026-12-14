import { contextoRol } from "@/lib/contexto";
import { CobranzaMesVista } from "@/app/finanzas/cobranza-mes";

export const metadata = { title: "Cobranza · Contador" };

/** El contador consulta la cobranza por mes y descarga su Excel; no registra pagos. */
export default async function CobranzaContador({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["contador"]);
  return <CobranzaMesVista supabase={supabase} condominioId={condominioId} base="/contador/cobranza" mes={mes} soloLectura />;
}
