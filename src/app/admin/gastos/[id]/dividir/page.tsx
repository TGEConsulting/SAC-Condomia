import Link from "next/link";
import { notFound } from "next/navigation";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { SelectorFondo, valorFondo } from "@/app/finanzas/selector-fondo";
import { dividirGasto } from "../../../finanzas-acciones";
import { BotonConfirmar, BotonEnvio } from "../../../componentes";
import { Aviso, botonPrimario, Titulo } from "../../../ui";
import { SumaPartidas } from "./suma";

type Partida = { concepto: string | null; monto: number; categoria_id: string | null; fondo: string | null; proyecto_id: string | null };

const control = "mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2";

export default async function DividirGasto({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; filas?: string }>;
}) {
  const { id } = await params;
  const { ok, error, filas } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, condominioId, presidente } = await contextoAdmin();
  const [{ data: gasto }, { data: partidasData }, { data: categorias }, { data: proyectosData }] = await Promise.all([
    supabase.from("gastos").select("id, concepto, monto, fecha, estado, proveedor, referencia").eq("id", id).eq("condominio_id", condominioId).maybeSingle(),
    supabase.from("gasto_partidas").select("concepto, monto, categoria_id, fondo, proyecto_id").eq("gasto_id", id).order("orden"),
    supabase.from("categorias_gasto").select("id, nombre, tipo").eq("condominio_id", condominioId).eq("activa", true).order("orden"),
    supabase.from("proyectos").select("id, nombre").eq("condominio_id", condominioId).eq("cerrado", false).order("nombre"),
  ]);
  if (!gasto) notFound();
  const partidas = (partidasData ?? []) as Partida[];
  const proyectos = (proyectosData ?? []) as { id: string; nombre: string }[];
  const grupos: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };
  const puedeEditar = gasto.estado !== "rechazado" && (presidente || gasto.estado === "pendiente");
  const pedidas = Number(filas) | 0;
  const n = Math.min(20, Math.max(partidas.length + 2, 4, pedidas));
  const renglones: (Partida | null)[] = Array.from({ length: n }, (_, i) => partidas[i] ?? null);
  const formId = "form-partidas";

  return (
    <>
      <Link href="/admin/gastos" className="inline-flex min-h-11 items-center text-sm underline">
        ← Gastos
      </Link>
      <Titulo>Dividir gasto entre fondos</Titulo>
      <Aviso ok={ok} error={error} />

      <section className="mb-6 border-2 border-navy bg-surface p-5">
        <p className="font-extrabold">{gasto.concepto}</p>
        <p className="text-sm text-mute">
          {[fechaCorta(`${gasto.fecha}T12:00:00`), gasto.proveedor, gasto.referencia, gasto.estado].filter(Boolean).join(" · ")}
        </p>
        <p className="text-2xl font-extrabold tabular-nums">{mxn(Number(gasto.monto))}</p>
        <p className="mt-2 max-w-prose text-sm text-mute">
          Cuando una factura paga cosas de distintos fondos, captura una partida por cada parte con su monto, categoría y fondo o proyecto. Las partidas deben sumar el total del gasto.
          El gasto sigue siendo uno solo para la aprobación, el comprobante y el pago; los reportes de fondos, categorías y proyectos usan las partidas.
        </p>
      </section>

      {!puedeEditar ? (
        <p className="text-mute">
          {gasto.estado === "rechazado" ? "El gasto está rechazado." : "Solo el Presidente puede dividir un gasto ya aprobado."}
        </p>
      ) : (
        <form id={formId} action={dividirGasto.bind(null, gasto.id)} className="space-y-4">
          <input type="hidden" name="filas" value={n} />
          <ol className="space-y-3">
            {renglones.map((p, i) => (
              <li key={i} className="grid gap-3 border-2 border-navy bg-surface p-4 md:grid-cols-[2fr_1fr_1.5fr_1.5fr]">
                <label className="block text-sm font-semibold">
                  Partida {i + 1}: concepto
                  <input name={`concepto_${i}`} defaultValue={p?.concepto ?? ""} maxLength={120} placeholder="Refacciones, mano de obra…" className={control} />
                </label>
                <label className="block text-sm font-semibold">
                  Monto
                  <input name={`monto_${i}`} type="number" min={0.01} step="0.01" defaultValue={p ? Number(p.monto) : ""} className={control} />
                </label>
                <label className="block text-sm font-semibold">
                  Categoría
                  <select name={`categoria_${i}`} defaultValue={p?.categoria_id ?? ""} className={control}>
                    <option value="">Sin categoría</option>
                    {Object.entries(grupos).map(([tipo, titulo]) => (
                      <optgroup key={tipo} label={titulo}>
                        {(categorias ?? []).filter((c) => c.tipo === tipo).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Fondo que lo paga
                  <SelectorFondo name={`fondo_${i}`} proyectos={proyectos} automatico="Automático: fijo → ordinaria, variable → reserva" valor={p ? valorFondo(p) : ""} className={control} />
                </label>
              </li>
            ))}
          </ol>
          <p className="text-sm text-mute">Deja vacíos los renglones que no uses.</p>
          {n < 20 && (
            <Link href={`/admin/gastos/${gasto.id}/dividir?filas=${Math.min(20, n + 4)}`} className="inline-flex min-h-11 items-center text-sm underline">
              Agregar más renglones (hazlo antes de capturar: se recarga la página)
            </Link>
          )}
          <SumaPartidas formId={formId} total={Number(gasto.monto)} />
          <BotonEnvio className={botonPrimario} pendiente="Guardando…">Guardar división</BotonEnvio>
        </form>
      )}

      {puedeEditar && partidas.length > 0 && (
        <form action={dividirGasto.bind(null, gasto.id)} className="mt-6">
          <input type="hidden" name="filas" value={0} />
          <BotonConfirmar mensaje="¿Quitar la división? El gasto volverá a contar completo en su categoría y fondo." className="min-h-11 border-2 border-navy px-4 font-extrabold">
            Quitar la división
          </BotonConfirmar>
        </form>
      )}
    </>
  );
}
