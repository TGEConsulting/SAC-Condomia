import { contextoAdmin } from "@/lib/contexto";
import { Recibo } from "@/app/recibo/vista";

export const metadata = { title: "Recibo de pago · Administración" };

export default async function ReciboAdmin({ params }: { params: Promise<{ folio: string }> }) {
  const { folio } = await params;
  const { supabase, condominioId, condominio } = await contextoAdmin();
  return <Recibo supabase={supabase} condominioId={condominioId} condominio={condominio} folio={decodeURIComponent(folio)} volver={{ href: "/admin/cobranza", texto: "Cobranza" }} />;
}
