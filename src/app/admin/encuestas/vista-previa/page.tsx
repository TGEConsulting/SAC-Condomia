import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { ESTRUCTURA_BOSQUE, TITULO_BOSQUE } from "@/lib/cuestionario-bosque";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { Tarjeta } from "@/app/residente/tarjeta";
import { Titulo } from "../../ui";

export default async function VistaPrevia() {
  await contextoAdmin();
  return (
    <>
      <Titulo>Vista previa de la encuesta</Titulo>
      <div className="mb-4 flex flex-wrap items-center gap-3 border-2 border-navy bg-amber-soft p-3 text-sm font-semibold">
        <span>Así la verán los residentes. Es solo lectura: nada se guarda ni se publica.</span>
        <Link href="/imprimir/encuesta/previa" target="_blank" className="inline-flex min-h-11 items-center border-2 border-navy bg-surface px-3 font-extrabold">
          Ver formato impreso
        </Link>
        <Link href="/admin/encuestas" className="underline">
          Volver a Encuestas
        </Link>
      </div>
      <div className="max-w-xl space-y-4">
        <h2 className="text-2xl">{TITULO_BOSQUE}</h2>
        <Tarjeta>
          <p className="text-sm">{ESTRUCTURA_BOSQUE.introduccion}</p>
          <p className="mt-2 text-xs text-mute">{ESTRUCTURA_BOSQUE.escala}</p>
        </Tarjeta>
        <FormularioCuestionario estructura={ESTRUCTURA_BOSQUE} soloLectura />
      </div>
    </>
  );
}
