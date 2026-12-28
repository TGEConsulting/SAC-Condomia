import { Enlace as Link } from "@/app/enlace";
import { botonPrimario, campo } from "@/app/admin/ui";
import { contextoRol } from "@/lib/contexto";
import { casasBloqueadas, llamadaSinRespuesta, llamadaVigente } from "@/app/interfon/datos";
import { recordatorioRegistro } from "@/lib/interfon";
import { moduloActivo } from "@/lib/modulos";
import { FotoInput } from "@/app/foto-input";
import { BotonEnvio } from "@/app/admin/componentes";
import { visitaSinQr } from "../acciones";
import { EnvioAlCompletarFotos } from "./envio-automatico";
import { CampoPlaca } from "./campo-placa";
import { CampoUnidad } from "./campo-unidad";
import { Regreso } from "../regreso";

export const metadata = { title: "Visita sin QR · Vigilancia" };

export default async function SinQr({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; llamada?: string; sin_respuesta?: string }> }) {
  const { ok, error, llamada: llamadaId, sin_respuesta: perdidaId } = await searchParams;
  const { supabase, condominioId, condominio } = await contextoRol(["vigilante"]);
  const { data: unidades } = await supabase.rpc("numeros_de_unidad", { p_condominio: condominioId });
  const validas = ((unidades ?? []) as string[]).map(String);
  // Viene de una llamada del interfón que la casa ya autorizó: la entrada queda ligada a esa autorización.
  const llamada = llamadaId ? await llamadaVigente(supabase, condominioId, llamadaId) : null;
  // Nadie contestó y la regla permite registrarla: queda como entrada por regla de la casa, no como autorizada.
  const perdida = !llamada && perdidaId ? await llamadaSinRespuesta(supabase, condominioId, perdidaId) : null;
  // Con el interfón encendido, la confirmación se pide por ahí y no por teléfono.
  const conInterfon = moduloActivo(condominio.modulos, "interfon");
  const bloqueadas = conInterfon ? await casasBloqueadas(supabase, condominioId) : [];
  return (
    <>
      <Regreso />
      <h1 className="text-2xl">Visita sin QR</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">Entrada registrada en la bitácora.</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 font-semibold text-red">{error}</p>}
      {llamada && <p role="status" className="rounded-lg bg-green-soft p-3 font-semibold">La casa {llamada.unidad} autorizó a {llamada.visitante}. Completa los datos de la entrada.</p>}
      {perdida && (
        <p role="status" className="rounded-lg bg-amber-soft p-3 font-semibold">
          La casa {perdida.unidad} no contestó. {recordatorioRegistro(perdida.regla, perdida.motivo)} Completa los datos de la entrada.
        </p>
      )}
      {conInterfon && !llamada && !perdida && (
        <p className="rounded-lg bg-blue-soft p-3 text-sm font-semibold">
          Antes de permitir el acceso, <Link href="/vigilante/interfon" className="underline">llama a la casa desde Condomia</Link>. Si autoriza, este registro se abre con sus datos.
        </p>
      )}
      <form action={visitaSinQr} className="space-y-3 border-2 border-navy bg-surface p-4">
        {llamada && <input type="hidden" name="llamada" value={llamada.id} />}
        {perdida && <input type="hidden" name="sin_respuesta" value={perdida.id} />}
        <label className="block text-sm font-semibold">
          Nombre y apellido del visitante (obligatorio)
          <input name="visitante" required minLength={5} maxLength={80} pattern="\s*\S{2,}(\s+\S{2,})+\s*" title="Escribe nombre y apellido, por ejemplo Juan Pérez" autoComplete="off" autoCapitalize="words" placeholder="Ej. Juan Pérez" defaultValue={llamada?.visitante ?? perdida?.visitante} className={campo} />
        </label>
        <CampoUnidad validas={validas} fija={llamada?.unidad ?? perdida?.unidad} bloqueadas={llamada ? [] : bloqueadas} />
        <CampoPlaca />
        <div className="space-y-1 rounded-lg border border-line p-3">
          <FotoInput name="foto_ine" condominioId={condominioId} carpeta="identificaciones" etiqueta="Foto de la INE del visitante (obligatoria)" obligatoria="Falta la foto de la INE del visitante. Tómala antes de registrar la entrada." />
          <p className="text-xs text-mute">Sin la foto no se puede registrar la entrada. La foto de la INE solo la ve el administrador.</p>
        </div>
        <FotoInput name="foto_placa" condominioId={condominioId} carpeta="placas" etiqueta="Foto de la placa" />
        <EnvioAlCompletarFotos campos={["foto_ine", "foto_placa"]} />
        <p className="text-xs text-mute">{llamada || perdida || conInterfon ? "" : "Confirma con el residente antes de permitir el acceso. "}Al tomar la foto de la INE y la de la placa, la entrada se guarda sola; si la visita llega a pie, toca «Registrar entrada».</p>
        <BotonEnvio className={`${botonPrimario} w-full`} pendiente="Registrando…">Registrar entrada</BotonEnvio>
      </form>
    </>
  );
}
