import { contextoRol } from "@/lib/contexto";
import { VistaAuditoria } from "@/app/auditoria-vista";

export default async function AuditoriaComite({ searchParams }: { searchParams: Promise<{ entidad?: string }> }) {
  const { entidad } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["comite"]);
  return (
    <div className="suave -mx-4 overflow-x-auto px-4">
      <div className="min-w-[640px]">
        <VistaAuditoria supabase={supabase} condominioId={condominioId} entidad={entidad} base="/comite/auditoria" />
      </div>
    </div>
  );
}
