import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import type { Estructura } from "@/lib/cuestionarios";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { responderCuestionario } from "../../acciones";
import { Tarjeta } from "../../tarjeta";
import { LimpiarBorradorCuestionario } from "@/app/cuestionario-control";

export default async function Cuestionario({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user, condominioId, unidad } = await contextoRol(["residente"]);
  const { data: c } = await supabase.from("cuestionarios").select("titulo, estructura, abierto, cierra_en").eq("id", id).eq("condominio_id", condominioId).maybeSingle();
  if (!c)
    return (
      <>
        <h1 className="text-2xl">Encuesta no disponible</h1>
        <Tarjeta>
          <p className="font-semibold">Esta encuesta ya no está disponible para tu cuenta.</p>
          <p className="mt-2 text-sm">
            Puede ser una encuesta complementaria que ya no necesitas responder, o que ya cerró. Si aún no contestas la encuesta principal, la encuentras en Comunidad.
          </p>
          <Link href="/residente/comunidad" className="mt-3 flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-[#132c4b]">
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
        <h1 className="text-2xl">{c.titulo}</h1>
        <Tarjeta>
          {previa && <LimpiarBorradorCuestionario />}
          <p className="font-semibold">{previa ? "Ya respondiste esta encuesta. ¡Gracias por participar!" : "Esta encuesta ya está cerrada."}</p>
          <Link href="/residente/comunidad" className="mt-3 inline-block underline">
            Volver a Comunidad
          </Link>
        </Tarjeta>
      </>
    );

  return (
    <>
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
