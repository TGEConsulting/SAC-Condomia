import type { SupabaseClient } from "@supabase/supabase-js";
import { ABIERTOS, type Convenio } from "@/lib/convenios";
import { hoyISO } from "@/lib/fechas";
import { MESES } from "@/lib/finanzas";

export type CuotaCartera = {
  id: string;
  unidad: string;
  concepto: string;
  tipo: string;
  periodo: string | null;
  vence: string;
  monto: number | string;
  recargo: number | string;
  monto_pagado: number | string;
  estado: string;
  creado_en: string;
  pagada_en: string | null;
  cancelada_en: string | null;
};
export type AbonoCartera = { cuota_id: string; monto: number | string; fecha: string; folio: string; metodo: string; sin_ingreso: boolean; nota: string | null };
export type ReglasFondo = { bloqueo_fondo_desde: string | null; bloqueo_fondo_segunda_desde: string | null; bloqueo_fondo_umbral: number | string } | null;
export type EstadoCasa = "Al corriente" | "Pagó lo anterior" | "Abonó" | "Sin pago" | "Nueva" | "Sin cobro";

const NADA = 0.009;
/** Recibo que solo aplica el descuento de un convenio: baja el adeudo sin que entre dinero. Se reconoce por su nota. */
const esDescuento = (a: AbonoCartera) => a.sin_ingreso && /^(descuento por )?convenio$/i.test((a.nota ?? "").trim());
const r2 = (n: number) => Math.round(n * 100) / 100;
const FECHA_MX = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" });
const diaMx = (iso: string) => FECHA_MX.format(new Date(iso));
const porNumero = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });
export const sumarMeses = (mes: string, n: number) => {
  const d = new Date(`${mes}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
const distancia = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const diaAntes = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export const NOMBRE_TIPO: Record<string, string> = { ordinaria: "Cuota ordinaria", fondo_reserva: "Fondo de reserva", extraordinaria: "Cuota extraordinaria", otro: "Otros cargos" };
/** Cómo se separa lo de cada casa: cuota ordinaria, fondo de reserva y lo demás. */
export const GRUPOS = [["ordinaria", "Ordinaria"], ["fondo", "Fondo"], ["otros", "Otros"]] as const;
type Grupo = (typeof GRUPOS)[number][0];
type Montos = { inicio: number; nuevo: number; recuperado: number; cierre: number };
/** En el último cuatrimestre, las casas que deben más de esto van en su propia tabla. */
export const ADEUDO_ALTO = 5000;
export type PorGrupo = Record<Grupo, Montos>;
const CERO: Montos = { inicio: 0, nuevo: 0, recuperado: 0, cierre: 0 };
const grupoDe = (tipo: string): Grupo => (tipo === "ordinaria" ? "ordinaria" : tipo === "fondo_reserva" ? "fondo" : "otros");
const porGrupo = (f: (g: Grupo) => Montos): PorGrupo => ({ ordinaria: f("ordinaria"), fondo: f("fondo"), otros: f("otros") });
export const ANTIGUEDAD: [string, number][] = [["1 mes", 1], ["2 a 3 meses", 3], ["4 a 6 meses", 6], ["7 a 12 meses", 12], ["Más de 12 meses", Infinity]];

/**
 * Mes en que se paga una cuota con el saldo que tenía en ese momento. Es la misma regla que `private.vence_ef` en la base: el
 * fondo de reserva vence la víspera de su fecha de bloqueo, y la segunda parte (saldo hasta el umbral) tiene su propia fecha.
 */
function mesDePago(c: CuotaCartera, saldo: number, reglas: ReglasFondo): string {
  if (c.tipo !== "fondo_reserva" || saldo <= NADA) return c.vence.slice(0, 7);
  const segunda = saldo <= Number(reglas?.bloqueo_fondo_umbral ?? 1000) + NADA;
  const bloqueo = reglas ? (segunda ? reglas.bloqueo_fondo_segunda_desde : reglas.bloqueo_fondo_desde) : segunda ? "2027-01-01" : "2026-11-01";
  const limite = bloqueo ? diaAntes(bloqueo) : c.vence;
  return (limite > c.vence ? limite : c.vence).slice(0, 7);
}

/** Primer mes completo con cobranza capturada en Condomia; antes de él los pagos no tienen fecha y no hay recuperación que medir. */
export function primerMes(cuotas: Pick<CuotaCartera, "creado_en">[]): string | null {
  if (!cuotas.length) return null;
  const dia = diaMx(cuotas.reduce((m, c) => (c.creado_en < m ? c.creado_en : m), cuotas[0].creado_en));
  return dia.endsWith("-01") ? dia.slice(0, 7) : sumarMeses(dia.slice(0, 7), 1);
}

/**
 * Movimiento de la cartera vencida en un mes. Está vencido lo que no se pagó completo al terminar su mes de pago (igual que en
 * Morosidad); el recargo cuenta junto con su cuota. Lo recuperado son los pagos del mes a cuotas que ya estaban vencidas al empezarlo.
 *
 *   inicio + nuevo - recuperado - descuentos - sinRecibo - canceladas - porPlazo = cierre
 */
export function calcularCartera(cuotas: CuotaCartera[], abonos: AbonoCartera[], reglas: ReglasFondo, mes: string, hoy: string) {
  const inicioMes = `${mes}-01`;
  const enCurso = mes === hoy.slice(0, 7);
  const finMes = enCurso ? hoy : diaAntes(`${sumarMeses(mes, 1)}-01`);
  const deCuota = new Map<string, AbonoCartera[]>();
  for (const a of abonos) deCuota.set(a.cuota_id, [...(deCuota.get(a.cuota_id) ?? []), a]);

  type Fila = { c: CuotaCartera; inicio: number; nuevo: number; recuperado: number; descuento: number; sinRecibo: number; cancelada: number; porPlazo: number; cierre: number; mesPago: string; pagos: { a: AbonoCartera; monto: number }[]; rebajas: { a: AbonoCartera; monto: number }[] };
  const filas: Fila[] = [];
  let cobradoVencido = 0, cobradoMes = 0, cobradoAntes = 0, porVencer = 0;

  for (const c of cuotas) {
    const lista = deCuota.get(c.id) ?? [];
    const total = Number(c.monto) + Number(c.recargo);
    const pagado = Number(c.monto_pagado);
    // Sin ningún recibo, la única fecha que hay es la del día en que se marcó como pagada.
    const marcada = !lista.length && pagado > NADA && c.pagada_en ? diaMx(c.pagada_en) : null;
    const despuesDe = (dia: string) => lista.reduce((s, a) => (a.fecha > dia ? s + Number(a.monto) : s), 0) + (marcada && marcada > dia ? pagado : 0);
    const saldoAl = (dia: string) => r2(Math.min(total, Math.max(0, total - (pagado - despuesDe(dia)))));
    const vispera = diaAntes(inicioMes);
    const creada = diaMx(c.creado_en);
    const baja = c.estado === "cancelada" ? (c.cancelada_en ? diaMx(c.cancelada_en) : "0000-00-00") : null;

    const saldoIni = creada < inicioMes && !(baja && baja < inicioMes) ? saldoAl(vispera) : 0;
    const mesIni = mesDePago(c, saldoIni > NADA ? saldoIni : total, reglas);
    const inicio = saldoIni > NADA && mesIni < mes ? saldoIni : 0;
    const canceladaYa = !!baja && baja <= finMes;
    const saldoFin = creada <= finMes && !canceladaYa ? saldoAl(finMes) : 0;
    const mesFin = mesDePago(c, saldoFin, reglas);
    const cierre = saldoFin > NADA && (enCurso ? mesFin < mes : mesFin <= mes) ? saldoFin : 0;
    if (enCurso && saldoFin > NADA && mesFin === mes) porVencer += saldoFin;

    const delMes = lista.filter((a) => a.fecha >= inicioMes && a.fecha <= finMes);
    const [conDinero, conDescuento] = [delMes.filter((a) => !esDescuento(a)), delMes.filter(esDescuento)];
    const sumar = (de: AbonoCartera[]) => r2(de.reduce((s, a) => s + Number(a.monto), 0));
    const abonado = sumar(conDinero);
    const sinRecibo = inicio && marcada && marcada >= inicioMes && marcada <= finMes ? inicio : 0;
    const recuperado = inicio && !sinRecibo ? Math.min(inicio, abonado) : 0;
    const descuento = inicio && !sinRecibo ? r2(Math.min(inicio - recuperado, sumar(conDescuento))) : 0;
    const cancelada = inicio && canceladaYa ? r2(inicio - recuperado - descuento - sinRecibo) : 0;
    const porPlazo = inicio && !cancelada && !cierre && saldoFin > NADA ? saldoFin : 0;
    const nuevo = inicio ? 0 : cierre;

    cobradoVencido += recuperado;
    if (mesIni > mes) cobradoAntes += abonado;
    else cobradoMes += abonado - recuperado;

    if (inicio || nuevo) {
      const repartir = (de: AbonoCartera[], tope: number) => {
        let falta = tope;
        return de
          .slice()
          .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.folio.localeCompare(b.folio))
          .map((a) => {
            const monto = r2(Math.min(falta, Number(a.monto)));
            falta = r2(falta - monto);
            return { a, monto };
          })
          .filter((p) => p.monto > NADA);
      };
      filas.push({ c, inicio, nuevo, recuperado, descuento, pagos: repartir(conDinero, recuperado), rebajas: repartir(conDescuento, descuento), sinRecibo, cancelada, porPlazo, cierre, mesPago: inicio ? mesIni : mesFin });
    }
  }

  const suma = (k: "inicio" | "nuevo" | "recuperado" | "descuento" | "sinRecibo" | "cancelada" | "porPlazo" | "cierre", de = filas) => r2(de.reduce((s, f) => s + f[k], 0));
  const casas = [...new Set(filas.map((f) => f.c.unidad))].sort(porNumero).map((unidad) => {
    const suyas = filas.filter((f) => f.c.unidad === unidad);
    const [inicio, nuevo, recuperado, cierre] = [suma("inicio", suyas), suma("nuevo", suyas), suma("recuperado", suyas), suma("cierre", suyas)];
    const abiertas = suyas.filter((f) => f.cierre > 0);
    const situacion: EstadoCasa =
      inicio <= NADA ? "Nueva" : cierre <= NADA ? (recuperado > NADA ? "Al corriente" : "Sin cobro") : recuperado > NADA ? (r2(cierre - nuevo) <= NADA ? "Pagó lo anterior" : "Abonó") : "Sin pago";
    const meses = new Set(abiertas.map((f) => f.mesPago));
    const grupos = porGrupo((g) => {
      const de = suyas.filter((f) => grupoDe(f.c.tipo) === g);
      return { inicio: suma("inicio", de), nuevo: suma("nuevo", de), recuperado: suma("recuperado", de), cierre: suma("cierre", de) };
    });
    const ordinarias = new Set(abiertas.filter((f) => f.c.tipo === "ordinaria").map((f) => f.mesPago)).size;
    return { unidad, inicio, nuevo, recuperado, descuento: suma("descuento", suyas), cierre, grupos, situacion, meses: meses.size, desde: [...meses].sort()[0] ?? null, dosOMas: ordinarias >= 2 || abiertas.some((f) => f.c.tipo === "extraordinaria") };
  });

  // Meses de atraso de cada cuota el día siguiente al corte (o hoy, si el mes no ha terminado).
  const referencia = enCurso ? mes : sumarMeses(mes, 1);
  const porAntiguedad = (de: Fila[]) =>
    ANTIGUEDAD.map(([nombre, hasta], k) => {
      const desde = k ? ANTIGUEDAD[k - 1][1] + 1 : 0;
      const suyas = de.filter((f) => distancia(f.mesPago, referencia) >= desde && distancia(f.mesPago, referencia) <= hasta);
      return { nombre, monto: suma("cierre", suyas), casas: new Set(suyas.map((f) => f.c.unidad)).size };
    });
  const conCierre = filas.filter((f) => f.cierre > 0);
  const antiguedad = porAntiguedad(conCierre);
  const antiguedadPorTipo = Object.entries(NOMBRE_TIPO)
    .map(([tipo, nombre]) => {
      const suyas = conCierre.filter((f) => f.c.tipo === tipo);
      return { nombre, total: suma("cierre", suyas), casas: new Set(suyas.map((f) => f.c.unidad)).size, rangos: porAntiguedad(suyas).filter((a) => a.monto > 0) };
    })
    .filter((t) => t.total > 0);
  const tipos = Object.entries(NOMBRE_TIPO)
    .map(([tipo, nombre]) => {
      const suyas = filas.filter((f) => f.c.tipo === tipo);
      return { nombre, inicio: suma("inicio", suyas), nuevo: suma("nuevo", suyas), recuperado: suma("recuperado", suyas), cierre: suma("cierre", suyas) };
    })
    .filter((t) => t.inicio || t.nuevo || t.recuperado || t.cierre);
  const pagos = filas
    .flatMap((f) => f.pagos.map((p) => ({ fecha: p.a.fecha, folio: p.a.folio, unidad: f.c.unidad, concepto: f.c.concepto, tipo: NOMBRE_TIPO[f.c.tipo] ?? f.c.tipo, atraso: Math.max(1, distancia(f.mesPago, p.a.fecha.slice(0, 7))), metodo: p.a.metodo, sinIngreso: p.a.sin_ingreso, monto: p.monto })))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || porNumero(a.unidad, b.unidad) || a.folio.localeCompare(b.folio));

  const descuentosDetalle = filas
    .flatMap((f) => f.rebajas.map((p) => ({ fecha: p.a.fecha, folio: p.a.folio, unidad: f.c.unidad, concepto: f.c.concepto, tipo: NOMBRE_TIPO[f.c.tipo] ?? f.c.tipo, monto: p.monto })))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || porNumero(a.unidad, b.unidad) || a.folio.localeCompare(b.folio));

  const inicio = suma("inicio");
  const recuperado = suma("recuperado");
  return {
    mes,
    corte: finMes,
    enCurso,
    inicio,
    nuevo: suma("nuevo"),
    recuperado,
    /** Lo que se perdonó por convenio a cuotas ya vencidas: baja la cartera, pero no es dinero recuperado. */
    descuentos: suma("descuento"),
    descuentosDetalle,
    sinRecibo: suma("sinRecibo"),
    canceladas: suma("cancelada"),
    porPlazo: suma("porPlazo"),
    cierre: suma("cierre"),
    porcentaje: inicio > NADA ? (recuperado / inicio) * 100 : null,
    porVencer: r2(porVencer),
    cobrado: { vencido: r2(cobradoVencido), delMes: r2(cobradoMes), antes: r2(cobradoAntes), total: r2(cobradoVencido + cobradoMes + cobradoAntes) },
    sinIngreso: r2(pagos.filter((p) => p.sinIngreso).reduce((s, p) => s + p.monto, 0)),
    casas,
    casasInicio: casas.filter((c) => c.inicio > NADA).length,
    casasCierre: casas.filter((c) => c.cierre > NADA).length,
    casasDosOMas: casas.filter((c) => c.dosOMas).length,
    antiguedad,
    antiguedadPorTipo,
    tipos,
    pagos,
  };
}

async function todas<T>(pedir: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const filas: T[] = [];
  // Supabase entrega como máximo 1,000 filas por consulta.
  for (let a = 0; ; a += 1000) {
    const { data, error } = await pedir(a, a + 999);
    if (error) throw new Error(`No se pudo leer la cartera: ${error.message}`);
    const lote = (data ?? []) as T[];
    filas.push(...lote);
    if (lote.length < 1000) return filas;
  }
}

/**
 * Quién pide los convenios: la administración ve el plan de pagos, el contador solo la marca, y el envío automático (sin sesión,
 * con la llave de servicio) usa su propia función de la base.
 */
export type AccesoConvenios = boolean | "servicio";

async function leerCartera(supabase: SupabaseClient, condominioId: string, acceso: AccesoConvenios) {
  const [cuotas, abonos, reglas, unidades, marcas] = await Promise.all([
    todas<CuotaCartera>((a, b) => supabase.from("cuotas").select("id, unidad, concepto, tipo, periodo, vence, monto, recargo, monto_pagado, estado, creado_en, pagada_en, cancelada_en").eq("condominio_id", condominioId).order("id").range(a, b)),
    todas<AbonoCartera>((a, b) => supabase.from("abonos").select("cuota_id, monto, fecha, folio, metodo, sin_ingreso, nota").eq("condominio_id", condominioId).order("id").range(a, b)),
    supabase.from("cobranza_reglas").select("bloqueo_fondo_desde, bloqueo_fondo_segunda_desde, bloqueo_fondo_umbral").eq("condominio_id", condominioId).maybeSingle(),
    supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId),
    leerConvenios(supabase, condominioId, acceso),
  ]);
  const falla = reglas.error ?? unidades.error;
  if (falla) throw new Error(`No se pudo leer la cartera: ${falla.message}`);
  return {
    cuotas,
    abonos,
    reglas: reglas.data as ReglasFondo,
    propietario: new Map(((unidades.data ?? []) as { numero: string; propietario: string | null }[]).map((u) => [u.numero, u.propietario])),
    ...marcas,
  };
}

/** Convenios registrados (null: quien consulta no puede ver el detalle) y casas con la marca manual vigente hoy. */
async function leerConvenios(supabase: SupabaseClient, condominioId: string, acceso: AccesoConvenios): Promise<{ registrados: Convenio[] | null; marcadas: Set<string> }> {
  if (acceso === "servicio") {
    const { data, error } = await supabase.rpc("cartera_convenios_servicio", { p_condominio: condominioId });
    if (error) throw new Error(`No se pudo leer la cartera: ${error.message}`);
    const x = data as { registrados: Convenio[]; marcadas: string[] };
    return { registrados: x.registrados, marcadas: new Set(x.marcadas) };
  }
  const [bloqueos, registrados] = await Promise.all([supabase.rpc("unidades_bloqueadas", { p_condominio: condominioId }), acceso ? supabase.rpc("convenios_lista", { p_condominio: condominioId }) : null]);
  const falla = bloqueos.error ?? registrados?.error;
  if (falla) throw new Error(`No se pudo leer la cartera: ${falla.message}`);
  return {
    registrados: registrados ? ((registrados.data ?? []) as Convenio[]) : null,
    marcadas: new Set(((bloqueos.data ?? []) as { unidad: string; convenio: boolean; convenio_fondo: boolean }[]).filter((b) => b.convenio || b.convenio_fondo).map((b) => b.unidad)),
  };
}

export type Recuperacion = NonNullable<Awaited<ReturnType<typeof cargarRecuperacion>>>;

/** Reporte mensual de recuperación de cartera para administración y contador. Devuelve null si todavía no hay un mes que medir. */
export async function cargarRecuperacion(supabase: SupabaseClient, condominioId: string, pedido: string | null | undefined, acceso: AccesoConvenios) {
  const hoy = hoyISO();
  const { cuotas, abonos, reglas, propietario, registrados, marcadas } = await leerCartera(supabase, condominioId, acceso);

  const actual = hoy.slice(0, 7);
  const primero = primerMes(cuotas);
  if (!primero || primero > actual) return null;
  // Del más reciente terminado hacia atrás (hasta doce) y al final el mes en curso.
  const meses = [...Array.from({ length: 12 }, (_, i) => sumarMeses(actual, -1 - i)).filter((m) => m >= primero), actual];
  const mes = pedido && meses.includes(pedido) ? pedido : meses[0];
  const calcular = (m: string) => calcularCartera(cuotas, abonos, reglas, m, hoy);
  const r = calcular(mes);

  // Convenio vigente hoy: el registrado y autorizado, o la marca manual mientras valga.
  const lista = registrados ?? [];
  const autorizados = new Set(lista.filter((c) => c.estado === "autorizado").map((c) => c.unidad));
  const casas = r.casas.map((c) => ({ ...c, propietario: propietario.get(c.unidad) ?? null, convenio: autorizados.has(c.unidad) || marcadas.has(c.unidad) }));
  const conConvenio = casas.filter((c) => c.convenio);
  return {
    ...r,
    casas,
    hoy,
    meses,
    primero,
    convenios: {
      // Los que siguen su curso y los que se terminaron por incumplimiento en el mes. Null: quien consulta no puede ver el detalle.
      registrados: registrados
        ? lista.filter((c) => ABIERTOS.includes(c.estado) || (c.incumplido_en && diaMx(c.incumplido_en) >= `${mes}-01` && diaMx(c.incumplido_en) <= r.corte)).sort((a, b) => porNumero(a.unidad, b.unidad))
        : null,
      sinPlan: conConvenio.filter((c) => !autorizados.has(c.unidad)).length,
      casas: conConvenio.length,
      abonaron: conConvenio.filter((c) => c.recuperado > NADA).length,
      recuperado: r2(conConvenio.reduce((s, c) => s + c.recuperado, 0)),
      cierre: r2(conConvenio.reduce((s, c) => s + c.cierre, 0)),
    },
    evolucion: Array.from({ length: 6 }, (_, i) => sumarMeses(mes, i - 5))
      .filter((m) => m >= primero)
      .map((m) => {
        const x = m === mes ? r : calcular(m);
        return { clave: m, mes: MESES[Number(m.slice(5, 7)) - 1], inicio: x.inicio, nuevo: x.nuevo, recuperado: x.recuperado, cierre: x.cierre, porcentaje: x.porcentaje, casas: x.casasCierre };
      }),
  };
}

export type CasaAnual = { unidad: string; propietario: string | null; inicio: number; nuevo: number; recuperado: number; descuento: number; cierre: number; grupos: PorGrupo; mesesConPago: number; meses: number; desde: string | null; situacion: "Al corriente" | "Abonó" | "Sin pago" | "Sin cobro" };

type MesMedido = ReturnType<typeof calcularCartera>;
/** Mes anterior a Condomia, reconstruido con los cortes de morosidad de entonces. `casas` es null si el corte no trae el detalle. */
export type MesHistorico = { mes: string; inicio: number | string; nuevo: number | string; recuperado: number | string; recargos: number | string; centavos: number | string; casas: { unidad: string; inicio: number; nuevo: number; recuperado: number }[] | null };
type MesAnual = Omit<MesMedido, "casasInicio" | "casas"> & { casas: (Omit<MesMedido["casas"][number], "desde"> & { desde: string | null })[]; casasInicio: number | null; ajustes: number; recargosQuitados: number; centavos: number; historico: boolean; porCasa: boolean };

/**
 * Pone los meses históricos con la forma de los medidos. Cada uno cierra con lo que inicia el siguiente (el último, con el primer mes
 * medido en Condomia) y lo que no se explica con cuotas nuevas ni pagos queda como ajuste. El fondo de reserva aún no vencía: todo es cuota ordinaria.
 */
function unirHistoricos(historicos: MesHistorico[], medidos: MesMedido[]): MesAnual[] {
  const meses: MesAnual[] = medidos.map((m) => ({ ...m, ajustes: 0, recargosQuitados: 0, centavos: 0, historico: false, porCasa: true }));
  for (const h of historicos.slice().sort((a, b) => b.mes.localeCompare(a.mes))) {
    const sig = meses[0];
    const mes = h.mes.slice(0, 7);
    // Sin el mes siguiente no hay con qué cerrar: un hueco corta la serie.
    if (!sig || sumarMeses(mes, 1) !== sig.mes) break;
    const [inicio, nuevo, recuperado, cierre] = [Number(h.inicio), Number(h.nuevo), Number(h.recuperado), sig.inicio];
    const detalle = new Map((h.casas ?? []).map((c) => [c.unidad, c]));
    const despues = new Map(sig.casas.map((c) => [c.unidad, c.inicio]));
    const casas = [...new Set([...detalle.keys(), ...[...despues].filter(([, monto]) => monto > NADA).map(([u]) => u)])].map((unidad) => {
      const c = detalle.get(unidad);
      const montos = { inicio: c?.inicio ?? 0, nuevo: c?.nuevo ?? 0, recuperado: c?.recuperado ?? 0, cierre: despues.get(unidad) ?? 0 };
      return { unidad, ...montos, descuento: 0, grupos: { ordinaria: montos, fondo: CERO, otros: CERO }, situacion: "Sin cobro" as const, meses: 0, desde: null, dosOMas: false };
    });
    meses.unshift({
      mes, corte: diaAntes(`${sig.mes}-01`), enCurso: false, inicio, nuevo, recuperado, descuentos: 0, descuentosDetalle: [], sinRecibo: 0, canceladas: 0, porPlazo: 0, cierre,
      ajustes: r2(inicio + nuevo - recuperado - cierre), recargosQuitados: Number(h.recargos), centavos: Number(h.centavos), historico: true, porCasa: !!h.casas,
      porcentaje: inicio > NADA ? (recuperado / inicio) * 100 : null,
      porVencer: 0, cobrado: { vencido: 0, delMes: 0, antes: 0, total: 0 }, sinIngreso: 0,
      casas: h.casas ? casas : [], casasInicio: h.casas ? h.casas.filter((c) => c.inicio > NADA).length : null, casasCierre: casas.filter((c) => c.cierre > NADA).length, casasDosOMas: 0,
      antiguedad: [], antiguedadPorTipo: [], tipos: [{ nombre: NOMBRE_TIPO.ordinaria, inicio, nuevo, recuperado, cierre }], pagos: [],
    });
  }
  return meses;
}

/**
 * Movimiento de la cartera en un año: suma los meses ya medidos uno por uno, así que cuadra con los reportes mensuales.
 * Empieza con lo vencido al iniciar el primer mes y termina con lo vencido al cerrar el último.
 */
export function sumarAnio(meses: MesAnual[]) {
  const primero = meses[0];
  const ultimo = meses[meses.length - 1];
  const suma = (f: (m: (typeof meses)[number]) => number) => r2(meses.reduce((s, m) => s + f(m), 0));
  // Por casa se empieza en el primer mes que trae ese detalle.
  const conCasas = meses.slice(meses.findIndex((m) => m.porCasa));
  const historicos = meses.filter((m) => m.historico);
  const unidades = [...new Set(meses.flatMap((m) => m.casas.map((c) => c.unidad)))].sort(porNumero);
  const sumarCasas = (lista: MesAnual[]) => unidades.map((unidad) => {
    const suyas = lista.map((m) => m.casas.find((c) => c.unidad === unidad));
    const fin = suyas[suyas.length - 1];
    const recuperado = r2(suyas.reduce((s, c) => s + (c?.recuperado ?? 0), 0));
    const cierre = fin?.cierre ?? 0;
    const situacion: CasaAnual["situacion"] = cierre > NADA ? (recuperado > NADA ? "Abonó" : "Sin pago") : recuperado > NADA ? "Al corriente" : "Sin cobro";
    return { unidad, inicio: suyas[0]?.inicio ?? 0, nuevo: r2(suyas.reduce((s, c) => s + (c?.nuevo ?? 0), 0)), recuperado, descuento: r2(suyas.reduce((s, c) => s + (c?.descuento ?? 0), 0)), cierre, mesesConPago: suyas.filter((c) => c && c.recuperado > NADA).length, meses: fin?.meses ?? 0, desde: fin?.desde ?? null, situacion,
      grupos: porGrupo((g) => ({ inicio: suyas[0]?.grupos[g].inicio ?? 0, nuevo: r2(suyas.reduce((s, c) => s + (c?.grupos[g].nuevo ?? 0), 0)), recuperado: r2(suyas.reduce((s, c) => s + (c?.grupos[g].recuperado ?? 0), 0)), cierre: fin?.grupos[g].cierre ?? 0 })) };
  });
  const casas = sumarCasas(conCasas);
  const cuatro = conCasas.slice(-4);
  const inicio = primero.inicio;
  const nuevo = suma((m) => m.nuevo);
  const recuperado = suma((m) => m.recuperado);
  const exigible = r2(inicio + nuevo);
  return {
    desde: primero.mes,
    hasta: ultimo.mes,
    corte: ultimo.corte,
    enCurso: ultimo.enCurso,
    inicio,
    nuevo,
    recuperado,
    exigible,
    /** De todo lo que estuvo vencido en el año (lo del inicio más lo que venció), cuánto se recuperó. */
    porcentaje: exigible > NADA ? (recuperado / exigible) * 100 : null,
    descuentos: suma((m) => m.descuentos),
    descuentosDetalle: meses.flatMap((m) => m.descuentosDetalle),
    sinRecibo: suma((m) => m.sinRecibo),
    canceladas: suma((m) => m.canceladas),
    porPlazo: suma((m) => m.porPlazo),
    ajustes: suma((m) => m.ajustes),
    /** De qué se componen los ajustes: recargos que los libros quitaron, centavos redondeados y lo que bajó sin recibo. */
    recargosQuitados: suma((m) => m.recargosQuitados),
    centavos: suma((m) => m.centavos),
    sinExplicar: suma((m) => m.ajustes - m.recargosQuitados - m.centavos),
    /** Meses tomados de los cortes anteriores a Condomia, y desde cuándo hay detalle de lo cobrado (los medidos). */
    historico: historicos.length ? { desde: historicos[0].mes, hasta: historicos[historicos.length - 1].mes, medidoDesde: meses.find((m) => !m.historico)?.mes ?? null } : null,
    casasDesde: conCasas[0].mes,
    cierre: ultimo.cierre,
    sinIngreso: suma((m) => m.sinIngreso),
    cobrado: { vencido: suma((m) => m.cobrado.vencido), delMes: suma((m) => m.cobrado.delMes), antes: suma((m) => m.cobrado.antes), total: suma((m) => m.cobrado.total) },
    casas,
    /** Todas las casas que tuvieron adeudo en los últimos cuatro meses, con lo acumulado: primero las que aún deben y luego las que ya no. Null si no hay cuatro meses con detalle por casa. */
    cuatrimestre: cuatro.length === 4 ? { desde: cuatro[0].mes, hasta: ultimo.mes, casas: sumarCasas(cuatro).filter((c) => c.inicio > NADA || c.nuevo > NADA).sort((a, b) => b.cierre - a.cierre || b.recuperado - a.recuperado || porNumero(a.unidad, b.unidad)) } : null,
    casasInicio: primero.casasInicio,
    casasCierre: ultimo.casasCierre,
    casasDosOMas: ultimo.casasDosOMas,
    antiguedad: ultimo.antiguedad,
    antiguedadPorTipo: ultimo.antiguedadPorTipo,
    tipos: Object.values(NOMBRE_TIPO)
      .map((nombre) => {
        const de = (m: (typeof meses)[number]) => m.tipos.find((t) => t.nombre === nombre);
        return { nombre, inicio: de(primero)?.inicio ?? 0, nuevo: suma((m) => de(m)?.nuevo ?? 0), recuperado: suma((m) => de(m)?.recuperado ?? 0), cierre: de(ultimo)?.cierre ?? 0 };
      })
      .filter((t) => t.inicio || t.nuevo || t.recuperado || t.cierre),
    pagos: meses.flatMap((m) => m.pagos),
    porMes: meses.map((m) => ({ clave: m.mes, mes: MESES[Number(m.mes.slice(5, 7)) - 1], inicio: m.inicio, nuevo: m.nuevo, recuperado: m.recuperado, otros: r2(m.descuentos + m.sinRecibo + m.canceladas + m.porPlazo + m.ajustes), historico: m.historico, tipos: m.tipos, cierre: m.cierre, porcentaje: m.porcentaje, casas: m.casasCierre })),
  };
}

export type RecuperacionAnual = NonNullable<Awaited<ReturnType<typeof cargarRecuperacionAnual>>>;

/** Reporte anual de recuperación de cartera. Sin año pedido, el último terminado. Null si no hay un mes que medir. */
export async function cargarRecuperacionAnual(supabase: SupabaseClient, condominioId: string, pedido: string | null | undefined, acceso: AccesoConvenios) {
  const hoy = hoyISO();
  const [{ cuotas, abonos, reglas, propietario }, previos] = await Promise.all([
    leerCartera(supabase, condominioId, acceso),
    supabase.from("cartera_historica").select("mes, inicio, nuevo, recuperado, recargos, centavos, casas").eq("condominio_id", condominioId).order("mes"),
  ]);
  if (previos.error) throw new Error(`No se pudo leer la cartera: ${previos.error.message}`);
  const actual = hoy.slice(0, 7);
  const primero = primerMes(cuotas);
  if (!primero || primero > actual) return null;
  const anioActual = Number(hoy.slice(0, 4));
  const anioPrimero = Number(primero.slice(0, 4));
  // Del último terminado hacia atrás y al final el año en curso.
  const anios = [...Array.from({ length: anioActual - anioPrimero }, (_, i) => String(anioActual - 1 - i)), String(anioActual)];
  const anio = pedido && anios.includes(pedido) ? pedido : anios[0];
  const claves = Array.from({ length: 12 }, (_, i) => sumarMeses(`${anio}-01`, i)).filter((m) => m >= primero && m <= actual);
  const historicos = ((previos.data ?? []) as MesHistorico[]).filter((h) => h.mes.startsWith(anio) && h.mes.slice(0, 7) < primero);
  const meses = unirHistoricos(historicos, claves.map((m) => calcularCartera(cuotas, abonos, reglas, m, hoy)));
  const t = sumarAnio(meses);
  return { ...t, anio, anios, hoy, primero, completo: meses.length === 12 && !t.enCurso, casas: t.casas.map((c): CasaAnual => ({ ...c, propietario: propietario.get(c.unidad) ?? null })) };
}
