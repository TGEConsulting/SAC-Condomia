import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { buscarCodigo } from "../acciones";
import { TarjetaVisita, type Visita } from "../tarjeta-visita";
import { Escaner } from "./escaner";

export default async function Validar({ searchParams }: { searchParams: Promise<{ codigo?: string; ok?: string; error?: string }> }) {
  const { codigo, ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();

  const { data: buscada } = codigo
    ? await supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo").eq("condominio_id", condominioId).eq("codigo", codigo).maybeSingle()
    : { data: null };

  let motivo: string | null = null;
  if (buscada) {
    if (buscada.estado === "ingreso") motivo = "Este pase ya fue utilizado.";
    else if (buscada.estado === "cancelada") motivo = "El residente canceló este pase.";
    else if (buscada.fecha !== hoy) motivo = `Pase emitido para el ${fechaCorta(`${buscada.fecha}T12:00:00`)}, no es válido hoy.`;
  }

  return (
    <>
      <h1 className="text-2xl">Validar QR</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar: el pase ya no es válido.</p>}

      {/* El resultado va arriba para que se vea de inmediato al leer el QR. */}
      {codigo && !buscada && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">Código no encontrado en este condominio.</p>}
      {buscada && (
        <div className="space-y-2">
          <Etiqueta tono={motivo ? "rojo" : "verde"}>{motivo ? "No válido" : "Válido"}</Etiqueta>
          <TarjetaVisita v={buscada as Visita} condominioId={condominioId} volver="/vigilante/validar" motivo={motivo} destacada />
        </div>
      )}

      <Escaner />

      <form action={buscarCodigo} className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <label className="block text-sm font-semibold">
          Código del pase
          <input name="codigo" defaultValue={codigo} autoCapitalize="characters" autoComplete="off" placeholder="48K7R2" className={`${campo} font-mono text-xl tracking-widest`} />
        </label>
        <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Buscando…">Buscar</BotonEnvio>
        <p className="text-xs text-mute">Si la cámara no funciona, captura el código a mano.</p>
      </form>

    </>
  );
}
