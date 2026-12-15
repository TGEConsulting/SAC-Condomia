import { contextoRol } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { configSpei } from "@/lib/spei";
import { BotonEnvio } from "@/app/admin/componentes";
import { Tarjeta } from "../tarjeta";
import { Regreso } from "../regreso";
import { obtenerMiClabe } from "../spei-acciones";

export const metadata = { title: "Pagar por SPEI · Residente" };

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const regreso = <Regreso href="/residente/perfil">Cuenta</Regreso>;

type Transferencia = { id: string; monto: number; recibida_en: string; estado: string; folios: string[]; saldo_favor: number };

/** CLABE fija de la unidad para pagar cuotas por SPEI: lo que el vecino transfiere se aplica solo a sus cuotas. */
export default async function PagarSpei({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, condominioId, unidad } = await contextoRol(["residente"]);
  const acceso = await configSpei(condominioId);
  if (!acceso || !unidad) {
    return (
      <>
        {regreso}
        <Tarjeta titulo="Pagar por SPEI" principal>
          <p className="text-sm">El pago por SPEI con CLABE propia aún no está disponible en tu condominio. Puedes pagar como siempre desde «Cómo pagar» en tu cuenta.</p>
        </Tarjeta>
      </>
    );
  }
  const { data: contactoFila } = await supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad });
  if (((contactoFila ?? []) as { tipo: string }[])[0]?.tipo !== "propietario") {
    return (
      <>
        {regreso}
        <Tarjeta titulo="Pagar por SPEI" principal>
          <p className="text-sm">La CLABE para pagar cuotas es solo para los propietarios de la unidad.</p>
        </Tarjeta>
      </>
    );
  }

  const [{ data: clabe }, { data: cuotas }, { data: transferencias }, { data: favor }] = await Promise.all([
    supabase.from("spei_clabes").select("clabe, banco, titular").eq("condominio_id", condominioId).eq("unidad", unidad).eq("modo", acceso.modo).maybeSingle(),
    supabase.from("cuotas").select("monto, recargo, monto_pagado, vence").eq("condominio_id", condominioId).eq("unidad", unidad).not("estado", "in", "(pagada,cancelada)"),
    supabase.from("spei_transferencias").select("id, monto, recibida_en, estado, folios, saldo_favor").eq("condominio_id", condominioId).eq("unidad", unidad).order("recibida_en", { ascending: false }).limit(10),
    supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId).eq("unidad", unidad),
  ]);
  const pendientes = (cuotas ?? []).map((c) => Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado))).filter((s) => s > 0.009);
  const adeudo = Math.round(pendientes.reduce((a, b) => a + b, 0) * 100) / 100;
  const aFavor = Math.round((favor ?? []).reduce((a, s) => a + Number(s.monto) - Number(s.aplicado), 0) * 100) / 100;
  const lista = (transferencias ?? []) as Transferencia[];

  return (
    <>
      {regreso}
      <div className="space-y-4">
        <Tarjeta titulo="Pagar por SPEI" principal>
          {acceso.modo === "prueba" && (
            <p role="note" className="mb-3 border-2 border-navy bg-amber-soft p-3 text-sm font-semibold text-amber">
              Modo de prueba: esta CLABE no recibe dinero real. No transfieras a ella.
            </p>
          )}
          {error && (
            <p role="alert" className="mb-3 bg-red-soft p-3 text-sm font-semibold text-red">
              {error}
            </p>
          )}
          <p className="text-sm">
            Tu unidad tiene una CLABE propia. Transfiere desde tu banco por SPEI y el pago se aplica solo a tus cuotas, de la más antigua a la más nueva, sin
            mandar comprobante. Si transfieres de más, queda como saldo a favor.
          </p>
          {clabe?.clabe ? (
            <dl className="mt-3 space-y-2 border-t-2 border-navy pt-3 text-sm">
              <div>
                <dt className="text-mute">CLABE de la unidad {unidad}</dt>
                <dd className="select-all text-xl font-extrabold tracking-wider">{clabe.clabe}</dd>
              </div>
              {clabe.banco && (
                <div>
                  <dt className="text-mute">Banco</dt>
                  <dd className="font-semibold">{clabe.banco}</dd>
                </div>
              )}
              {clabe.titular && (
                <div>
                  <dt className="text-mute">Beneficiario</dt>
                  <dd className="font-semibold">{clabe.titular}</dd>
                </div>
              )}
              <p className="text-xs text-mute">Guárdala como contacto en tu banco. Es solo para tu unidad: no la compartas con otros vecinos.</p>
            </dl>
          ) : (
            <form action={obtenerMiClabe} className="mt-3">
              <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-tinta-fija" pendiente="Generando…">
                Obtener mi CLABE
              </BotonEnvio>
            </form>
          )}
        </Tarjeta>

        <Tarjeta titulo="Tu saldo">
          <p className="text-sm">
            {adeudo > 0 ? (
              <>
                Por pagar: <strong className="text-lg">{MXN.format(adeudo)}</strong> en {pendientes.length} {pendientes.length === 1 ? "cuota" : "cuotas"}.
              </>
            ) : (
              "No tienes cuotas pendientes."
            )}
          </p>
          {aFavor > 0.009 && <p className="mt-1 text-sm">Saldo a favor: {MXN.format(aFavor)}. La administración lo aplica a tus siguientes cuotas.</p>}
          <p className="mt-2 text-xs text-mute">El pago suele verse aquí en menos de una hora en día hábil; en fin de semana o día festivo, el siguiente día hábil.</p>
        </Tarjeta>

        {lista.length > 0 && (
          <Tarjeta titulo="Tus transferencias">
            <ul className="divide-y divide-line text-sm">
              {lista.map((t) => (
                <li key={t.id} className="py-2">
                  <span className="font-semibold">{MXN.format(Number(t.monto))}</span> · {fechaCorta(t.recibida_en)} ·{" "}
                  {t.estado === "aplicada"
                    ? `aplicada${t.folios.length ? ` (folios ${t.folios.join(", ")})` : ""}${Number(t.saldo_favor) > 0 ? `, ${MXN.format(Number(t.saldo_favor))} a favor` : ""}`
                    : t.estado === "revisar"
                      ? "la administración la está revisando"
                      : "recibida, aplicándose"}
                </li>
              ))}
            </ul>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
