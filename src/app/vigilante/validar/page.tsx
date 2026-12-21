import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { BotonEnvio } from "@/app/admin/componentes";
import { buscarCodigo, registrarSalida } from "../acciones";
import { entradaProveedor } from "../proveedores-acciones";
import { permitidoAhora, resumenHorario } from "@/lib/proveedores";
import { FotoInput } from "@/app/foto-input";
import { TarjetaVisita, type Visita } from "../tarjeta-visita";
import { Escaner } from "./escaner";
import { Regreso } from "../regreso";
import { Check, X } from "lucide-react";

export const metadata = { title: "Validar QR · Vigilancia" };

export default async function Validar({ searchParams }: { searchParams: Promise<{ codigo?: string; ok?: string; error?: string; pok?: string; perror?: string }> }) {
  const { codigo, ok, error, pok, perror } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();

  const { data: buscada } = codigo
    ? await supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo, fecha_hasta, hora_desde, hora_hasta").eq("condominio_id", condominioId).eq("codigo", codigo).maybeSingle()
    : { data: null };

  // Si no es un pase de visita, puede ser el QR que la administración asignó a un proveedor.
  const { data: prov } = codigo && !buscada
    ? await supabase.from("proveedores_autorizados").select("*").eq("condominio_id", condominioId).eq("codigo_qr", codigo).maybeSingle()
    : { data: null };
  const { data: dentro } = prov
    ? await supabase.from("visitas").select("id, unidad, ingreso_en").eq("condominio_id", condominioId).eq("proveedor_autorizado_id", prov.id).eq("estado", "ingreso").is("salida_en", null).order("ingreso_en", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const provAhora = prov ? permitidoAhora(prov) : false;

  let motivo: string | null = null;
  if (buscada) {
    if (buscada.estado === "ingreso") motivo = "Este pase ya fue utilizado.";
    else if (buscada.estado === "cancelada") motivo = "El residente canceló este pase.";
    else if (buscada.fecha_hasta) {
      // Pase recurrente: sirve cualquier día del rango, dentro del horario.
      const hora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
      if (hoy < buscada.fecha || hoy > buscada.fecha_hasta) motivo = `Pase válido del ${fechaCorta(`${buscada.fecha}T12:00:00`)} al ${fechaCorta(`${buscada.fecha_hasta}T12:00:00`)}; hoy no es válido.`;
      else if ((buscada.hora_desde && hora < buscada.hora_desde.slice(0, 5)) || (buscada.hora_hasta && hora > buscada.hora_hasta.slice(0, 5))) motivo = `Fuera del horario autorizado (${buscada.horario ?? ""}).`;
    } else if (buscada.fecha !== hoy) motivo = `Pase emitido para el ${fechaCorta(`${buscada.fecha}T12:00:00`)}, no es válido hoy.`;
  }

  return (
    <>
      <Regreso />
      <h1 className="text-2xl">Validar QR</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error === "1" ? "No se pudo registrar: el pase ya no es válido." : error}</p>}

      {/* El resultado va arriba para que se vea de inmediato al leer el QR. */}
      {pok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">{pok}</p>}
      {perror && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{perror}</p>}
      {codigo && !buscada && !prov && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">Código no encontrado en este condominio.</p>}
      {prov && (
        <section className="space-y-2 rounded-xl border border-navy bg-surface p-4 shadow-[0_6px_16px_rgb(19_44_75/0.15)]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-lg font-extrabold">{prov.nombre}</p>
              <p className="text-sm text-mute">{[prov.empresa, prov.servicio].filter(Boolean).join(" · ") || "Proveedor"}</p>
            </div>
            {prov.estado !== "autorizado" ? (
              <Etiqueta tono="rojo">{prov.estado === "suspendido" ? "Suspendido" : "Por aprobar"}</Etiqueta>
            ) : dentro ? (
              <Etiqueta tono="azul">Dentro del condominio</Etiqueta>
            ) : (
              <Etiqueta tono={provAhora ? "verde" : "gris"}>{provAhora ? "Puede entrar" : "Fuera de horario"}</Etiqueta>
            )}
          </div>
          <p className="text-xs text-mute">
            {resumenHorario(prov)} · {prov.unidades.length ? `unidades ${prov.unidades.join(", ")}` : "áreas comunes o todas"}
          </p>
          {prov.estado !== "autorizado" ? (
            <p className="font-semibold text-red">{prov.estado === "suspendido" ? "Proveedor suspendido: no se permite el acceso." : "Pendiente de aprobación del administrador."}</p>
          ) : dentro ? (
            <form action={registrarSalida.bind(null, dentro.id)} className="space-y-2">
              <input type="hidden" name="volver" value="/vigilante/validar" />
              <p className="text-sm">Entró a {dentro.unidad ?? "—"} el {fechaCorta(dentro.ingreso_en)}.</p>
              <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-orange font-extrabold text-tinta-fija" pendiente="Registrando…">Registrar salida</BotonEnvio>
            </form>
          ) : (
            <form action={entradaProveedor.bind(null, prov.id)} className="space-y-2">
              <input type="hidden" name="volver" value="/vigilante/validar" />
              {prov.unidades.length > 0 ? (
                <select name="unidad" required defaultValue={prov.unidades[0]} aria-label="Unidad" className="min-h-11 w-full rounded-lg border border-line bg-bg px-3">
                  {prov.unidades.map((u: string) => (
                    <option key={u} value={u}>
                      Unidad {u}
                    </option>
                  ))}
                </select>
              ) : (
                <label className="block text-sm font-semibold">
                  Unidad o área
                  <input name="unidad" required defaultValue="Áreas comunes" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3 font-normal" />
                </label>
              )}
              {!provAhora && (
                <label className="flex min-h-11 items-center gap-3 rounded-lg bg-amber-soft p-2 text-sm font-semibold text-amber">
                  {/* Obligatoria fuera de horario: el servidor rechazaría la entrada y se perdería la foto de la placa. */}
                  <input type="checkbox" name="excepcion" required className="size-6 shrink-0 accent-[#8cc56f]" />
                  Fuera de horario. Excepción: ya confirmé con el residente o la administración que puede entrar ahora.
                </label>
              )}
              <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa (opcional)" />
              <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Registrando…">Registrar entrada</BotonEnvio>
            </form>
          )}
        </section>
      )}
      {buscada && (
        <div className="space-y-2">
          {/* El veredicto en grande y con icono: se lee de un vistazo, de noche o al sol. */}
          <p role="status" className={`flex min-h-14 items-center justify-center gap-2 rounded-lg p-3 text-2xl font-extrabold ${motivo ? "bg-red-soft text-red" : "bg-green text-tinta-fija"}`}>
            {motivo ? <X size={28} aria-hidden /> : <Check size={28} aria-hidden />}
            {motivo ? "No válido" : "Válido"}
          </p>
          <TarjetaVisita v={buscada as Visita} condominioId={condominioId} volver="/vigilante/validar" motivo={motivo} destacada />
        </div>
      )}

      <Escaner />

      <form action={buscarCodigo} className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <label className="block text-sm font-semibold">
          Código del pase
          <input name="codigo" defaultValue={codigo} required autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" placeholder="48K7R2" className={`${campo} font-mono text-xl tracking-widest`} />
        </label>
        <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Buscando…">Buscar</BotonEnvio>
        <p className="text-xs text-mute">Si la cámara no funciona, captura el código a mano.</p>
      </form>

    </>
  );
}
