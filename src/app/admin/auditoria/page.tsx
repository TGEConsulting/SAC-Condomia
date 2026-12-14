import { contextoAdmin } from "@/lib/contexto";
import { VistaAuditoria } from "@/app/auditoria-vista";

export const metadata = { title: "Auditoría · Administración" };

export default async function Auditoria({ searchParams }: { searchParams: Promise<{ entidad?: string; pagina?: string }> }) {
  const { entidad, pagina } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  return <VistaAuditoria supabase={supabase} condominioId={condominioId} entidad={entidad} pagina={pagina} base="/admin/auditoria" />;
}
