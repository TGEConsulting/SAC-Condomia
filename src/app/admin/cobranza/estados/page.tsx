import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { correoConfigurado } from "@/lib/envio";
import { prepararEstados } from "@/lib/estados";
import { hoyISO } from "@/lib/fechas";
import { MESES, mxn } from "@/lib/finanzas";
import { enviarEstadosDeCuenta } from "../../estados-acciones";
import { BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, celda, Tabla, Titulo } from "../../ui";

export const maxDuration = 60;

export default async function Estados({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const hoy = hoyISO();
  const periodo = `${hoy.slice(0, 7)}-01`;
  const etiqueta = `${MESES[Number(hoy.slice(5, 7)) - 1]} ${hoy.slice(0, 4)}`;
  const { unidades, pendientes, sinCorreo } = await prepararEstados(supabase, condominioId, periodo, hoy);
  const { count: enviadosMes } = await supabase.from("envios_estado_cuenta").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("periodo", periodo).eq("estado", "enviado");
  const correos = pendientes.reduce((s, u) => s + u.destinatarios.length, 0);
  const total = unidades.reduce((s, u) => s + u.total, 0);

  return (
    <>
      <Link href="/admin/cobranza" className="inline-flex min-h-11 items-center text-sm underline">
        ← Cobranza
      </Link>
      <Titulo>Estados de cuenta por correo</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Envía a cada propietario el resumen de sus cuotas pendientes, con la CLABE para pagar. Solo se envía a las unidades con saldo, a los correos del Directorio, y no se repite a quien ya lo recibió en {etiqueta}.
      </p>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        {[
          ["Unidades con saldo", unidades.length],
          ["Por enviar", `${pendientes.length} unidades · ${correos} correos`],
          ["Ya enviados este mes", enviadosMes ?? 0],
          ["Sin ningún correo", sinCorreo],
        ].map(([e, v]) => (
          <div key={String(e)} className="border-2 border-navy bg-surface p-4">
            <p className="text-sm font-semibold text-mute">{e}</p>
            <p className="text-xl font-extrabold">{v}</p>
          </div>
        ))}
      </div>

      <form action={enviarEstadosDeCuenta} className="mb-8 max-w-xl space-y-3 border-2 border-navy bg-surface p-4">
        <h2 className="text-xl">Enviar estados de cuenta de {etiqueta}</h2>
        <p className="text-sm">Se envían de 25 unidades en 25. Total por cobrar en el condominio: {mxn(total)}.</p>
        {!correoConfigurado() && <p className="rounded-lg bg-amber-soft p-3 text-sm font-semibold text-amber">El envío de correo no está configurado en el servidor.</p>}
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="confirmo" className="size-5 accent-[#8cc56f]" />
          Confirmo que se enviarán correos reales a los propietarios
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Enviando…" disabled={pendientes.length === 0}>
          Enviar siguiente lote
        </BotonEnvio>
      </form>

      <Tabla columnas={["Unidad", "Saldo", "Cuotas", "Correos por enviar"]} vacio="Ninguna unidad tiene saldo pendiente.">
        {unidades.map((u) => (
          <tr key={u.unidad}>
            <td className={`${celda} font-extrabold`}>{u.unidad}</td>
            <td className={celda}>{mxn(u.total)}</td>
            <td className={celda}>{u.filas.length}</td>
            <td className={`${celda} text-xs`}>{u.destinatarios.length ? u.destinatarios.map((d) => d.correo).join(", ") : "—"}</td>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
