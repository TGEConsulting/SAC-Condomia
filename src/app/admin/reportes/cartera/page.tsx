import { contextoAdmin } from "@/lib/contexto";
import { RecuperacionVista } from "@/app/finanzas/recuperacion";

export const metadata = { title: "Recuperación de cartera · Administración" };

export default async function CarteraAdmin({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  return <RecuperacionVista supabase={supabase} condominioId={condominioId} condominio={condominio} base="/admin/reportes/cartera" volver={{ href: "/admin/reportes", texto: "Reportes" }} mes={mes} conConvenios />;
}
