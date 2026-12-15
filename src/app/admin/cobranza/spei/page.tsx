import type { Metadata } from "next";
import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { configSpei, speiHabilitado } from "@/lib/spei";
import { BotonEnvio } from "../../componentes";
import { generarClabeUnidad, reintentarSpei, simularSpei } from "../../spei-acciones";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Etiqueta, Titulo } from "../../ui";

export const metadata: Metadata = { title: "SPEI por unidad · Cobranza" };

type Clabe = { unidad: string; clabe: string | null; banco: string | null; creado_en: string };
type Transferencia = {
  id: string;
  unidad: string;
  monto: number;
  comision: number | null;
  ordenante: string | null;
  recibida_en: string;
  estado: string;
  detalle: string | null;
  folios: string[];
  saldo_favor: number;
};

const ESTADO: Record<string, { tono: string; texto: string }> = {
  aplicada: { tono: "verde", texto: "Aplicada" },
  revisar: { tono: "rojo", texto: "Por revisar" },
  recibida: { tono: "ambar", texto: "Recibida" },
};

/** Administración del pago de cuotas por SPEI con CLABE fija por unidad (Stripe México). */
export default async function SpeiAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const acceso = await configSpei(condominioId);

  if (!acceso) {
    return (
      <>
        <Titulo>SPEI por unidad</Titulo>
        <Aviso ok={sp.ok} error={sp.error} />
        <div className="max-w-3xl space-y-3 border-2 border-navy bg-surface p-4 text-sm">
          <p className="font-extrabold">Aún no está disponible para este condominio.</p>
          <ul className="list-disc space-y-1 pl-5">
            {!speiHabilitado() && <li>La función está apagada en el servidor (variables PAGOS_EN_LINEA y SPEI_POR_UNIDAD).</li>}
            <li>
              El condominio necesita su cuenta de Stripe México configurada en{" "}
              <Link href="/admin/configuracion" className="underline">
                Configuración
              </Link>{" "}
              con las transferencias bancarias activas.
            </li>
            <li>Por ahora solo funciona con llaves de prueba (sk_test_…).</li>
          </ul>
        </div>
      </>
    );
  }

  const [{ data: unidades }, { data: clabes }, { data: transferencias }] = await Promise.all([
    supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("activa", true).order("numero"),
    supabase.from("spei_clabes").select("unidad, clabe, banco, creado_en").eq("condominio_id", condominioId).eq("modo", acceso.modo).order("unidad"),
    supabase
      .from("spei_transferencias")
      .select("id, unidad, monto, comision, ordenante, recibida_en, estado, detalle, folios, saldo_favor")
      .eq("condominio_id", condominioId)
      .eq("modo", acceso.modo)
      .order("recibida_en", { ascending: false })
      .limit(200),
  ]);
  const listaClabes = (clabes ?? []) as Clabe[];
  const conClabe = new Set(listaClabes.filter((c) => c.clabe).map((c) => c.unidad));
  const sinClabe = (unidades ?? []).map((u) => String(u.numero)).filter((u) => !conClabe.has(u));
  const lista = (transferencias ?? []) as Transferencia[];
  const porRevisar = lista.filter((t) => t.estado === "revisar").length;

  return (
    <>
      <Titulo>SPEI por unidad</Titulo>
      <Aviso ok={sp.ok} error={sp.error} />
      {acceso.modo === "prueba" && (
        <p role="note" className="mb-4 max-w-3xl border-2 border-navy bg-amber-soft p-3 text-sm font-semibold text-amber">
          Modo de prueba: las CLABE no reciben dinero real. Usa «Simular transferencia» para probar.
        </p>
      )}
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Cada unidad tiene una CLABE propia en la cuenta de Stripe del condominio. Lo que el vecino transfiere se aplica solo a sus cuotas pendientes, de la más
        antigua a la más nueva, con folio. Si transfiere de más, el excedente queda como saldo a favor. Stripe cobra su comisión por cada transferencia recibida.
      </p>

      <details className="mb-4 max-w-3xl border-2 border-navy bg-surface">
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 font-extrabold">
          <span>Configuración en Stripe (una vez)</span>
        </summary>
        <ol className="list-decimal space-y-1 border-t border-line p-4 pl-9 text-sm">
          <li>En Stripe, Configuración → Métodos de pago: activar «Transferencias bancarias» (México).</li>
          <li>
            En Developers → Webhooks, al aviso que ya usa el condominio agregar el evento <code>customer_cash_balance_transaction.created</code>.
          </li>
          <li>El nombre que verá el vecino como beneficiario es el nombre del negocio en la cuenta de Stripe: debe ser el de la asociación.</li>
        </ol>
      </details>

      <section className="mb-6 grid max-w-3xl gap-4 sm:grid-cols-2">
        <form action={generarClabeUnidad} className="border-2 border-navy bg-surface p-4 text-sm">
          <p className="font-extrabold">Generar CLABE de una unidad</p>
          <p className="text-xs text-mute">Los propietarios también la obtienen solos desde su cuenta.</p>
          <label className="mt-2 block">
            Unidad
            <select name="unidad" required defaultValue="" className={campo}>
              <option value="" disabled>
                Elige…
              </option>
              {sinClabe.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <BotonEnvio className={`${botonPrimario} mt-3 w-full`} pendiente="Generando…">
            Generar CLABE
          </BotonEnvio>
        </form>
        {acceso.modo === "prueba" && (
          <form action={simularSpei} className="border-2 border-navy bg-surface p-4 text-sm">
            <p className="font-extrabold">Simular transferencia (prueba)</p>
            <label className="mt-2 block">
              Unidad con CLABE
              <select name="unidad" required defaultValue="" className={campo}>
                <option value="" disabled>
                  Elige…
                </option>
                {[...conClabe].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-2 block">
              Monto (MXN)
              <input name="monto" inputMode="decimal" required className={campo} placeholder="950" />
            </label>
            <BotonEnvio className={`${botonSecundario} mt-3 w-full`} pendiente="Enviando…">
              Simular
            </BotonEnvio>
          </form>
        )}
      </section>

      <h2 className="mb-2 text-xl">
        Transferencias recibidas{porRevisar > 0 && <span className="ml-2 text-base text-red">({porRevisar} por revisar)</span>}
      </h2>
      {lista.length === 0 ? (
        <p className="mb-6 text-sm text-mute">Todavía no llega ninguna transferencia.</p>
      ) : (
        <div className="mb-6 overflow-x-auto border-2 border-navy bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className={celda}>Fecha</th>
                <th className={celda}>Unidad</th>
                <th className={celda}>Monto</th>
                <th className={celda}>Comisión Stripe</th>
                <th className={celda}>Estado</th>
                <th className={celda}>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((t) => (
                <tr key={t.id}>
                  <td className={celda}>{fechaHora(t.recibida_en)}</td>
                  <td className={celda}>{t.unidad}</td>
                  <td className={celda}>{mxn(Number(t.monto))}</td>
                  <td className={celda}>{t.comision != null ? mxn(Number(t.comision)) : "—"}</td>
                  <td className={celda}>
                    <Etiqueta tono={ESTADO[t.estado]?.tono}>{ESTADO[t.estado]?.texto ?? t.estado}</Etiqueta>
                  </td>
                  <td className={celda}>
                    {t.ordenante && <span className="block text-mute">{t.ordenante}</span>}
                    {t.folios.length > 0 && <span className="block">Folios {t.folios.join(", ")}</span>}
                    {Number(t.saldo_favor) > 0 && <span className="block">{mxn(Number(t.saldo_favor))} a saldo a favor</span>}
                    {t.detalle && <span className="block text-red">{t.detalle}</span>}
                    {t.estado === "revisar" && (
                      <form action={reintentarSpei.bind(null, t.id)}>
                        <BotonEnvio className={`${botonSecundario} mt-1`} pendiente="Reintentando…">
                          Reintentar
                        </BotonEnvio>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mb-2 text-xl">CLABE por unidad ({conClabe.size})</h2>
      {listaClabes.length === 0 ? (
        <p className="text-sm text-mute">Ninguna unidad tiene CLABE todavía.</p>
      ) : (
        <ul className="grid max-w-3xl gap-1 text-sm sm:grid-cols-2">
          {listaClabes.map((c) => (
            <li key={c.unidad} className="border-b border-line py-1">
              <span className="font-extrabold">{c.unidad}</span> · <span className="select-all tracking-wide">{c.clabe ?? "pendiente"}</span>
              {c.banco && <span className="text-mute"> · {c.banco}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
