import Link from "next/link";
import { cuentaDeshabilitada, cuentaPorDefecto } from "@/lib/cuentas";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyISO } from "@/lib/fechas";
import { mxn, MESES_LARGO } from "@/lib/finanzas";
import { FotoInput } from "@/app/foto-input";
import { cambiarFrecuencia, programarGasto, quitarProgramado, registrarProgramado } from "@/app/admin/finanzas-acciones";
import { FRECUENCIAS, tocaEnMes } from "@/lib/programa";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, campo, Etiqueta, Titulo } from "@/app/admin/ui";

const GRUPOS: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

type Situacion = "por_registrar" | "pendiente" | "aprobado" | "pagado";
const SITUACION: Record<Situacion, { texto: string; tono: string; caja: string; punto: string }> = {
  por_registrar: { texto: "Por registrar", tono: "ambar", caja: "bg-amber-soft", punto: "bg-surface" },
  pendiente: { texto: "En espera del Presidente", tono: "azul", caja: "bg-blue-soft", punto: "rounded-none! bg-blue" },
  aprobado: { texto: "Aprobado, por pagar", tono: "verde", caja: "bg-green-soft", punto: "bg-success" },
  pagado: { texto: "Pagado", tono: "gris", caja: "bg-track", punto: "bg-navy" },
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Programa de gastos mensuales: calendario del mes con lo que toca pagar y su situación.
 * La administración programa y registra; con `soloLectura` (contador) solo se consulta.
 */
export async function ProgramaGastosVista({
  supabase,
  condominioId,
  base,
  mes: mesParam,
  ok,
  error,
  soloLectura = false,
}: {
  supabase: SupabaseClient;
  condominioId: string;
  base: string;
  mes?: string;
  ok?: string;
  error?: string;
  soloLectura?: boolean;
}) {
  const hoy = hoyISO();
  const mes = mesParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : hoy.slice(0, 7);
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const vacios = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // la semana empieza en lunes
  const otroMes = (d: number) => {
    const f = new Date(Date.UTC(a, m - 1 + d, 1));
    return `${f.getUTCFullYear()}-${pad(f.getUTCMonth() + 1)}`;
  };

  const [{ data: prog }, { data: hechos }, { data: categorias }, { data: cuentas }] = await Promise.all([
    supabase.from("gastos_programados").select("id, concepto, monto, dia, proveedor, proveedor_id, categoria_id, cuenta_id, cada_meses, mes_inicio").eq("condominio_id", condominioId).eq("activo", true).order("dia").order("concepto"),
    supabase.from("gastos").select("programado_id, monto, estado, pagado_en").eq("condominio_id", condominioId).not("programado_id", "is", null).neq("estado", "rechazado").gte("fecha", `${mes}-01`).lte("fecha", `${mes}-${pad(ultimo)}`),
    supabase.from("categorias_gasto").select("id, nombre, tipo").eq("condominio_id", condominioId).eq("activa", true).order("orden"),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).order("nombre"),
  ]);
  // El catálogo de proveedores y sus datos bancarios solo los usa la administración (el contador consulta).
  const [{ data: proveedoresData }, { data: bancosData }] = soloLectura
    ? [{ data: null }, { data: null }]
    : await Promise.all([
        supabase.from("proveedores_autorizados").select("id, nombre, empresa, servicio").eq("condominio_id", condominioId).eq("estado", "autorizado").order("nombre"),
        supabase.from("proveedores_fiscales").select("proveedor_id, banco, titular, clabe").eq("condominio_id", condominioId),
      ]);
  const proveedores = (proveedoresData ?? []) as { id: string; nombre: string; empresa: string | null; servicio: string | null }[];
  const bancos = new Map(((bancosData ?? []) as { proveedor_id: string; banco: string | null; titular: string | null; clabe: string | null }[]).map((b) => [b.proveedor_id, b]));
  const registrado = new Map((hechos ?? []).map((g) => [g.programado_id as string, g]));
  const nombreCategoria = new Map((categorias ?? []).map((c) => [c.id, c.nombre]));
  type Prog = { id: string; concepto: string; monto: number; dia: number; proveedor: string | null; proveedor_id: string | null; categoria_id: string | null; cuenta_id: string | null; cada_meses: number; mes_inicio: string | null };
  const todos = (prog ?? []) as Prog[];
  // Solo los que toca pagar este mes (o que ya se registraron en él); los demás se listan aparte.
  const items = todos.filter((p) => tocaEnMes(p.cada_meses, p.mes_inicio, mes) || registrado.has(p.id)).map((p) => {
    const g = registrado.get(p.id);
    const situacion: Situacion = !g ? "por_registrar" : g.estado === "pendiente" ? "pendiente" : g.pagado_en ? "pagado" : "aprobado";
    return { ...p, diaMes: Math.min(p.dia, ultimo), situacion, montoMes: g ? Number(g.monto) : Number(p.monto) };
  });
  const otros = todos.filter((p) => !items.some((i) => i.id === p.id));
  const total = items.reduce((s, i) => s + i.montoMes, 0);
  const porRegistrar = items.filter((i) => i.situacion === "por_registrar");
  const celdas: (number | null)[] = [...Array(vacios).fill(null), ...Array.from({ length: ultimo }, (_, i) => i + 1)];
  while (celdas.length % 7) celdas.push(null);
  const titulo = `${MESES_LARGO[m - 1]} ${a}`;

  return (
    <>
      {!soloLectura && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/admin/gastos" className="inline-flex min-h-11 items-center text-sm underline">
            ← Gastos
          </Link>
          <Link href="/admin/gastos/presupuesto" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Presupuestos
          </Link>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Titulo>Programa de gastos · {titulo}</Titulo>
        <div className="flex items-center gap-2">
          <Link href={`${base}?mes=${otroMes(-1)}`} className="flex min-h-11 min-w-11 items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold" aria-label="Mes anterior">
            ‹
          </Link>
          <Link href={base} className="flex min-h-11 items-center border-2 border-navy bg-surface px-3 font-extrabold">
            Hoy
          </Link>
          <Link href={`${base}?mes=${otroMes(1)}`} className="flex min-h-11 min-w-11 items-center justify-center border-2 border-navy bg-surface px-3 font-extrabold" aria-label="Mes siguiente">
            ›
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <p className="text-sm font-semibold text-mute">Programado en {MESES_LARGO[m - 1].toLowerCase()}</p>
          <p className="text-2xl font-extrabold tabular-nums">{mxn(total)}</p>
        </div>
        <div className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <p className="text-sm font-semibold text-mute">Por registrar</p>
          <p className="text-2xl font-extrabold tabular-nums">
            {porRegistrar.length} · {mxn(porRegistrar.reduce((s, i) => s + i.montoMes, 0))}
          </p>
        </div>
        <div className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
          <p className="text-sm font-semibold text-mute">Gastos en el programa</p>
          <p className="text-2xl font-extrabold tabular-nums">{todos.length}</p>
        </div>
      </div>

      <section aria-label={`Calendario de ${titulo}`} className="mb-3 border-2 border-navy bg-surface">
        <div className="grid grid-cols-7 border-b-2 border-navy bg-track text-center text-xs font-extrabold sm:text-sm">
          {DIAS.map((d) => (
            <div key={d} className="p-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {celdas.map((d, i) => {
            const delDia = d ? items.filter((x) => x.diaMes === d) : [];
            const esHoy = d !== null && `${mes}-${pad(d)}` === hoy;
            return (
              <div key={i} className={`min-h-16 border-b border-r border-line p-1 [&:nth-child(7n)]:border-r-0 md:min-h-28 md:p-2 ${d ? "" : "bg-track/50"}`}>
                {d && (
                  <>
                    <p className={`mb-1 text-sm font-extrabold tabular-nums ${esHoy ? "inline-flex size-7 items-center justify-center rounded-full bg-primary text-surface" : ""}`}>
                      {d}
                      {esHoy && <span className="sr-only"> (hoy)</span>}
                    </p>
                    {/* En teléfono, un punto por gasto; el detalle está en la lista de abajo. */}
                    <div className="flex flex-wrap gap-1 md:hidden">
                      {delDia.map((x) => (
                        <span key={x.id} className={`size-3 rounded-full border border-navy ${SITUACION[x.situacion].punto}`}>
                          <span className="sr-only">{SITUACION[x.situacion].texto}. </span>
                        </span>
                      ))}
                      {!!delDia.length && (
                        <span className="sr-only">
                          {delDia.length} {delDia.length === 1 ? "gasto" : "gastos"}
                        </span>
                      )}
                    </div>
                    <ul className="hidden space-y-1 md:block">
                      {delDia.map((x) => (
                        <li key={x.id}>
                          <a href={`#g-${x.id}`} className={`block border border-navy px-1.5 py-1 text-xs leading-tight ${SITUACION[x.situacion].caja}`}>
                            <span className="block truncate font-extrabold">{x.concepto}</span>
                            <span className="block tabular-nums">{mxn(x.montoMes)}</span>
                            <span className="block">{SITUACION[x.situacion].texto}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <ul className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {(Object.keys(SITUACION) as Situacion[]).map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-3 rounded-full border border-navy ${SITUACION[k].punto}`} />
            {SITUACION[k].texto}
          </li>
        ))}
      </ul>

      <section aria-labelledby="del-mes" className="mb-6 border-2 border-navy bg-surface p-5">
        <h2 id="del-mes" className="text-xl">
          Gastos de {titulo}
        </h2>
        {items.length === 0 ? (
          <p className="mt-2 text-mute">{todos.length ? "Este mes no toca pagar ninguno de los gastos programados." : soloLectura ? "La administración aún no ha programado gastos." : "Aún no hay gastos en el programa. Agrega el primero abajo, por ejemplo la luz o el agua."}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {items.map((x) => (
              <li key={x.id} id={`g-${x.id}`} className="scroll-mt-24 space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold">{x.concepto}</p>
                    <p className="text-sm text-mute">
                      {[`Día ${x.diaMes}`, FRECUENCIAS[x.cada_meses] ?? "Mensual", x.categoria_id ? nombreCategoria.get(x.categoria_id) : "Sin categoría", x.proveedor].filter(Boolean).join(" · ")}
                    </p>
                    {x.proveedor_id && bancos.get(x.proveedor_id)?.clabe && (
                      <p className="text-sm">
                        Pagar a: {[bancos.get(x.proveedor_id)!.titular, bancos.get(x.proveedor_id)!.banco, `CLABE ${bancos.get(x.proveedor_id)!.clabe}`].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {!soloLectura && x.proveedor_id && !bancos.get(x.proveedor_id)?.clabe && <p className="text-sm font-semibold text-amber">El proveedor no tiene datos bancarios registrados.</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold tabular-nums">{mxn(x.montoMes)}</span>
                    <Etiqueta tono={SITUACION[x.situacion].tono}>{SITUACION[x.situacion].texto}</Etiqueta>
                  </div>
                </div>
                {!soloLectura && x.situacion === "por_registrar" && (
                  <form action={registrarProgramado.bind(null, x.id, mes)} className="grid gap-3 md:grid-cols-[10rem_1fr_auto] md:items-end">
                    <label className="block text-sm font-semibold">
                      Monto de este mes
                      <input name="monto" type="number" inputMode="decimal" min={0.01} step="0.01" required defaultValue={Number(x.monto)} className={campo} />
                    </label>
                    <label className="block text-sm font-semibold">
                      Referencia (recibo, factura)
                      <input name="referencia" maxLength={80} className={campo} />
                    </label>
                    <div className="md:order-last md:col-span-3">
                      <FotoInput name="comprobante" condominioId={condominioId} carpeta="gastos" etiqueta="Recibo o factura (foto o PDF)" pdf />
                    </div>
                    <BotonEnvio className={botonPrimario} pendiente="Enviando…">Solicitar aprobación</BotonEnvio>
                  </form>
                )}
                {!soloLectura && <FormFrecuencia id={x.id} mes={mes} cada={x.cada_meses} />}
                {!soloLectura && (
                  <form action={quitarProgramado.bind(null, x.id, mes)}>
                    <BotonConfirmar mensaje={`¿Quitar «${x.concepto}» del programa? Dejará de aparecer cada mes; los gastos ya registrados se conservan.`} className="min-h-11 text-sm font-semibold underline">
                      Quitar del programa
                    </BotonConfirmar>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {otros.length > 0 && (
        <section aria-labelledby="otros-meses" className="mb-6 border-2 border-navy bg-surface p-5">
          <h2 id="otros-meses" className="text-xl">
            No toca pagarlos en {MESES_LARGO[m - 1].toLowerCase()}
          </h2>
          <ul className="mt-3 divide-y divide-line">
            {otros.map((x) => (
              <li key={x.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold">{x.concepto}</p>
                    <p className="text-sm text-mute">
                      {[FRECUENCIAS[x.cada_meses] ?? "Mensual", `día ${x.dia}`, `próximo pago: ${proximoMes(x.cada_meses, x.mes_inicio, mes)}`].join(" · ")}
                    </p>
                  </div>
                  <span className="text-lg font-extrabold tabular-nums">{mxn(Number(x.monto))}</span>
                </div>
                {!soloLectura && <FormFrecuencia id={x.id} mes={mes} cada={x.cada_meses} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!soloLectura && (
      <form action={programarGasto} className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-2">
        <input type="hidden" name="mes" value={mes} />
        <h2 className="text-xl md:col-span-2">Programar un gasto</h2>
        <p className="text-sm text-mute md:col-span-2">
          Para lo que se paga de forma periódica: luz (bimestral), agua, gas, internet, nómina, jardinería. Aparecerá en el calendario el día que elijas de los meses que toca; cada vez lo registras con el monto real y el recibo, y el Presidente lo aprueba.
        </p>
        <label className="block text-sm font-semibold md:col-span-2">
          Concepto
          <input name="concepto" required minLength={3} maxLength={160} placeholder="Recibo de luz de áreas comunes" className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Monto estimado (MXN)
          <input name="monto" type="number" inputMode="decimal" min={0.01} step="0.01" required className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Día del mes
          <input name="dia" type="number" inputMode="numeric" min={1} max={31} step={1} required defaultValue={1} className={campo} />
          <span className="mt-1 block text-xs font-normal text-mute">Si el mes es más corto, se pasa al último día.</span>
        </label>
        <label className="block text-sm font-semibold">
          Cada cuánto se paga
          <select name="cada_meses" defaultValue="1" className={campo}>
            {Object.entries(FRECUENCIAS).map(([n, t]) => (
              <option key={n} value={n}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Primer mes en que se paga
          <input name="mes_inicio" type="month" required defaultValue={mes} className={campo} />
          <span className="mt-1 block text-xs font-normal text-mute">A partir de ese mes se cuentan los siguientes pagos.</span>
        </label>
        <label className="block text-sm font-semibold">
          Categoría
          <select name="categoria" className={campo}>
            <option value="">Sin categoría</option>
            {Object.entries(GRUPOS).map(([tipo, t]) => (
              <optgroup key={tipo} label={t}>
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
          Cuenta de donde sale
          <select name="cuenta" defaultValue={cuentaPorDefecto(cuentas ?? [])} className={campo}>
            <option value="">Sin asignar</option>
            {(cuentas ?? []).map((c) => (
              <option key={c.id} value={c.id} disabled={cuentaDeshabilitada(c.nombre)}>
                {c.nombre}
                {cuentaDeshabilitada(c.nombre) ? " (deshabilitada)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold md:col-span-2">
          Proveedor
          <select name="proveedor_id" required defaultValue="" className={campo}>
            <option value="" disabled>
              {proveedores.length ? "Elige un proveedor" : "No hay proveedores autorizados"}
            </option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {[p.empresa || p.nombre, p.empresa ? p.nombre : null, p.servicio].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs font-normal text-mute">
            Solo aparecen los proveedores dados de alta y autorizados.{" "}
            <Link href="/admin/proveedores" className="font-semibold underline">
              Dar de alta un proveedor
            </Link>
          </span>
        </label>
        <BotonEnvio className={`${botonPrimario} md:col-span-2 md:justify-self-start`}>Agregar al programa</BotonEnvio>
      </form>
      )}
    </>
  );
}

/** Nombre del siguiente mes (desde `mes`) en que toca pagar un gasto programado. */
function proximoMes(cada: number, inicio: string | null, mes: string) {
  let [a, m] = mes.split("-").map(Number);
  for (let i = 0; i < 24; i++) {
    const clave = `${a}-${pad(m)}`;
    if (tocaEnMes(cada, inicio, clave)) return `${MESES_LARGO[m - 1].toLowerCase()} ${a}`;
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return "—";
}

/** Cambia cada cuánto se paga; el mes elegido debe ser uno en que toque pagarlo. */
function FormFrecuencia({ id, mes, cada }: { id: string; mes: string; cada: number }) {
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold underline">Cambiar cada cuánto se paga</summary>
      <form action={cambiarFrecuencia.bind(null, id, mes)} className="mt-2 grid gap-3 md:grid-cols-[12rem_12rem_auto] md:items-end">
        <label className="block text-sm font-semibold">
          Cada cuánto
          <select name="cada_meses" defaultValue={String(cada)} className={campo}>
            {Object.entries(FRECUENCIAS).map(([n, t]) => (
              <option key={n} value={n}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Un mes en que se paga
          <input name="mes_inicio" type="month" required defaultValue={mes} className={campo} />
        </label>
        <BotonEnvio className={botonPrimario}>Guardar</BotonEnvio>
      </form>
    </details>
  );
}
