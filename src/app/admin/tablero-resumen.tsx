import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { conVenceEfectivo } from "@/lib/cuotas";
import { nombreMes } from "@/lib/fechas";
import { cargarEstadoFinanciero, cargarMorosidad, mxn } from "@/lib/finanzas";

type C = { id: string; unidad: string; tipo: string; vence: string; monto: number; recargo: number; monto_pagado: number };
type Ab = { cuota_id: string; monto: number };
type Inc = { estado: string; creado_en: string; resuelta_en: string | null };

const MESES = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const ESTADO_INC: [string, string, string][] = [
  ["nueva", "Nuevas", "var(--red)"],
  ["en_proceso", "En proceso", "var(--orange)"],
  ["resuelta", "Resueltas", "var(--blue)"],
  ["cerrada", "Cerradas", "var(--green)"],
];
const pct = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 1000) / 10 : 0);
const ultimoDia = (anio: string, mes: string) => new Date(Date.UTC(Number(anio), Number(mes), 0)).toISOString().slice(0, 10);

/** Lee todas las filas de una consulta por páginas de 1,000 (el máximo que entrega Supabase). */
async function todas<T>(pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; desde < 100000; desde += 1000) {
    const { data, error } = await pagina(desde, desde + 999);
    if (error) throw new Error(`No se pudo leer el tablero: ${error.message}`);
    const lote = (data ?? []) as T[];
    filas.push(...lote);
    if (lote.length < 1000) break;
  }
  return filas;
}

/**
 * Tablero del Resumen: indicadores del año o de un mes. La cobranza y el dinero salen de los mismos cálculos que Finanzas
 * (Morosidad y Estado financiero); el estado de las unidades se calcula al cierre del periodo elegido.
 */
export async function TableroResumen({ supabase, condominioId, anio, mes, hoy }: { supabase: SupabaseClient; condominioId: string; anio: string; mes: string; hoy: string }) {
  const anioHoy = hoy.slice(0, 4);
  const mesHoy = hoy.slice(0, 7);
  const enCurso = anio === anioHoy;
  // Corte: fin del mes elegido (o del año), nunca después de hoy
  const corteBruto = mes ? ultimoDia(anio, mes) : `${anio}-12-31`;
  const corte = corteBruto > hoy ? hoy : corteBruto;
  const mesCorte = corte.slice(0, 7);
  const periodo = mes ? `${anio}-${mes}` : anio;

  const [morosidad, estado, cuotasBase, abonosDespues, { data: unidades }, { data: bloqueos }, { data: favor }, incidencias, { data: primera }, gastosPend, avisosPend] = await Promise.all([
    cargarMorosidad(supabase, condominioId, `${anio}-01-01`),
    cargarEstadoFinanciero(supabase, condominioId, Number(anio)),
    todas<C & { vence_efectiva?: string | null }>((a, b) =>
      supabase.from("cuotas").select("id, unidad, tipo, vence, vence_efectiva, monto, recargo, monto_pagado").eq("condominio_id", condominioId).neq("estado", "cancelada").lte("vence", corte).order("id").range(a, b),
    ),
    // Pagos posteriores al corte: se descuentan para ver cada cuota como estaba ese día
    corte < hoy
      ? todas<Ab>((a, b) => supabase.from("abonos").select("cuota_id, monto").eq("condominio_id", condominioId).gt("fecha", corte).order("id").range(a, b))
      : Promise.resolve([] as Ab[]),
    supabase.from("unidades").select("numero").eq("condominio_id", condominioId).eq("activa", true),
    supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId }),
    supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId),
    todas<Inc>((a, b) => supabase.from("incidencias").select("estado, creado_en, resuelta_en").eq("condominio_id", condominioId).gte("creado_en", `${anio}-01-01`).lt("creado_en", `${Number(anio) + 1}-01-01`).order("id").range(a, b)),
    supabase.from("cuotas").select("vence").eq("condominio_id", condominioId).order("vence").limit(1),
    supabase.from("gastos").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
    supabase.from("avisos_pago").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
  ]);

  // ---- Cobranza (cuota ordinaria, igual que Finanzas › Morosidad)
  const filas = morosidad.filter((m) => (mes ? m.periodo.startsWith(periodo) : m.periodo.startsWith(anio)));
  const facturado = filas.reduce((s, m) => s + m.facturado, 0);
  const cobrado = filas.reduce((s, m) => s + m.cobrado, 0);
  const porCobrar = filas.reduce((s, m) => s + m.pendiente, 0);
  const enMora = filas.filter((m) => m.periodo.slice(0, 7) < mesHoy).reduce((s, m) => s + m.pendiente, 0);
  const morosidadPct = pct(porCobrar, facturado);
  const serieMor = MESES.map((m) => {
    const fm = morosidad.filter((x) => x.periodo.startsWith(`${anio}-${m}`));
    const f = fm.reduce((s, x) => s + x.facturado, 0);
    return { m, porcentaje: pct(fm.reduce((s, x) => s + x.pendiente, 0), f), hay: f > 0 };
  });

  // ---- Unidades al corte
  const despues = new Map<string, number>();
  for (const a of abonosDespues) despues.set(a.cuota_id, (despues.get(a.cuota_id) ?? 0) + Number(a.monto));
  const cuotas = conVenceEfectivo(cuotasBase) as C[];
  const saldoAlCorte = (c: C) => Math.max(0, Math.round((Number(c.monto) + Number(c.recargo) - (Number(c.monto_pagado) - (despues.get(c.id) ?? 0))) * 100) / 100);
  const activas = new Set((unidades ?? []).map((u) => u.numero as string));
  const mesesMora = new Map<string, Set<string>>();
  const conMora = new Set<string>();
  for (const c of cuotas) {
    if (!activas.has(c.unidad) || c.vence.slice(0, 7) >= mesCorte || saldoAlCorte(c) <= 0.009) continue;
    conMora.add(c.unidad);
    if (c.tipo === "ordinaria") {
      const s = mesesMora.get(c.unidad) ?? new Set<string>();
      s.add(c.vence.slice(0, 7));
      mesesMora.set(c.unidad, s);
    }
  }
  // Bloqueadas: hoy, las que calcula el sistema; en un periodo pasado, la regla de dos meses o más de cuota ordinaria en mora
  const bloqueadas =
    corte === hoy
      ? new Set(((bloqueos ?? []) as { unidad: string; por_morosidad: boolean; por_fondo: boolean }[]).filter((b) => (b.por_morosidad || b.por_fondo) && activas.has(b.unidad)).map((b) => b.unidad)).size
      : [...mesesMora.values()].filter((s) => s.size >= 2).length;
  const totalUnidades = activas.size;
  const unidadesMora = conMora.size;
  const alCorriente = totalUnidades - unidadesMora;

  // ---- Dinero (Estado financiero)
  const idx = mes ? Number(mes) - 1 : enCurso ? Number(hoy.slice(5, 7)) - 1 : 11;
  const sumar = (v: number[]) => (mes ? (v[Number(mes) - 1] ?? 0) : v.reduce((a, b) => a + b, 0));
  const ingresos = sumar(estado.totalIngresos);
  const egresos = sumar(estado.totalGastos);
  const reserva = sumar(estado.ingresos.find((f) => f.concepto === "Fondo de reserva")?.meses ?? []);
  const saldoCuentas = estado.saldoFinal[idx] ?? 0;
  const aFavor = (favor ?? []).reduce((s, x) => s + Number(x.monto) - Number(x.aplicado), 0);
  const mesesVisibles = enCurso ? Number(hoy.slice(5, 7)) : 12;
  const tope = Math.max(1, ...MESES.slice(0, mesesVisibles).flatMap((_, i) => [estado.totalIngresos[i] ?? 0, estado.totalGastos[i] ?? 0]));

  // ---- Incidencias del periodo
  const incPeriodo = incidencias.filter((i) => (mes ? i.creado_en.startsWith(periodo) : true));
  const porEstado = ESTADO_INC.map(([clave, nombre, color]) => ({ nombre, color, n: incPeriodo.filter((i) => i.estado === clave).length }));
  const resueltas = incPeriodo.filter((i) => i.resuelta_en);
  const diasResolucion = resueltas.length
    ? Math.round((resueltas.reduce((s, i) => s + (new Date(i.resuelta_en as string).getTime() - new Date(i.creado_en).getTime()), 0) / resueltas.length / 86400000) * 10) / 10
    : null;
  const maxInc = Math.max(1, ...porEstado.map((e) => e.n));

  // ---- Filtros
  const primerAnio = Number((primera?.[0]?.vence as string | undefined)?.slice(0, 4) ?? anioHoy);
  const anios = Array.from({ length: Number(anioHoy) - primerAnio + 1 }, (_, i) => String(Number(anioHoy) - i));
  const enlace = (a: string, m = "") => `/admin?anio=${a}${m ? `&mes=${m}` : ""}#tablero`;
  const chip = (activo: boolean) => `flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold ${activo ? "bg-green text-tinta-fija" : "bg-surface"}`;
  const nombrePeriodo = mes ? `${nombreMes(periodo)} ${anio}` : anio;

  const grupo = (titulo: string, tarjetas: { e: string; v: string; nota?: string; tono?: string; href?: string }[]) => (
    <div>
      <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-mute">{titulo}</h3>
      <div className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
        {tarjetas.map((t) => {
          const cuerpo = (
            <>
              <span className="block text-sm font-semibold text-mute">{t.e}</span>
              <span className={`block text-xl font-extrabold tabular-nums sm:text-2xl ${t.tono ?? ""}`}>{t.v}</span>
              {t.nota && <span className="block text-xs text-mute">{t.nota}</span>}
            </>
          );
          const clase = "block min-w-0 border-2 border-navy bg-surface p-3 shadow-[4px_4px_0_var(--navy)] sm:p-4";
          return t.href ? (
            <Link key={t.e} href={t.href} className={`${clase} touch-manipulation hover:bg-track`}>
              {cuerpo}
            </Link>
          ) : (
            <div key={t.e} className={clase}>
              {cuerpo}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section id="tablero" aria-labelledby="titulo-tablero" className="mb-8 scroll-mt-4 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-tablero" className="text-2xl">
          Indicadores · <span className="capitalize">{nombrePeriodo}</span>
        </h2>
        <nav aria-label="Año" className="flex flex-wrap gap-2">
          {anios.map((a) => (
            <Link key={a} href={enlace(a)} aria-current={a === anio && !mes ? "page" : undefined} className={chip(a === anio)}>
              {a}
            </Link>
          ))}
        </nav>
      </div>
      <nav aria-label="Mes" className="-mt-3 flex flex-wrap gap-1.5">
        <Link href={enlace(anio)} aria-current={!mes ? "page" : undefined} className={chip(!mes)}>
          Todo el año
        </Link>
        {MESES.slice(0, mesesVisibles).map((m) => (
          <Link key={m} href={enlace(anio, m)} aria-current={mes === m ? "page" : undefined} className={`${chip(mes === m)} capitalize`}>
            {nombreMes(`${anio}-${m}`)}
          </Link>
        ))}
      </nav>

      {grupo("Unidades", [
        { e: "Al corriente", v: `${alCorriente} de ${totalUnidades}`, nota: `${pct(alCorriente, totalUnidades)} % de las unidades`, tono: "text-navy dark:text-green", href: "/admin/cobranza" },
        { e: "En mora", v: String(unidadesMora), nota: "Con algo sin pagar al terminar su mes", tono: unidadesMora ? "text-red" : "", href: "/admin/cobranza" },
        { e: "Bloqueadas", v: String(bloqueadas), nota: corte === hoy ? "Hoy, según las reglas de bloqueo" : "2 meses o más de ordinaria en mora", tono: bloqueadas ? "text-red" : "", href: "/admin/cobranza/bloqueadas" },
        { e: "Saldos a favor", v: mxn(aFavor), nota: "Disponible hoy", href: "/admin/cobranza" },
      ])}

      {grupo("Cobranza de cuota ordinaria", [
        { e: "Facturado", v: mxn(facturado), href: `/admin/finanzas?vista=morosidad&anio=${anio}` },
        { e: "Cobrado", v: mxn(cobrado), nota: `Efectividad ${pct(cobrado, facturado)} %`, href: `/admin/finanzas?vista=morosidad&anio=${anio}` },
        { e: "Por cobrar", v: mxn(porCobrar), nota: `Morosidad ${morosidadPct} %`, tono: morosidadPct >= 15 ? "text-red" : "", href: "/admin/cobranza" },
        { e: "En mora", v: mxn(enMora), nota: "Pendiente de meses ya terminados", tono: enMora > 0.009 ? "text-red" : "", href: "/admin/cobranza" },
      ])}

      {grupo("Finanzas", [
        { e: "Ingresos", v: mxn(ingresos), nota: `Fondo de reserva ${mxn(reserva)}`, href: `/admin/finanzas?anio=${anio}` },
        { e: "Egresos", v: mxn(egresos), href: `/admin/finanzas?anio=${anio}` },
        { e: "Flujo", v: mxn(ingresos - egresos), nota: ingresos ? `Gasto ${pct(egresos, ingresos)} % de lo ingresado` : undefined, tono: ingresos - egresos < 0 ? "text-red" : "text-navy dark:text-green", href: `/admin/finanzas?anio=${anio}` },
        { e: "Saldo en cuentas", v: mxn(saldoCuentas), nota: `Al cierre de ${mes || !enCurso ? nombrePeriodo : nombreMes(mesHoy)}`, href: "/admin/finanzas/cuentas" },
      ])}

      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="border-2 border-navy bg-surface p-4">
          <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-lg font-extrabold">Ingresos y egresos por mes · {anio}</span>
            <span className="flex gap-3 text-xs text-mute">
              <span className="flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-sm" style={{ background: "var(--blue)" }} />Ingresos</span>
              <span className="flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-sm" style={{ background: "var(--orange)" }} />Egresos</span>
            </span>
          </figcaption>
          <div className="flex h-44 items-end gap-1.5" role="img" aria-label={`Ingresos y egresos por mes de ${anio}: ${MESES.slice(0, mesesVisibles).map((m, i) => `${nombreMes(`${anio}-${m}`)} ingresos ${mxn(estado.totalIngresos[i] ?? 0)}, egresos ${mxn(estado.totalGastos[i] ?? 0)}`).join("; ")}`}>
            {MESES.slice(0, mesesVisibles).map((m, i) => (
              <Link key={m} href={enlace(anio, m)} title={`${nombreMes(`${anio}-${m}`)}: ingresos ${mxn(estado.totalIngresos[i] ?? 0)} · egresos ${mxn(estado.totalGastos[i] ?? 0)}`} className={`flex h-full flex-1 flex-col justify-end gap-1 rounded-sm ${mes === m ? "bg-track" : "hover:bg-track"}`}>
                <span className="flex flex-1 items-end justify-center gap-0.5">
                  <span className="w-1/2 rounded-t-sm" style={{ height: `${((estado.totalIngresos[i] ?? 0) / tope) * 100}%`, minHeight: 2, background: "var(--blue)" }} />
                  <span className="w-1/2 rounded-t-sm" style={{ height: `${((estado.totalGastos[i] ?? 0) / tope) * 100}%`, minHeight: 2, background: "var(--orange)" }} />
                </span>
                <span className="text-center text-[11px] capitalize text-mute">{nombreMes(`${anio}-${m}`)}</span>
              </Link>
            ))}
          </div>
        </figure>

        <figure className="border-2 border-navy bg-surface p-4">
          <figcaption className="mb-1 text-lg font-extrabold">Morosidad de la cuota ordinaria por mes · {anio}</figcaption>
          <div className="flex h-44 items-end gap-1.5" role="img" aria-label={`Morosidad por mes de ${anio}: ${serieMor.slice(0, mesesVisibles).map((s) => `${nombreMes(`${anio}-${s.m}`)} ${s.porcentaje} %`).join(", ")}`}>
            {serieMor.slice(0, mesesVisibles).map((s) => (
              <Link key={s.m} href={enlace(anio, s.m)} title={`${nombreMes(`${anio}-${s.m}`)}: ${s.hay ? `${s.porcentaje} % sin pagar` : "sin cuotas"}`} className={`flex h-full flex-1 flex-col justify-end gap-1 rounded-sm ${mes === s.m ? "bg-track" : "hover:bg-track"}`}>
                <span className="text-center text-[11px] font-extrabold tabular-nums">{s.hay ? `${Math.round(s.porcentaje)}%` : ""}</span>
                <span className="mx-auto w-3/4 rounded-t-sm" style={{ height: `${Math.min(100, s.porcentaje)}%`, minHeight: s.hay ? 2 : 0, background: s.porcentaje >= 15 ? "var(--red)" : "var(--green)" }} />
                <span className="text-center text-[11px] capitalize text-mute">{nombreMes(`${anio}-${s.m}`)}</span>
              </Link>
            ))}
          </div>
          <p className="mt-1 text-xs text-mute">En rojo, los meses con 15 % o más sin pagar.</p>
        </figure>

        <figure className="border-2 border-navy bg-surface p-4">
          <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-lg font-extrabold">Incidencias reportadas · <span className="capitalize">{nombrePeriodo}</span></span>
            <Link href="/admin/incidencias" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Ver incidencias</Link>
          </figcaption>
          <ul className="space-y-2">
            {porEstado.map((e) => (
              <li key={e.nombre} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2 text-sm">
                <span className="font-semibold">{e.nombre}</span>
                <span className="h-4 rounded-sm bg-track">
                  <span className="block h-full rounded-sm" style={{ width: `${(e.n / maxInc) * 100}%`, background: e.color }} />
                </span>
                <span className="text-right font-extrabold tabular-nums">{e.n}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-mute">
            {incPeriodo.length} en total · {diasResolucion === null ? "sin resueltas todavía" : `resueltas en ${diasResolucion} días en promedio`}
          </p>
        </figure>

        <div className="border-2 border-navy bg-surface p-4">
          <h3 className="mb-3 text-lg font-extrabold">Pendientes de hoy</h3>
          <ul className="space-y-1 text-sm">
            <li>
              <Link href="/admin/cobranza/avisos" className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 hover:bg-track">
                <span className="font-semibold">Avisos de pago por confirmar</span>
                <span className="text-lg font-extrabold tabular-nums">{avisosPend.count ?? 0}</span>
              </Link>
            </li>
            <li>
              <Link href="/admin/gastos" className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 hover:bg-track">
                <span className="font-semibold">Gastos por aprobar</span>
                <span className="text-lg font-extrabold tabular-nums">{gastosPend.count ?? 0}</span>
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <p className="text-xs text-mute">
        Cobranza: cuota ordinaria, igual que Finanzas › Morosidad. Dinero: Estado financiero (fecha de depósito o de pago). Unidades: situación al {corte === hoy ? "día de hoy" : `cierre de ${nombrePeriodo}`}.
      </p>
    </section>
  );
}
