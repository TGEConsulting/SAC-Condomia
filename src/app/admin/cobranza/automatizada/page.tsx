import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado } from "@/lib/envio";
import { fechaHora } from "@/lib/fechas";
import { ejecutarCobranza, guardarReglas } from "../../acciones";
import { botonPrimario, campo, celda, Etiqueta, Tabla, Titulo } from "../../ui";

const CANALES = [
  ["correo", "Correo"],
  ["whatsapp", "WhatsApp"],
  ["push", "Notificación en la app"],
] as const;

export default async function Automatizada() {
  const { supabase, condominioId } = await contextoAdmin();
  const [{ data: reglas }, { data: historial }] = await Promise.all([
    supabase.from("cobranza_reglas").select("*").eq("condominio_id", condominioId).maybeSingle(),
    supabase
      .from("cobranza_recordatorios")
      .select("id, tipo, canal, estado, detalle, generado_en, cuotas(unidad, concepto)")
      .eq("condominio_id", condominioId)
      .order("generado_en", { ascending: false })
      .limit(40),
  ]);
  const r = reglas ?? { activa: true, dias_antes: 3, canales: ["correo"] };
  const pendientes = historial?.filter((h) => h.estado === "pendiente_envio").length ?? 0;

  return (
    <>
      <Link href="/admin/cobranza" className="text-sm underline">
        ← Cobranza
      </Link>
      <Titulo>Cobranza automatizada</Titulo>

      <p className="mb-6 border-2 border-navy bg-amber-soft p-3 text-sm font-semibold text-amber">
        {correoConfigurado()
          ? "Envío por correo activo. WhatsApp y notificaciones en la app aún no están conectados: esos recordatorios quedan pendientes de envío."
          : "El envío de correo aún no está configurado en el servidor. Los recordatorios se generan y quedan pendientes de envío."}
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={guardarReglas} className="space-y-4 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Reglas de recordatorio</h2>
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" name="activa" defaultChecked={r.activa} className="size-5 accent-[#8cc56f]" />
            Cobranza automatizada activa
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Recordar con cuántos días de anticipación</span>
            <input name="dias_antes" type="number" min={0} max={30} defaultValue={r.dias_antes} className={campo} />
          </label>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Canales</legend>
            {CANALES.map(([k, etiqueta]) => (
              <label key={k} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name={`canal_${k}`}
                  defaultChecked={r.canales.includes(k)}
                  className="size-5 accent-[#8cc56f]"
                />
                {etiqueta}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-mute">
            Además del recordatorio previo, las cuotas ya vencidas reciben un recordatorio de mora.
          </p>
          <button className={botonPrimario}>Guardar reglas</button>
        </form>

        <div className="space-y-4 border-2 border-navy bg-surface p-5">
          <h2 className="text-xl">Ejecución</h2>
          <p className="text-sm">
            Genera los recordatorios que corresponden hoy según las reglas. No duplica los que ya existen.
          </p>
          <form action={ejecutarCobranza}>
            <button className={botonPrimario}>Ejecutar ahora</button>
          </form>
          <p className="text-sm text-mute">{pendientes} recordatorios pendientes de envío.</p>
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-xl">Historial</h2>
      <Tabla columnas={["Fecha", "Unidad", "Concepto", "Tipo", "Canal", "Estado"]} vacio="Aún no se ha ejecutado la cobranza.">
        {(historial ?? []).map((h) => {
          const c = h.cuotas as unknown as { unidad: string; concepto: string } | null;
          return (
            <tr key={h.id}>
              <td className={celda}>{fechaHora(h.generado_en)}</td>
              <td className={`${celda} font-extrabold`}>{c?.unidad}</td>
              <td className={celda}>{c?.concepto}</td>
              <td className={celda}>
                <Etiqueta tono={h.tipo === "vencida" ? "rojo" : "ambar"}>{h.tipo === "vencida" ? "Mora" : "Previo"}</Etiqueta>
              </td>
              <td className={`${celda} capitalize`}>{h.canal}</td>
              <td className={celda}>
                <Etiqueta tono={h.estado === "enviado" ? "verde" : h.estado === "fallido" ? "rojo" : "gris"}>
                  {h.estado.replace("_", " ")}
                </Etiqueta>
                {h.detalle && <p className="mt-1 text-xs text-mute">{h.detalle}</p>}
              </td>
            </tr>
          );
        })}
      </Tabla>
    </>
  );
}
