import Link from "next/link";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import type { Estructura } from "@/lib/cuestionarios";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { capturarImpresa } from "../../../cuestionarios-acciones";
import { Aviso, Titulo } from "../../../ui";

export default async function Capturar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) notFound();
  return (
    <>
      <Titulo>Capturar formato impreso</Titulo>
      <p className="mb-3 max-w-xl text-sm text-mute">
        Transcribe aquí cada formato en papel que te entreguen. Se guarda como respuesta del canal «impresa» y entra al mismo Excel. Máximo 2 por casa.{" "}
        <Link href="/admin/encuestas" className="underline">
          Volver a Encuestas
        </Link>
      </p>
      <Aviso ok={ok} error={error} />
      <div className="max-w-xl">
        <FormularioCuestionario estructura={c.estructura as Estructura} accion={capturarImpresa.bind(null, id)} etiquetaEnvio="Guardar formato capturado" />
      </div>
    </>
  );
}
