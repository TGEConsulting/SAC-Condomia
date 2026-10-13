import { contextoAdmin } from "@/lib/contexto";
import { VistaAuditoria } from "@/app/auditoria-vista";

export default async function Auditoria({ searchParams }: { searchParams: Promise<{ entidad?: string }> }) {
  const { entidad } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  return <VistaAuditoria supabase={supabase} condominioId={condominioId} entidad={entidad} base="/admin/auditoria" />;
}
