import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import type { Estructura } from "@/lib/cuestionarios";
import { Titulo } from "../../../ui";
import { Editor } from "./editor";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, condominioId } = await contextoAdmin();
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, borrador").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c) notFound();
  if (!c.borrador) redirect("/admin/encuestas?error=" + encodeURIComponent("Una encuesta publicada no se edita. Duplícala para hacer una nueva versión."));
  return (
    <>
      <Titulo>Editar encuesta</Titulo>
      <div className="mb-4 flex flex-wrap gap-4 text-sm font-semibold">
        <Link href="/admin/encuestas" className="underline">
          Volver a Encuestas
        </Link>
        <Link href={`/admin/encuestas/${id}/vista-previa`} className="underline">
          Vista previa (guarda antes)
        </Link>
        <Link href={`/imprimir/encuesta/${id}`} target="_blank" className="underline">
          Formato impreso
        </Link>
      </div>
      <Editor id={id} titulo={c.titulo} estructura={c.estructura as Estructura} />
    </>
  );
}
