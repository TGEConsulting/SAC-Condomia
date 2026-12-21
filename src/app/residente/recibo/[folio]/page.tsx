import { contextoRol } from "@/lib/contexto";
import { Recibo } from "@/app/recibo/vista";

export const metadata = { title: "Recibo de pago · Residente" };

export default async function ReciboResidente({ params }: { params: Promise<{ folio: string }> }) {
  const { folio } = await params;
  const { supabase, condominioId, condominio } = await contextoRol(["residente"]);
  return <Recibo supabase={supabase} condominioId={condominioId} condominio={condominio} folio={decodeURIComponent(folio)} volver={{ href: "/residente/perfil", texto: "Cuenta" }} />;
}
