import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { ahoraMs, fechaHora } from "@/lib/fechas";
import { COLUMNAS_LLAMADA, etiquetaLlamada, MOTIVOS, type Llamada } from "@/lib/interfon";
import { llamadaPorDevolver } from "@/app/interfon/datos";
import { vozActiva } from "@/lib/voz";
import { DevolverLlamada } from "../llamar-caseta";
import { Etiqueta } from "@/app/admin/ui";
import { AvisoSinLlamadas, cargarBloqueo, estaBloqueada } from "../../bloqueo";
import { PushBoton } from "../../push-boton";
import { Regreso } from "../../regreso";
import { EncabezadoInterfon } from "@/app/interfon/encabezado";
import { Tarjeta } from "../../tarjeta";

export const metadata = { title: "Llamadas de la caseta · Residente" };
// El segundo aviso de prueba sale 15 segundos después de tocar el botón.
export const maxDuration = 60;

export default async function LlamadasCaseta() {
  const { supabase, condominio, condominioId, unidad } = await contextoRol(["residente"]);
  if (!unidad) {
    return (
      <>
        <Regreso href="/residente">Inicio</Regreso>
        <Tarjeta titulo="Caseta" principal>
          <p className="text-mute">Tu cuenta no tiene una casa asignada. Pide a la administración que la agregue.</p>
        </Tarjeta>
      </>
    );
  }
  const [{ data }, bloqueo, pendiente] = await Promise.all([
    supabase.from("interfon_llamadas").select(COLUMNAS_LLAMADA).eq("condominio_id", condominioId).eq("unidad", unidad).order("creado_en", { ascending: false }).limit(15),
    cargarBloqueo(supabase, condominioId, unidad),
    vozActiva(condominio.modulos) ? llamadaPorDevolver(supabase, condominioId, unidad) : null,
  ]);
  const llamadas = (data ?? []) as Llamada[];
  const ahora = ahoraMs();
  return (
    <>
      <EncabezadoInterfon volver="/residente/interfon" etiquetaVolver="los mensajes con la caseta" titulo="Llamadas y avisos" subtitulo={`Casa ${unidad}`} />
      {estaBloqueada(bloqueo) ? <AvisoSinLlamadas /> : pendiente && <DevolverLlamada key={pendiente.id} ahoraServidor={ahora} llamada={{ id: pendiente.id, visitante: pendiente.visitante, creado_en: pendiente.creado_en, expira_en: pendiente.expira_en, dijoNo: pendiente.estado === "no_autorizada" }} />}
      {/* Sin los avisos encendidos, la llamada solo se ve con la app abierta. Con ellos encendidos queda la prueba con la app cerrada. */}
      <PushBoton soloActivar conPrueba />
      <Link href="/residente/interfon/reglas" className="flex min-h-14 touch-manipulation items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2 shadow-[0_1px_3px_rgb(19_44_75/0.12)] active:bg-track">
        <span>
          <span className="block font-extrabold">Si nadie contesta</span>
          <span className="block text-sm text-mute">Qué hace la caseta con visitas, paquetes y proveedores</span>
        </span>
        <span aria-hidden className="font-extrabold">›</span>
      </Link>
      <Tarjeta titulo="Llamadas de la caseta">
        {llamadas.length ? (
          <ul className="divide-y divide-line">
            {llamadas.map((l) => {
              const e = etiquetaLlamada(l, ahora);
              return (
                <li key={l.id}>
                  <Link href={`/residente/interfon/${l.id}`} className="flex min-h-14 touch-manipulation items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-extrabold">{l.visitante}</span>
                      <span className="block text-sm text-mute">{MOTIVOS[l.motivo]} · {fechaHora(l.creado_en)}{l.regla_usada_en ? " · Entró por la regla de tu casa" : ""}{l.no_antes_en ? " · Antes tu casa dijo que no" : ""}</span>
                    </span>
                    <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-mute">Cuando alguien llegue a la caseta a buscarte, aquí verás la llamada.</p>
        )}
      </Tarjeta>
      <p className="text-sm text-mute">Los mensajes los leen la caseta, las cuentas de tu casa y la administración. El interfón no usa ni muestra tu teléfono.</p>
    </>
  );
}
