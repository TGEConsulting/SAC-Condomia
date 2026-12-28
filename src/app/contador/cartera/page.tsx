import { contextoRol } from "@/lib/contexto";
import { RecuperacionVista } from "@/app/finanzas/recuperacion";

export const metadata = { title: "Recuperación de cartera · Contador" };

export default async function CarteraContador({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["contador"]);
  return <RecuperacionVista supabase={supabase} condominioId={condominioId} condominio={condominio} base="/contador/cartera" volver={{ href: "/contador/cobranza", texto: "Cobranza" }} mes={mes} conConvenios={false} />;
}
