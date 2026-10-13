import { contextoRol } from "@/lib/contexto";
import { VistaAuditoria } from "@/app/auditoria-vista";

export default async function AuditoriaContador({ searchParams }: { searchParams: Promise<{ entidad?: string }> }) {
  const { entidad } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["contador"]);
  return <VistaAuditoria supabase={supabase} condominioId={condominioId} entidad={entidad} base="/contador/auditoria" />;
}
