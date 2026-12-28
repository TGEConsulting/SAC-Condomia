import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import type { Estructura } from "@/lib/cuestionarios";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { responderCuestionario } from "../../acciones";
import { Tarjeta } from "../../tarjeta";
import { LimpiarBorradorCuestionario } from "@/app/cuestionario-control";
import { Regreso } from "../../regreso";

export const metadata = { title: "Encuesta complementaria · Residente" };

const regreso = <Regreso href="/residente/comunidad">Comunidad</Regreso>;

export default async function Cuestionario({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, abierto, cierra_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c)
    return (
      <>
        {regreso}
        <h1 className="text-2xl">Encuesta complementaria</h1>
        <Tarjeta>
          <p className="font-semibold">Esta encuesta ya se incluye en la Encuesta Principal, no hace falta responderla. ¡Gracias!</p>
          <p className="mt-2 text-sm">Si aún no contestas la Encuesta Principal, la encuentras en Comunidad.</p>
          <Link href="/residente/comunidad" className="mt-3 flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">
            Ir a Comunidad
          </Link>
        </Tarjeta>
      </>
    );
  const { data: previa } = await supabase.from("cuestionario_respuestas").select("id").eq("cuestionario_id", id).eq("user_id", user.id).maybeSingle();
  const e = c.estructura as Estructura;
  const cerrada = !c.abierto || (c.cierra_en && c.cierra_en < hoyISO());

  if (previa || cerrada)
    return (
      <>
        {regreso}
        <h1 className="text-2xl">{c.titulo}</h1>
        <Tarjeta>
          {previa && <LimpiarBorradorCuestionario />}
          <p className="font-semibold">{previa ? "Ya respondiste esta encuesta. ¡Gracias por participar!" : "Esta encuesta ya está cerrada."}</p>
          <Link href="/residente/comunidad" className="mt-3 inline-flex min-h-11 items-center underline">
            Volver a Comunidad
          </Link>
        </Tarjeta>
      </>
    );

  return (
    <>
      {regreso}
      <h1 className="text-2xl">{c.titulo}</h1>
      <Tarjeta>
        <p className="text-sm">{e.introduccion}</p>
        <p className="mt-2 text-xs text-mute">{e.escala}</p>
      </Tarjeta>
      {error && (
        <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
          {error}
        </p>
      )}
      <FormularioCuestionario estructura={e} accion={responderCuestionario.bind(null, id)} unidad={unidad} borradorClave={id} />
    </>
  );
}
