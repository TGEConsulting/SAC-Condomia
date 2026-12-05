import { contextoRol } from "@/lib/contexto";
import { botonPrimario, campo } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { FirmaInput, FotoInput } from "@/app/foto-input";
import { alternarPunto, cerrarRonda, iniciarRonda } from "../acciones";

export default async function Ronda({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const fallo = error ? (
    <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">No se pudo guardar el cambio en la ronda. Intenta de nuevo.</p>
  ) : null;
  const { supabase, user, condominioId } = await contextoRol(["vigilante"]);
  const { data: ronda } = await supabase
    .from("rondas")
    .select("*")
    .eq("vigilante_id", user.id)
    .is("cerrada_en", null)
    .maybeSingle();

  if (!ronda) {
    return (
      <>
        <h1 className="text-2xl">Ronda de vigilancia</h1>
        {fallo}
        <form action={iniciarRonda}>
          <BotonEnvio className={`${botonPrimario} min-h-16 w-full text-lg`} pendiente="Iniciando…">Iniciar ronda</BotonEnvio>
        </form>
      </>
    );
  }

  const puntos = ronda.puntos as { nombre: string; ok: boolean }[];
  const hechos = puntos.filter((p) => p.ok).length;

  return (
    <>
      <h1 className="text-2xl">Ronda en curso</h1>
      {fallo}
      <div>
        <p className="mb-1 text-sm font-semibold">
          {hechos} de {puntos.length} puntos
        </p>
        <div className="h-3 border-2 border-navy bg-track" role="progressbar" aria-label="Avance de la ronda" aria-valuemin={0} aria-valuenow={hechos} aria-valuemax={puntos.length}>
          <div className="h-full bg-green" style={{ width: `${(hechos / puntos.length) * 100}%` }} />
        </div>
      </div>

      <ul className="space-y-2">
        {puntos.map((p, i) => (
          <li key={p.nombre}>
            <form action={alternarPunto.bind(null, ronda.id, i)}>
              <button
                aria-pressed={p.ok}
                className={`flex min-h-14 w-full touch-manipulation items-center justify-between border-2 border-navy px-4 text-left font-extrabold active:brightness-95 ${
                  p.ok ? "bg-green text-[#132c4b]" : "bg-surface"
                }`}
              >
                {p.nombre}
                <span>{p.ok ? "✓" : "Pendiente"}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>

      <form action={cerrarRonda.bind(null, ronda.id)} className="space-y-3 border-2 border-navy bg-surface p-4">
        <label className="block text-sm font-semibold">
          Novedad (opcional)
          <textarea name="novedad" rows={3} className={`${campo} py-2`} />
        </label>
        <FotoInput name="foto1" condominioId={condominioId} carpeta="rondas" etiqueta="Foto 1 (opcional)" />
        <FotoInput name="foto2" condominioId={condominioId} carpeta="rondas" etiqueta="Foto 2 (opcional)" />
        <FirmaInput name="firma" condominioId={condominioId} />
        <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Cerrando ronda…">Cerrar ronda</BotonEnvio>
      </form>
    </>
  );
}
