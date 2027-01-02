import { contextoAdmin } from "@/lib/contexto";
import { RecuperacionAnualVista } from "@/app/finanzas/recuperacion-anual";

export const metadata = { title: "Recuperación de cartera anual · Administración" };

export default async function CarteraAnualAdmin({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const { anio } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  return <RecuperacionAnualVista supabase={supabase} condominioId={condominioId} condominio={condominio} base="/admin/reportes/cartera" anio={anio} conConvenios />;
}
