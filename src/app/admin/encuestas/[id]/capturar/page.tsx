import Link from "next/link";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import type { Estructura } from "@/lib/cuestionarios";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { LimpiarBorradorCuestionario } from "@/app/cuestionario-control";
import { ahoraMs } from "@/lib/fechas";
import { capturarImpresa } from "../../../cuestionarios-acciones";
import { Aviso, Titulo } from "../../../ui";

export const metadata = { title: "Capturar formato impreso · Administración" };

export default async function Capturar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) notFound();
  // Cada respuesta del servidor (guardado o error) vuelve a montar el formulario.
  const vuelta = ok || error ? ahoraMs() : 0;
  return (
    <>
      <Titulo>Capturar formato impreso</Titulo>
      <p className="mb-3 max-w-xl text-sm text-mute">
        Transcribe aquí cada formato en papel que te entreguen. Se guarda como respuesta del canal «impresa» y entra al mismo Excel. Máximo 2 por casa. Lo que vas capturando se guarda en este dispositivo: si el envío falla, no se pierde.
      </p>
      <Link href="/admin/encuestas" className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold underline">
        ← Volver a Encuestas
      </Link>
      <Aviso ok={ok} error={error} />
      {/* Tras guardar se borra lo capturado en el dispositivo; tras un error el formulario se vuelve a montar y lo recupera. */}
      {ok && <LimpiarBorradorCuestionario key={vuelta} />}
      <div key={vuelta} className="max-w-xl">
        <FormularioCuestionario estructura={c.estructura as Estructura} accion={capturarImpresa.bind(null, id)} etiquetaEnvio="Guardar formato capturado" borradorClave={`captura:${id}`} />
      </div>
    </>
  );
}
