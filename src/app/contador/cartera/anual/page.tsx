import { contextoRol } from "@/lib/contexto";
import { RecuperacionAnualVista } from "@/app/finanzas/recuperacion-anual";

export const metadata = { title: "Recuperación de cartera anual · Contador" };

export default async function CarteraAnualContador({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const { anio } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["contador"]);
  return <RecuperacionAnualVista supabase={supabase} condominioId={condominioId} condominio={condominio} base="/contador/cartera" anio={anio} conConvenios={false} />;
}
