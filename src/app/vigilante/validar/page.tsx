import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { buscarCodigo, registrarEntrada } from "../acciones";
import { Escaner } from "./escaner";

const TIPO: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

export default async function Validar({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string; ok?: string; error?: string }>;
}) {
  const { codigo, ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();

  const { data: visita } = codigo
    ? await supabase
        .from("visitas")
        .select("*")
        .eq("condominio_id", condominioId)
        .eq("codigo", codigo)
        .maybeSingle()
    : { data: null };

  let motivo: string | null = null;
  if (visita) {
    if (visita.estado === "ingreso") motivo = "Este pase ya fue utilizado.";
    else if (visita.estado === "cancelada") motivo = "El residente canceló este pase.";
    else if (visita.fecha !== hoy) motivo = `Pase emitido para el ${fechaCorta(`${visita.fecha}T12:00:00`)}, no es válido hoy.`;
  }

  return (
    <>
      <h1 className="text-2xl">Validar QR</h1>
      {ok && <p role="status" className="bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {error && <p role="alert" className="bg-red-soft p-3 font-semibold text-red">No se pudo registrar: el pase ya no es válido.</p>}

      <Escaner />

      <form action={buscarCodigo} className="space-y-3 border-2 border-navy bg-surface p-4">
        <label className="block text-sm font-semibold">
          Código del pase
          <input
            name="codigo"
            defaultValue={codigo}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="48K7R2"
            className={`${campo} font-mono text-xl tracking-widest`}
          />
        </label>
        <button className={`${botonPrimario} w-full`}>Buscar</button>
        <p className="text-xs text-mute">Si la cámara no funciona, captura el código a mano.</p>
      </form>

      {codigo && !visita && (
        <p role="alert" className="bg-red-soft p-3 font-semibold text-red">Código no encontrado en este condominio.</p>
      )}

      {visita && (
        <section className="space-y-2 border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xl font-extrabold">{visita.visitante}</p>
            <Etiqueta tono={motivo ? "rojo" : "verde"}>{motivo ? "No válido" : "Válido"}</Etiqueta>
          </div>
          <p className="text-sm">Unidad {visita.unidad ?? "—"} · {TIPO[visita.tipo]}</p>
          {visita.horario && <p className="text-sm">Horario: {visita.horario}</p>}
          {visita.vehiculo && <p className="text-sm">Vehículo: {visita.vehiculo}</p>}
          {motivo ? (
            <p className="font-semibold text-red">{motivo}</p>
          ) : (
            <form action={registrarEntrada.bind(null, visita.id)}>
              <button className={`${botonPrimario} mt-2 w-full`}>Registrar entrada</button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
