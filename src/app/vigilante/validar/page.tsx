import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";
import { buscarCodigo, registrarEntrada, registrarSalida } from "../acciones";
import { Escaner } from "./escaner";

const TIPO: Record<string, string> = { unica: "Visita única", recurrente: "Recurrente", proveedor: "Proveedor" };

type Visita = { id: string; visitante: string; unidad: string | null; tipo: string; horario: string | null; vehiculo: string | null; fecha: string; estado: string; codigo: string };

function TarjetaVisita({ v, condominioId, motivo, destacada }: { v: Visita; condominioId: string; motivo?: string | null; destacada?: boolean }) {
  return (
    <section className={`space-y-2 rounded-xl border bg-surface p-4 ${destacada ? "border-navy shadow-[0_6px_16px_rgb(19_44_75/0.15)]" : "border-line"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold">{v.visitante}</p>
          <p className="text-sm">
            Unidad {v.unidad ?? "—"} · {TIPO[v.tipo] ?? v.tipo}
          </p>
        </div>
        <span className="font-mono text-xs text-mute">{v.codigo}</span>
      </div>
      {v.horario && <p className="text-sm">Horario: {v.horario}</p>}
      {v.vehiculo && <p className="text-sm">Vehículo: {v.vehiculo}</p>}
      {motivo ? (
        <p className="font-semibold text-red">{motivo}</p>
      ) : (
        <form action={registrarEntrada.bind(null, v.id)} className="space-y-2">
          <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa (opcional)" />
          <button className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-[#132c4b]">Registrar entrada</button>
        </form>
      )}
    </section>
  );
}

export default async function Validar({ searchParams }: { searchParams: Promise<{ codigo?: string; ok?: string; error?: string; salida?: string }> }) {
  const { codigo, ok, error, salida } = await searchParams;
  const { supabase, condominioId } = await contextoRol(["vigilante"]);
  const hoy = hoyISO();

  const [{ data: esperadas }, { data: recientes }, { data: buscada }] = await Promise.all([
    supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo").eq("condominio_id", condominioId).eq("estado", "pendiente").eq("fecha", hoy).order("creado_en"),
    supabase.from("visitas").select("id, visitante, unidad, tipo, ingreso_en").eq("condominio_id", condominioId).eq("estado", "ingreso").is("salida_en", null).not("ingreso_en", "is", null).order("ingreso_en", { ascending: false }).limit(50),
    codigo ? supabase.from("visitas").select("id, visitante, unidad, tipo, horario, vehiculo, fecha, estado, codigo").eq("condominio_id", condominioId).eq("codigo", codigo).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  let motivo: string | null = null;
  if (buscada) {
    if (buscada.estado === "ingreso") motivo = "Este pase ya fue utilizado.";
    else if (buscada.estado === "cancelada") motivo = "El residente canceló este pase.";
    else if (buscada.fecha !== hoy) motivo = `Pase emitido para el ${fechaCorta(`${buscada.fecha}T12:00:00`)}, no es válido hoy.`;
  }
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });

  return (
    <>
      <h1 className="flex items-center justify-between text-2xl">
        Visitas esperadas
        <span className="rounded-full bg-orange px-3 py-1 text-lg text-[#132c4b]">{esperadas?.length ?? 0}</span>
      </h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada. El residente verá «Tu visita ya ingresó».</p>}
      {salida && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Salida registrada. La visita ya no aparece aquí; queda en la bitácora del administrador.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">No se pudo registrar: el pase ya no es válido.</p>}

      {esperadas?.length ? (
        esperadas.map((v) => <TarjetaVisita key={v.id} v={v as Visita} condominioId={condominioId} />)
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-mute">No hay visitas esperadas hoy.</p>
      )}

      <details className="rounded-xl border border-line bg-surface" open={!!codigo}>
        <summary className="flex min-h-11 cursor-pointer items-center px-4 font-extrabold">Escanear QR o buscar por código</summary>
        <div className="space-y-3 border-t border-line p-4">
          <Escaner />
          <form action={buscarCodigo} className="space-y-3">
            <label className="block text-sm font-semibold">
              Código del pase
              <input name="codigo" defaultValue={codigo} autoCapitalize="characters" autoComplete="off" placeholder="48K7R2" className={`${campo} font-mono text-xl tracking-widest`} />
            </label>
            <button className={`${botonPrimario} w-full`}>Buscar</button>
            <p className="text-xs text-mute">Si la cámara no funciona, captura el código a mano. Sirve también para pases de otra fecha.</p>
          </form>
          {codigo && !buscada && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">Código no encontrado en este condominio.</p>}
          {buscada && (
            <div className="space-y-2">
              <Etiqueta tono={motivo ? "rojo" : "verde"}>{motivo ? "No válido" : "Válido"}</Etiqueta>
              <TarjetaVisita v={buscada as Visita} condominioId={condominioId} motivo={motivo} destacada />
            </div>
          )}
        </div>
      </details>

      <h2 className="flex items-center justify-between text-lg">
        Dentro del condominio
        <span className="rounded-full bg-blue-soft px-3 py-0.5 text-sm text-blue">{recientes?.length ?? 0}</span>
      </h2>
      {recientes?.length ? (
        <ul className="space-y-2">
          {recientes.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
              <span>
                <strong>{v.visitante}</strong>
                <span className="block text-xs text-mute">
                  Unidad {v.unidad ?? "—"} · {TIPO[v.tipo] ?? v.tipo} · entró {hora(v.ingreso_en as string)}
                </span>
              </span>
              <form action={registrarSalida.bind(null, v.id)}>
                <button className="min-h-11 rounded-lg border border-navy bg-surface px-3 font-extrabold">Se retiró</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm text-mute">No hay visitas dentro del condominio.</p>
      )}
    </>
  );
}
