import { Enlace as Link } from "@/app/enlace";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import type { Estructura } from "@/lib/cuestionarios";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { Tarjeta } from "@/app/residente/tarjeta";
import { Titulo } from "../../../ui";

export const metadata = { title: "Vista previa de la encuesta · Administración" };

export default async function VistaPrevia({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, borrador").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) notFound();
  const e = c.estructura as Estructura;
  return (
    <>
      <Titulo>Vista previa de la encuesta</Titulo>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-2 border-navy bg-amber-soft p-3 text-sm font-semibold">
        <span className="w-full">Así la verán los residentes. Es solo lectura: nada se guarda.</span>
        <Link href={`/imprimir/encuesta/${id}`} target="_blank" className="inline-flex min-h-11 items-center border-2 border-navy bg-surface px-3 font-extrabold">
          Ver formato impreso
        </Link>
        {c.borrador && (
          <Link href={`/admin/encuestas/${id}/editar`} className="inline-flex min-h-11 items-center underline">
            Seguir editando
          </Link>
        )}
        <Link href="/admin/encuestas" className="inline-flex min-h-11 items-center underline">
          Volver a Encuestas
        </Link>
      </div>
      <div className="max-w-xl space-y-4">
        <h2 className="text-2xl">{c.titulo}</h2>
        <Tarjeta>
          <p className="text-sm">{e.introduccion}</p>
          <p className="mt-2 text-xs text-mute">{e.escala}</p>
        </Tarjeta>
        <FormularioCuestionario estructura={e} soloLectura />
      </div>
    </>
  );
}
