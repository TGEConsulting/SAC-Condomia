import { cuentaDeshabilitada, cuentaPorDefecto } from "@/lib/cuentas";
import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { urlsFirmadas } from "@/lib/fotos";
import { mxn, MESES_LARGO } from "@/lib/finanzas";
import { FotoInput } from "@/app/foto-input";
import { Miniatura } from "@/app/miniatura";
import { SelectorFondo, valorFondo } from "@/app/finanzas/selector-fondo";
import { adjuntarComprobante, aprobarGasto, cancelarGasto, crearGasto, importarGastos, marcarGastoPagado, modificarGasto, rechazarGasto } from "../finanzas-acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, celda, Datos, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../ui";
import { conOrden, leerOrden, ordenarLista, type CamposOrden, type Direccion } from "../orden-tabla";

export const metadata = { title: "Gastos · Administración" };

const TONO: Record<string, string> = { pendiente: "ambar", aprobado: "verde", rechazado: "rojo" };

type CampoOrden = "fecha" | "concepto" | "categoria" | "monto" | "estado" | "pago";
/** Columnas que se ordenan y su dirección inicial: fechas y montos de mayor a menor; textos de la A a la Z. */
const CAMPOS_ORDEN: CamposOrden<CampoOrden> = { fecha: "desc", concepto: "asc", categoria: "asc", monto: "desc", estado: "asc", pago: "desc" };

export default async function Gastos({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; anio?: string; mes?: string; estado?: string; orden?: string; dir?: string; pagina?: string }>;
}) {
  const { ok, error, anio, mes, estado, orden: ordenParam, dir: dirParam, pagina } = await searchParams;
  const orden = leerOrden(CAMPOS_ORDEN, ordenParam, dirParam, "fecha");
  const { supabase, condominioId, presidente, condominio } = await contextoAdmin();
  const hoy = hoyISO();
  const a = Number(anio) >= 2020 && Number(anio) <= 2100 ? Number(anio) : Number(hoy.slice(0, 4));
  const m = Number(mes) >= 1 && Number(mes) <= 12 ? Number(mes) : 0;

  let consulta = supabase
    .from("gastos")
    .select("id, concepto, monto, fecha, estado, proveedor, referencia, comprobante, pagado_en, origen, cuenta_id, categorias_gasto(nombre, tipo), gasto_partidas(id)")
    .eq("condominio_id", condominioId)
    .gte("fecha", m ? `${a}-${String(m).padStart(2, "0")}-01` : `${a}-01-01`)
    .lte("fecha", m ? `${a}-${String(m).padStart(2, "0")}-31` : `${a}-12-31`)
    .order("fecha", { ascending: false })
    .limit(500);
  if (estado && ["pendiente", "aprobado", "rechazado"].includes(estado)) consulta = consulta.eq("estado", estado);
  const [{ data }, { data: porAprobarData }, { data: categorias }, { data: cuentas }, { data: proyectosData }] = await Promise.all([
    consulta,
    // Lo que espera al Presidente se muestra siempre, sin importar el filtro de la tabla.
    supabase
      .from("gastos")
      .select("id, concepto, monto, fecha, proveedor, referencia, comprobante, categoria_id, cuenta_id, fondo, proyecto_id, gasto_partidas(id)")
      .eq("condominio_id", condominioId)
      .eq("estado", "pendiente")
      .order("fecha")
      .limit(100),
    supabase.from("categorias_gasto").select("id, nombre, tipo").eq("condominio_id", condominioId).eq("activa", true).order("orden"),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).order("nombre"),
    supabase.from("proyectos").select("id, nombre").eq("condominio_id", condominioId).eq("cerrado", false).order("nombre"),
  ]);
  const gastos = (data ?? []) as unknown as {
    id: string; concepto: string; monto: number; fecha: string; estado: string; proveedor: string | null; referencia: string | null;
    comprobante: string | null; pagado_en: string | null; origen: string; cuenta_id: string | null;
    categorias_gasto: { nombre: string; tipo: string } | null; gasto_partidas: { id: string }[];
  }[];
  const porAprobar = (porAprobarData ?? []) as {
    id: string; concepto: string; monto: number; fecha: string; proveedor: string | null; referencia: string | null;
    comprobante: string | null; categoria_id: string | null; cuenta_id: string | null; fondo: string | null; proyecto_id: string | null;
    gasto_partidas: { id: string }[];
  }[];
  const proyectos = (proyectosData ?? []) as { id: string; nombre: string }[];
  const fondoAutomatico = "Automático: fijo → ordinaria, variable → reserva";
  const comprobantes = await urlsFirmadas(supabase, [...gastos.map((g) => g.comprobante), ...porAprobar.map((g) => g.comprobante)]);
  const aprobados = gastos.filter((g) => g.estado === "aprobado").reduce((s, g) => s + Number(g.monto), 0);
  const pendientes = gastos.filter((g) => g.estado === "pendiente").reduce((s, g) => s + Number(g.monto), 0);
  const nombresCuenta = new Map((cuentas ?? []).map((c) => [c.id, c.nombre]));
  // Orden por columna sobre los gastos ya cargados (los vacíos, como un gasto sin pagar, van al final).
  const valorOrden: Record<CampoOrden, (g: (typeof gastos)[number]) => string | number | null> = {
    fecha: (g) => g.fecha,
    concepto: (g) => g.concepto,
    categoria: (g) => (g.gasto_partidas.length ? "Dividido" : (g.categorias_gasto?.nombre ?? null)),
    monto: (g) => Number(g.monto),
    estado: (g) => g.estado,
    pago: (g) => g.pagado_en,
  };
  const p = paginar(ordenarLista(gastos, valorOrden[orden.campo], orden.dir), pagina, 50);
  const filtros = () => {
    const sp = new URLSearchParams();
    if (anio) sp.set("anio", String(a));
    if (m) sp.set("mes", String(m));
    if (estado) sp.set("estado", estado);
    return sp;
  };
  const enlacePagina = (n: number) => {
    const sp = conOrden(filtros(), CAMPOS_ORDEN, orden, "fecha");
    if (n > 1) sp.set("pagina", String(n));
    const cadena = sp.toString();
    return cadena ? `/admin/gastos?${cadena}` : "/admin/gastos";
  };
  const enlaceOrden = (campo: string, dir: Direccion) => {
    const sp = filtros();
    sp.set("orden", campo);
    sp.set("dir", dir);
    return `/admin/gastos?${sp.toString()}`;
  };

  const grupos: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Gastos</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/gastos/programa" className="flex min-h-11 items-center border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija">
            Programa
          </Link>
          <Link href="/admin/gastos/categorias" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Categorías
          </Link>
          <Link href="/admin/gastos/presupuesto" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Presupuestos
          </Link>
          {moduloActivo(condominio.modulos, "proveedores") && (
            <Link href="/admin/proveedores" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
              Proveedores
            </Link>
          )}
        </div>
      </div>
      <Aviso ok={ok} error={error} />

      <Datos
        className="sm:grid-cols-3"
        datos={[
          [`Aprobados (${m ? MESES_LARGO[m - 1] : "todo el año"} ${a})`, mxn(aprobados)],
          ["Por aprobar por el Presidente", mxn(pendientes)],
          ["Registros", gastos.length],
        ]}
      />

      {presidente && (
        <section aria-labelledby="por-aprobar" className="mb-6 border-2 border-navy bg-surface p-5">
          <h2 id="por-aprobar" className="text-xl">
            Gastos por aprobar{porAprobar.length ? ` (${porAprobar.length})` : ""}
          </h2>
          {porAprobar.length === 0 ? (
            <p className="mt-2 text-mute">No hay gastos esperando tu aprobación.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {porAprobar.map((g) => (
                <li key={g.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[1fr_auto] lg:items-start">
                  <div className="flex gap-3">
                    {g.comprobante && comprobantes.get(g.comprobante) ? (
                      <Miniatura url={comprobantes.get(g.comprobante)} alt={`Comprobante de ${g.concepto}`} />
                    ) : null}
                    <div>
                      <p className="font-extrabold">{g.concepto}</p>
                      <p className="text-sm text-mute">
                        {[fechaCorta(`${g.fecha}T12:00:00`), g.proveedor, g.referencia, g.cuenta_id ? nombresCuenta.get(g.cuenta_id) : null].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-xl font-extrabold tabular-nums">{mxn(Number(g.monto))}</p>
                      {!g.comprobante && <p className="text-sm font-semibold text-amber">Sin comprobante adjunto.</p>}
                      <Link href={`/admin/gastos/${g.id}/dividir`} className="inline-flex min-h-11 items-center text-sm underline">
                        {g.gasto_partidas.length ? `Dividido en ${g.gasto_partidas.length} partidas · editar` : "Dividir entre fondos"}
                      </Link>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={aprobarGasto.bind(null, g.id)} className="flex flex-wrap items-end gap-2">
                      {g.gasto_partidas.length ? (
                        <p className="max-w-56 self-center text-sm text-mute">Categorías y fondos según sus {g.gasto_partidas.length} partidas.</p>
                      ) : (
                        <>
                      <label className="block text-sm font-semibold">
                        Asignar a
                        <select name="categoria" required defaultValue={g.categoria_id ?? ""} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2 sm:w-56">
                          <option value="" disabled>
                            Elige la categoría
                          </option>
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
                        <SelectorFondo proyectos={proyectos} automatico={fondoAutomatico} valor={valorFondo(g)} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2 sm:w-56" />
                      </label>
                        </>
                      )}
                      <BotonConfirmar
                        mensaje={`¿Aprobar «${g.concepto}» por ${mxn(Number(g.monto))}? Contará en los reportes y no se puede deshacer.`}
                        className="min-h-11 touch-manipulation border-2 border-navy bg-green px-4 font-extrabold text-tinta-fija active:brightness-95"
                      >
                        Aprobar
                      </BotonConfirmar>
                    </form>
                    <form action={rechazarGasto.bind(null, g.id)}>
                      <BotonConfirmar mensaje={`¿Rechazar «${g.concepto}»? La administración lo verá como rechazado.`} className="min-h-11 touch-manipulation border-2 border-navy px-4 font-extrabold active:bg-track">
                        Rechazar
                      </BotonConfirmar>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Altas plegadas para que la lista quede a la vista; se abren si hubo un error. */}
      <div className={`mb-6 grid gap-3 lg:items-start ${presidente ? "lg:grid-cols-[1.4fr_1fr]" : ""}`}>
        <details className="border-2 border-navy bg-surface" open={!!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>Registrar un gasto</span></summary>
        <form action={crearGasto} className="grid gap-4 border-t border-line p-5 md:grid-cols-2">
          <p className="text-sm text-mute md:col-span-2">Adjunta el comprobante. Queda pendiente hasta que el Presidente lo apruebe y lo pague; solo los aprobados cuentan en los reportes.</p>
          <label className="block text-sm font-semibold md:col-span-2">
            Concepto
            <input name="concepto" required minLength={3} placeholder="CH. 1745 Poda de jardín" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Categoría
            <select name="categoria" className={campo}>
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
            <SelectorFondo proyectos={proyectos} automatico={fondoAutomatico} className={campo} />
          </label>
          <details className="border-2 border-dashed border-line px-3 md:col-span-2">
            <summary className="con-flecha flex min-h-11 cursor-pointer items-center text-sm font-extrabold">
              <span>¿No está la categoría? Crea una nueva</span>
            </summary>
            <div className="grid gap-3 pb-3 sm:grid-cols-[2fr_1fr]">
              <label className="block text-sm font-semibold">
                Nombre de la categoría nueva
                <input name="nueva_categoria" minLength={2} placeholder="Fumigación" className={campo} />
              </label>
              <label className="block text-sm font-semibold">
                Tipo
                <select name="nueva_tipo" defaultValue="variable" className={campo}>
                  <option value="fijo">Fijo</option>
                  <option value="variable">Variable</option>
                  <option value="otro">Otros egresos</option>
                </select>
              </label>
              <p className="text-xs text-mute sm:col-span-2">Si escribes un nombre, el gasto se registra con esta categoría nueva (en lugar de la elegida arriba) y queda disponible para los siguientes.</p>
            </div>
          </details>
          <label className="block text-sm font-semibold">
            Monto (MXN)
            <input name="monto" type="number" min={0.01} step="0.01" inputMode="decimal" required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Fecha
            <input name="fecha" type="date" defaultValue={hoy} required className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Proveedor
            <input name="proveedor" className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Referencia (cheque, factura)
            <input name="referencia" className={campo} />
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
          <div className="md:col-span-2">
            <FotoInput name="comprobante" condominioId={condominioId} carpeta="gastos" etiqueta="Comprobante o factura (foto o PDF)" pdf />
          </div>
          <BotonEnvio className={`${botonPrimario} md:col-span-2 md:justify-self-start`} pendiente="Enviando…">Solicitar aprobación al Presidente</BotonEnvio>
        </form>
        </details>

        {presidente && (
        <details className="border-2 border-navy bg-surface" open={!!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>Importar gastos desde Excel</span></summary>
        <form action={importarGastos} className="space-y-3 border-t border-line p-5">
          <p className="text-sm text-mute">
            Archivo .xlsx o .csv con las columnas <strong>Fecha, Concepto, Categoría</strong> (GASTOS FIJOS o GASTOS VARIABLES), <strong>Sub-categoría</strong> y <strong>Monto</strong> en la primera fila, como en tu base de gastos.
            Entran como aprobados y pagados, marcados como «importado». Si repites la importación no se duplican.
          </p>
          <input type="file" name="archivo" accept=".xlsx,.csv" required aria-label="Archivo de gastos (.xlsx o .csv)" className="block min-h-11 w-full border-2 border-navy bg-bg p-2 text-sm" />
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="solo_validar" defaultChecked className="size-5 accent-green" />
            Solo validar (no guardar nada)
          </label>
          <BotonEnvio className={botonPrimario} pendiente="Procesando archivo…">Revisar o importar</BotonEnvio>
        </form>
        </details>
        )}
      </div>

      <form action="/admin/gastos" className="mb-4 flex flex-wrap items-center gap-2">
        {/* Filtrar conserva el orden elegido en los encabezados (van juntos para no mover la rejilla del celular). */}
        {[...conOrden(new URLSearchParams(), CAMPOS_ORDEN, orden, "fecha")].map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <label className="text-sm font-semibold">
          Año
          <input name="anio" type="number" min={2020} max={2100} defaultValue={a} className="ml-2 min-h-11 w-24 border-2 border-navy bg-bg px-2" />
        </label>
        <select name="mes" defaultValue={m || ""} aria-label="Mes" className="min-h-11 border-2 border-navy bg-bg px-2">
          <option value="">Todo el año</option>
          {MESES_LARGO.map((n, i) => (
            <option key={n} value={i + 1}>
              {n}
            </option>
          ))}
        </select>
        <select name="estado" defaultValue={estado ?? ""} aria-label="Estado" className="min-h-11 border-2 border-navy bg-bg px-2">
          <option value="">Todos los estados</option>
          <option value="pendiente">Pendientes</option>
          <option value="aprobado">Aprobados</option>
          <option value="rechazado">Rechazados</option>
        </select>
        <button className="min-h-11 border-2 border-navy bg-surface px-4 font-extrabold">Filtrar</button>
      </form>

      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de gastos (arriba)" className="mb-3" />
      <Tabla
        columnas={["Fecha", "Concepto", "Categoría", "Monto", "Estado", "Pago", "Comprobante"]}
        orden={{ campos: ["fecha", "concepto", "categoria", "monto", "estado", "pago", null], actual: orden, direcciones: CAMPOS_ORDEN, enlace: enlaceOrden }}
        vacio="No hay gastos con este filtro."
      >
        {p.filas.map((g) => (
          <tr key={g.id}>
            <td className={celda}>{fechaCorta(`${g.fecha}T12:00:00`)}</td>
            <td className={celda}>
              {g.concepto}
              <span className="block text-xs text-mute">
                {[g.proveedor, g.referencia, g.origen === "importacion" ? "importado" : null].filter(Boolean).join(" · ")}
              </span>
            </td>
            <td className={celda}>
              {g.gasto_partidas.length ? `Dividido en ${g.gasto_partidas.length} partidas` : (g.categorias_gasto?.nombre ?? "Sin categoría")}
              {g.estado !== "rechazado" && (presidente || g.estado === "pendiente") && (
                <Link href={`/admin/gastos/${g.id}/dividir`} className="flex min-h-11 items-center text-xs underline">
                  {g.gasto_partidas.length ? "Ver o editar partidas" : "Dividir entre fondos"}
                </Link>
              )}
            </td>
            <td className={`${celda} font-extrabold`}>{mxn(Number(g.monto))}</td>
            <td className={celda}>
              <Etiqueta tono={TONO[g.estado]}>{g.estado}</Etiqueta>
            </td>
            <td className={celda}>
              {g.estado === "pendiente" ? (
                <>
                  <span className="text-xs text-mute">En espera del Presidente</span>
                  <EditarGasto g={g} volver={enlacePagina(p.pagina)} />
                </>
              ) : g.estado !== "aprobado" ? (
                "—"
              ) : g.pagado_en ? (
                <span className="text-xs">
                  Pagado el {fechaCorta(`${g.pagado_en}T12:00:00`)}
                  {g.cuenta_id && <span className="block text-mute">{nombresCuenta.get(g.cuenta_id)}</span>}
                </span>
              ) : !presidente ? (
                <span className="text-xs text-mute">Aprobado; lo paga el Presidente</span>
              ) : (
                <form action={marcarGastoPagado.bind(null, g.id)} className="flex flex-wrap gap-2">
                  <input name="fecha" type="date" defaultValue={hoy} max={hoy} required aria-label="Fecha de pago" className="min-h-11 border-2 border-navy bg-bg px-1 text-xs" />
                  <select name="cuenta" defaultValue={g.cuenta_id ?? ""} aria-label="Cuenta" className="min-h-11 border-2 border-navy bg-bg px-1 text-xs">
                    <option value="">Sin cuenta</option>
                    {(cuentas ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                  <BotonConfirmar mensaje={`¿Marcar «${g.concepto}» como pagado?`} className="min-h-11 border-2 border-navy px-2 text-xs font-extrabold">Marcar pagado</BotonConfirmar>
                </form>
              )}
              {g.estado === "aprobado" && !g.pagado_en && presidente && (
                <div className="mt-1 flex flex-wrap items-start gap-x-3">
                  <EditarGasto g={g} volver={enlacePagina(p.pagina)} />
                  <form action={cancelarGasto.bind(null, g.id)}>
                    <input type="hidden" name="volver" value={enlacePagina(p.pagina)} />
                    <BotonConfirmar
                      mensaje={`¿Cancelar «${g.concepto}» por ${mxn(Number(g.monto))}? Dejará de contar en los reportes y no se puede deshacer.`}
                      className="inline-flex min-h-11 items-center text-xs font-extrabold text-red underline"
                    >
                      Cancelar gasto
                    </BotonConfirmar>
                  </form>
                </div>
              )}
            </td>
            <td className={celda}>
              {g.comprobante && <Miniatura url={comprobantes.get(g.comprobante)} alt="Comprobante del gasto" />}
              {(!g.comprobante || presidente || g.estado === "pendiente") && g.estado !== "rechazado" && (
                <details className="mt-1">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-extrabold underline">{g.comprobante ? "Cambiar" : "Adjuntar"}</summary>
                  <form action={adjuntarComprobante.bind(null, g.id)} className="mt-2 grid w-56 gap-2">
                    <input type="hidden" name="volver" value={enlacePagina(p.pagina)} />
                    <FotoInput name="comprobante" condominioId={condominioId} carpeta="gastos" etiqueta="Foto o PDF" pdf obligatoria="Elige la foto o el PDF del comprobante." />
                    <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-3 text-xs font-extrabold" pendiente="Guardando…">Guardar comprobante</BotonEnvio>
                  </form>
                </details>
              )}
            </td>
          </tr>
        ))}
      </Tabla>
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de gastos" className="mt-4" />
    </>
  );
}

/** Formulario plegado para corregir un gasto que todavía no se paga. Si está dividido en partidas, el monto se cambia desde ellas. */
function EditarGasto({ g, volver }: { g: { id: string; concepto: string; monto: number; fecha: string; proveedor: string | null; referencia: string | null; gasto_partidas: { id: string }[] }; volver: string }) {
  const dividido = g.gasto_partidas.length > 0;
  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-extrabold underline">Modificar</summary>
      <form action={modificarGasto.bind(null, g.id)} className="mt-2 grid w-64 gap-2 text-xs">
        <input type="hidden" name="volver" value={volver} />
        <label className="block font-semibold">
          Concepto
          <input name="concepto" required defaultValue={g.concepto} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block font-semibold">
            Fecha
            <input name="fecha" type="date" required defaultValue={g.fecha} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-1" />
          </label>
          <label className="block font-semibold">
            Monto
            <input name="monto" type="number" min={0.01} step="0.01" inputMode="decimal" required defaultValue={Number(g.monto)} disabled={dividido} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2 disabled:opacity-60" />
          </label>
        </div>
        {dividido && <p className="text-mute">Está dividido en partidas: el monto se cambia en «Ver o editar partidas».</p>}
        <label className="block font-semibold">
          Proveedor
          <input name="proveedor" defaultValue={g.proveedor ?? ""} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2" />
        </label>
        <label className="block font-semibold">
          Referencia o factura
          <input name="referencia" defaultValue={g.referencia ?? ""} className="mt-1 block min-h-11 w-full border-2 border-navy bg-bg px-2" />
        </label>
        <BotonEnvio className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold" pendiente="Guardando…">
          Guardar cambios
        </BotonEnvio>
      </form>
    </details>
  );
}
