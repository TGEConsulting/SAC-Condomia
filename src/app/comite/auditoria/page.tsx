import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { VistaAuditoria } from "@/app/auditoria-vista";

export default async function AuditoriaComite({ searchParams }: { searchParams: Promise<{ entidad?: string }> }) {
  const { entidad } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["comite"]);
  return (
    <div className="suave mx-auto w-full max-w-[1360px] space-y-5 p-6">
      <Link href="/comite" className="text-sm underline">
        ← Comité
      </Link>
      <VistaAuditoria supabase={supabase} condominioId={condominioId} entidad={entidad} base="/comite/auditoria" />
    </div>
  );
}
