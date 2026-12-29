import { Enlace as Link } from "@/app/enlace";
import { redirect } from "next/navigation";
import { conVenceEfectivo, vencioSuMes } from "@/lib/cuotas";
import { conOrden, leerOrden, ordenarLista, type CamposOrden } from "../orden-tabla";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { BotonConfirmar } from "../componentes";
import { generarCuotasMes, generarExtraordinaria } from "../finanzas-acciones";
import { TableroCobranza } from "./tablero-cobranza";
import { Aviso, botonPrimario, campo, celda, Datos, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Cobranza · Administración" };

type Cuota = {
  id: string;
  unidad: string;
  concepto: string;
  tipo: string;
  periodo: string | null;
  vence: string;
  monto: number;
  recargo: number;
  monto_pagado: number;
  estado: string;
};

const TIPO: Record<string, string> = { ordinaria: "Cuota ordinaria", extraordinaria: "Extraordinaria", fondo_reserva: "Fondo de reserva", otro: "Otro" };

type CampoOrden = "unidad" | "concepto" | "vence" | "monto" | "recargo" | "pagado" | "saldo" | "estado";
/** Columnas que se ordenan y su dirección inicial: fechas y montos de mayor a menor; textos de la A a la Z. */
const CAMPOS_ORDEN: CamposOrden<CampoOrden> = { unidad: "asc", concepto: "asc", vence: "desc", monto: "desc", recargo: "desc", pagado: "desc", saldo: "desc", estado: "asc" };
const NOMBRES_ORDEN: Record<CampoOrden, string> = { vence: "Por vencimiento", unidad: "Por unidad", concepto: "Por concepto", monto: "Por monto", recargo: "Por recargo", pagado: "Por pagado", saldo: "Por saldo", estado: "Por estado" };

export default async function Cobranza({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; estado?: string; mes?: string; unidad?: string; orden?: string; dir?: string; pagina?: string; anio?: string }>;
}) {
  const parametros = await searchParams;
  const { ok, error, estado = "abiertas", mes, unidad: unidadCruda, orden: ordenParam, dir: dirParam, pagina } = parametros;
  // El filtro de unidad abre el estado de cuenta de esa unidad, con los mismos filtros.
  const unidad = unidadCruda?.trim();
  if (unidad) {
    const q = new URLSearchParams();
    if (parametros.estado) q.set("estado", parametros.estado);
    if (mes) q.set("mes", mes);
    if (ordenParam) q.set("orden", ordenParam);
    redirect(`/admin/cobranza/unidad/${encodeURIComponent(unidad)}${q.size ? `?${q}` : ""}`);
  }
  const anio = /^\d{4}$/.test(parametros.anio ?? "") ? parametros.anio! : hoyISO().slice(0, 4);
  // La lista de cuotas queda plegada debajo del tablero; se abre si se está filtrando, ordenando o paginando.
  const listaAbierta = !!(parametros.estado || mes || ordenParam || pagina);
  const orden = leerOrden(CAMPOS_ORDEN, ordenParam, dirParam, "vence");
  // Orden en la dirección («&orden=…&dir=…»), vacío si es el de por defecto; los filtros y páginas lo conservan.
  const enUrl = conOrden(new URLSearchParams(), CAMPOS_ORDEN, orden, "vence").toString();
  const ordenUrl = enUrl ? `&${enUrl}` : "";
  const { supabase, condominioId } = await contextoAdmin();
  const hoy = hoyISO();

  // Supabase entrega como máximo 1,000 filas por consulta: se leen por páginas para que las cifras cuenten todas las cuotas.
  const data: (Cuota & { vence_efectiva?: string | null })[] = [];
  for (let desde = 0; desde < 50000; desde += 1000) {
    let consulta = supabase
      .from("cuotas")
      .select("id, unidad, concepto, tipo, periodo, vence, monto, recargo, monto_pagado, estado, vence_efectiva")
      .eq("condominio_id", condominioId)
      .order("vence", { ascending: false })
      .order("id")
      .range(desde, desde + 999);
    if (mes && /^\d{4}-\d{2}$/.test(mes)) consulta = consulta.eq("periodo", `${mes}-01`);
    const { data: lote, error: falla } = await consulta;
    if (falla) throw new Error(`No se pudieron leer las cuotas: ${falla.message}`);
    data.push(...((lote ?? []) as typeof data));
    if ((lote ?? []).length < 1000) break;
  }
  const todas = conVenceEfectivo(data) as Cuota[];

  // Un pago con centavos de más (p. ej. 950.66 para identificar la unidad 66) deja saldo 0, no negativo.
  const saldo = (c: Cuota) => (c.estado === "cancelada" ? 0 : Math.max(0, Math.round((Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)) * 100) / 100));
  const vencida = (c: Cuota) => c.estado !== "cancelada" && saldo(c) > 0.009 && c.vence < hoy;
  const pagada = (c: Cuota) => c.estado === "pagada" || (c.estado !== "cancelada" && saldo(c) <= 0.009);
  // Orden por columna. Unidad es numérico (1, 2, 10…) y dentro de cada unidad va por vencimiento.
  const rangoEstado = (c: Cuota) => (c.estado === "cancelada" ? 4 : pagada(c) ? 3 : vencida(c) ? 0 : Number(c.monto_pagado) > 0 ? 2 : 1);
  const valorOrden: Record<CampoOrden, (c: Cuota) => string | number> = {
    unidad: (c) => c.unidad,
    concepto: (c) => c.concepto,
    vence: (c) => c.vence,
    monto: (c) => Number(c.monto),
    recargo: (c) => Number(c.recargo),
    pagado: (c) => Number(c.monto_pagado),
    saldo: saldo,
    estado: rangoEstado,
  };
  const base = orden.campo === "unidad" ? ordenarLista(todas, (c) => c.vence, "asc") : todas;
  const ordenadas = ordenarLista(base, valorOrden[orden.campo], orden.dir);
  const visibles = ordenadas.filter((c) => {
    if (estado === "vencidas") return vencida(c);
    if (estado === "pagadas" || estado === "conpago") return c.estado !== "cancelada" && Number(c.monto_pagado) > 0; // pagadas y también las que tienen un pago parcial
    if (estado === "canceladas") return c.estado === "cancelada";
    if (estado === "todas") return true;
    return c.estado !== "cancelada" && !pagada(c); // abiertas
  });

  const p = paginar(visibles, pagina, 50);
  const enlacePagina = (n: number) =>
    `/admin/cobranza?estado=${encodeURIComponent(estado)}${mes ? `&mes=${mes}` : ""}${unidad ? `&unidad=${encodeURIComponent(unidad)}` : ""}${ordenUrl}${n > 1 ? `&pagina=${n}` : ""}`;
  const enlaceOrden = (campo: string, dir: string) =>
    `/admin/cobranza?estado=${encodeURIComponent(estado)}${mes ? `&mes=${mes}` : ""}${unidad ? `&unidad=${encodeURIComponent(unidad)}` : ""}&orden=${campo}&dir=${dir}`;

  const vigentes = todas.filter((c) => c.estado !== "cancelada");
  const porCobrar = vigentes.reduce((s, c) => s + saldo(c), 0);
  const cobrado = vigentes.reduce((s, c) => s + Number(c.monto_pagado), 0);
  const enMora = vigentes.filter((c) => vencioSuMes(c.vence, hoy)).reduce((s, c) => s + saldo(c), 0); // no pagado al terminar su mes
  const mesActual = hoy.slice(0, 7);
  let favorQ = supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId);
  if (unidad) favorQ = favorQ.eq("unidad", unidad);
  const { data: favorData } = await favorQ;
  const aFavor = (favorData ?? []).reduce((s, x) => s + Number(x.monto) - Number(x.aplicado), 0);
  const { data: proyectos } = await supabase.from("proyectos").select("id, nombre").eq("condominio_id", condominioId).eq("cerrado", false).order("nombre");

  const filtro = (e: string, texto: string) => (
    <Link
      href={`/admin/cobranza?estado=${e}${mes ? `&mes=${mes}` : ""}${unidad ? `&unidad=${encodeURIComponent(unidad)}` : ""}${ordenUrl}`}
      aria-current={estado === e ? "page" : undefined}
      className={`flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold ${estado === e ? "bg-green text-tinta-fija" : "bg-surface"}`}
    >
      {texto}
    </Link>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Cobranza</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/cobranza/unidades" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Unidades y cuotas
          </Link>
          <Link href="/admin/cobranza/bloqueadas" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Unidades bloqueadas
          </Link>
          <Link href="/admin/cobranza/convenios" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Convenios de pago
          </Link>
          <Link href="/admin/cobranza/anual" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Pago anual
          </Link>
          <Link href="/admin/cobranza/reporte" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Reporte por mes
          </Link>
          <Link href="/admin/cobranza/estados" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Estados de cuenta
          </Link>
          <Link href="/admin/cobranza/avisos" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Avisos de pago
          </Link>
          <Link href="/admin/cobranza/automatizada" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Recordatorios y recargos
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />

      {/* Cargos para todo el condominio, arriba y plegados; se abren si hubo un error. Los de una sola unidad están en su estado de cuenta. */}
      <div className="mb-3 grid gap-3 lg:grid-cols-2 lg:items-start">
        <details className="border-2 border-navy bg-surface" open={!!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>Generar las cuotas de un mes</span></summary>
        <form action={generarCuotasMes} className="grid gap-3 border-t border-line p-5 sm:grid-cols-2 sm:items-end">
          <p className="text-sm text-mute sm:col-span-2">
            Crea la cuota de todas las unidades activas con su cuota mensual. Si una unidad ya la tiene, se omite.
          </p>
          <label className="block text-sm font-semibold">
            Mes
            <input name="periodo" type="month" defaultValue={mesActual} required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Vence el día
            <input name="dia" type="number" min={1} max={28} defaultValue={10} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Tipo
            <select name="tipo" className={campo}>
              <option value="ordinaria">Cuota ordinaria</option>
              <option value="fondo_reserva">Fondo de reserva</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Concepto (opcional)
            <input name="concepto" placeholder="Cuota ordinaria" className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Monto por unidad (opcional)
            <input name="monto" type="number" min={0.01} step="0.01" inputMode="decimal" placeholder="Vacío: la cuota mensual de cada unidad" className={campo} />
          </label>
          <BotonConfirmar className={`${botonPrimario} sm:col-span-2`} mensaje="¿Generar las cuotas del mes para todas las unidades?">Generar cuotas</BotonConfirmar>
        </form>
        </details>

        <details className="border-2 border-navy bg-surface" open={!!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>Cuota extraordinaria</span></summary>
        <form action={generarExtraordinaria} className="grid gap-3 border-t border-line p-5 sm:grid-cols-2 sm:items-end">
          <label className="block text-sm font-semibold sm:col-span-2">
            Concepto
            <input name="concepto" required placeholder="Reparación de bomba" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Reparto
            <select name="modo" className={campo}>
              <option value="igual">Mismo monto por unidad</option>
              <option value="coeficiente">Total repartido por coeficiente</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Monto
            <input name="monto" type="number" min={0.01} step="0.01" inputMode="decimal" required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Vence
            <input name="vence" type="date" required className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Proyecto que paga (opcional)
            <select name="proyecto" defaultValue="" className={campo}>
              <option value="">Sin proyecto</option>
              {(proyectos ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-mute">Los proyectos se crean en Finanzas → Fondos y proyectos.</span>
          </label>
          <BotonConfirmar className={botonPrimario} mensaje="¿Generar esta cuota extraordinaria para todas las unidades?">Generar</BotonConfirmar>
        </form>
        </details>

      </div>

      <p className="-mt-1 mb-4 text-sm text-mute">Pago anticipado, cobro de tags y cuota individual: en el estado de cuenta de cada unidad (filtro «Unidad» o la tabla «Resumen por unidad»).</p>

      <TableroCobranza supabase={supabase} condominioId={condominioId} anio={anio} hoy={hoy} />

      <details id="cuotas" open={listaAbierta} className="group mt-6">
        <summary className="con-flecha flex min-h-12 cursor-pointer touch-manipulation items-center border-2 border-navy bg-surface px-4 text-lg font-extrabold">
          Lista de cuotas de todas las unidades
        </summary>
        <div className="pt-4">
      <Datos
        datos={[
          ["Por cobrar", mxn(porCobrar)],
          ["Cobrado", mxn(cobrado)],
          ["En mora", mxn(enMora), enMora > 0.009 ? "text-red" : ""],
          ["Saldo a favor", mxn(aFavor)],
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {filtro("abiertas", "Con saldo")}
        {filtro("vencidas", "Vencidas")}
        {filtro("pagadas", "Pagadas y parciales")}
        {filtro("canceladas", "Canceladas")}
        {filtro("todas", "Todas")}
        <form action="/admin/cobranza" className="ml-auto flex flex-wrap items-center gap-2">
          <input type="hidden" name="estado" value={estado} />
          <input name="mes" type="month" defaultValue={mes ?? ""} aria-label="Filtrar por mes" className="min-h-11 border-2 border-navy bg-bg px-2" />
          <input name="unidad" defaultValue={unidad ?? ""} placeholder="Unidad" aria-label="Filtrar por unidad" className="min-h-11 w-28 border-2 border-navy bg-bg px-2" />
          <select name="orden" defaultValue={orden.campo} aria-label="Ordenar" className="min-h-11 border-2 border-navy bg-bg px-2">
            {(Object.keys(NOMBRES_ORDEN) as CampoOrden[]).map((c) => (
              <option key={c} value={c}>
                {NOMBRES_ORDEN[c]}
              </option>
            ))}
          </select>
          <button className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold">Filtrar</button>
        </form>
      </div>

      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de cuotas (arriba)" className="mb-3" />
      <Tabla
        columnas={["Unidad", "Concepto", "Vence", "Monto", "Recargo", "Pagado", "Saldo", "Estado", ""]}
        orden={{ campos: ["unidad", "concepto", "vence", "monto", "recargo", "pagado", "saldo", "estado", null], actual: orden, direcciones: CAMPOS_ORDEN, enlace: enlaceOrden }}
        vacio="No hay cuotas con este filtro."
      >
        {p.filas.map((c) => (
          <tr key={c.id}>
            <FilaCorta titulo={`Unidad ${c.unidad}`} detalle={`${c.concepto} · vence ${fechaCorta(`${c.vence}T12:00:00`)}`} valor={mxn(saldo(c))} estado={c.estado === "cancelada" ? <Etiqueta tono="gris">Cancelada</Etiqueta> : pagada(c) ? <Etiqueta tono="verde">Pagada</Etiqueta> : vencida(c) ? <Etiqueta tono="rojo">Vencida</Etiqueta> : Number(c.monto_pagado) > 0 ? <Etiqueta tono="azul">Parcial</Etiqueta> : <Etiqueta tono="ambar">Pendiente</Etiqueta>} />
            <td className={`${celda} font-extrabold`}>
              <Link href={`/admin/cobranza/unidad/${encodeURIComponent(c.unidad)}`} className="inline-flex min-h-11 min-w-11 items-center underline">
                {c.unidad}
              </Link>
            </td>
            <td className={celda}>
              {c.concepto}
              <span className="block text-xs text-mute">{TIPO[c.tipo]}</span>
            </td>
            <td className={celda}>{fechaCorta(`${c.vence}T12:00:00`)}</td>
            <td className={celda}>{mxn(Number(c.monto))}</td>
            <td className={`${celda} ${Number(c.recargo) ? "" : "vacia-en-caja"}`}>{Number(c.recargo) ? mxn(Number(c.recargo)) : "—"}</td>
            <td className={`${celda} ${Number(c.monto_pagado) ? "" : "vacia-en-caja"}`}>{Number(c.monto_pagado) ? mxn(Number(c.monto_pagado)) : "—"}</td>
            <td className={`${celda} font-extrabold`}>{mxn(saldo(c))}</td>
            <td className={celda}>
              {c.estado === "cancelada" ? (
                <Etiqueta tono="gris">Cancelada</Etiqueta>
              ) : pagada(c) ? (
                <Etiqueta tono="verde">Pagada</Etiqueta>
              ) : vencida(c) ? (
                <Etiqueta tono="rojo">Vencida</Etiqueta>
              ) : Number(c.monto_pagado) > 0 ? (
                <Etiqueta tono="azul">Parcial</Etiqueta>
              ) : (
                <Etiqueta tono="ambar">Pendiente</Etiqueta>
              )}
            </td>
            <td className={celda}>
              <Link href={`/admin/cobranza/${c.id}`} className="inline-flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold">
                {pagada(c) || c.estado === "cancelada" ? "Ver" : "Cobrar"}
              </Link>
            </td>
          </tr>
        ))}
      </Tabla>
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de cuotas" className="mt-4" />
        </div>
      </details>
    </>
  );
}
