import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminClient } from "@/lib/supabase/admin";
import { hoyISO } from "@/lib/fechas";
import type { Estructura } from "@/lib/cuestionarios";
import { FormularioCuestionario } from "@/app/cuestionario-form";
import { MarcaSAC } from "@/app/marca";
import { Tarjeta } from "@/app/residente/tarjeta";
import { responderPublico } from "../acciones";
import { LimpiarBorradorCuestionario } from "@/app/cuestionario-control";

export const metadata: Metadata = { title: "Encuesta para residentes", robots: { index: false, follow: false } };

export default async function EncuestaPublica({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; gracias?: string }> }) {
  const { token } = await params;
  const { error, gracias } = await searchParams;
  const db = adminClient();
  const { data: c } = await db.from("cuestionarios").select("titulo, estructura, abierto, enlace_activo, cierra_en, condominios(nombre)").eq("token", token).maybeSingle();
  if (!c) notFound();
  const e = c.estructura as Estructura;
  const condominio = (c.condominios as unknown as { nombre: string } | null)?.nombre ?? "";
  const cerrada = !c.abierto || !c.enlace_activo || (c.cierra_en && c.cierra_en < hoyISO());

  return (
    <main className="mx-auto w-full max-w-xl space-y-4 p-4 pb-12">
      <header className="flex items-center gap-3 pr-14 pt-2">
        <MarcaSAC ancho={36} />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-mute">{condominio}</p>
          <h1 className="break-words text-2xl">{c.titulo}</h1>
        </div>
      </header>
      {gracias ? (
        <Tarjeta>
          <LimpiarBorradorCuestionario />
          <p className="font-extrabold">¡Gracias! Recibimos tus respuestas.</p>
          <p className="mt-1 text-sm">{e.cierre}</p>
        </Tarjeta>
      ) : cerrada ? (
        <Tarjeta>
          <p className="font-semibold">Esta encuesta no está disponible por ahora.</p>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta>
            <p className="text-sm">{e.introduccion}</p>
            <p className="mt-2 text-xs text-mute">{e.escala}</p>
          </Tarjeta>
          {error && (
            <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
              {error}
            </p>
          )}
          <FormularioCuestionario estructura={e} accion={responderPublico.bind(null, token)} trampa borradorClave={token} />
        </>
      )}
    </main>
  );
}
