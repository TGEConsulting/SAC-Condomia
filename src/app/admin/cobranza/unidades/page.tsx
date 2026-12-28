import { Enlace as Link } from "@/app/enlace";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { contextoAdmin } from "@/lib/contexto";
import { mxn } from "@/lib/finanzas";
import { Aviso, botonPrimario, botonSecundario, campo, celda, Datos, Etiqueta, paginar, Paginas, Tabla, Titulo } from "../../ui";
import { actualizarUnidad, aplicarCuotaATodas, crearUnidad, importarUnidades } from "../../finanzas-acciones";
import { FilaCorta } from "@/app/renglon";
import { ahoraMs } from "@/lib/fechas";
import { PanelEdicion } from "../../panel-edicion";

export const metadata = { title: "Unidades y cuotas · Administración" };

export default async function Unidades({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; pagina?: string }> }) {
  const { ok, error, q: qCruda, pagina } = await searchParams;
  const q = (qCruda ?? "").trim().toLowerCase().slice(0, 60);
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase
    .from("unidades")
    .select("*")
    .eq("condominio_id", condominioId)
    .order("numero", { ascending: true });

  // Orden natural: 2 antes que 10
  const unidades = [...(data ?? [])].sort((a, b) => a.numero.localeCompare(b.numero, "es", { numeric: true }));
  const activas = unidades.filter((u) => u.activa);
  const esperado = activas.reduce((s, u) => s + Number(u.cuota_mensual), 0);
  const sinCuota = activas.filter((u) => Number(u.cuota_mensual) === 0).length;
  const encontradas = q ? unidades.filter((u) => `${u.numero} ${u.propietario ?? ""} ${u.notas ?? ""}`.toLowerCase().includes(q)) : unidades;
  const p = paginar(encontradas, pagina, 40);
  const enlacePagina = (n: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (n > 1) sp.set("pagina", String(n));
    const cadena = sp.toString();
    return cadena ? `/admin/cobranza/unidades?${cadena}` : "/admin/cobranza/unidades";
  };

  const sello = ahoraMs();

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Titulo>Unidades y cuotas</Titulo>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/cobranza/bloqueadas" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Unidades bloqueadas
          </Link>
          <Link href="/admin/directorio" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Directorio
          </Link>
        </div>
      </div>
      <Aviso ok={ok} error={error} />

      <Datos
        className="sm:grid-cols-3"
        datos={[
          ["Unidades activas", activas.length],
          ["Cuotas mensuales esperadas", mxn(esperado)],
          ["Sin cuota asignada", sinCuota, sinCuota ? "text-red" : ""],
        ]}
      />

      {/* Altas plegadas para que la lista quede a la vista; se abren si hubo un error. */}
      <div className="mb-6 grid gap-3 lg:grid-cols-3 lg:items-start">
        <details className="border-2 border-navy bg-surface" open={!!error}>
        <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>Importar o actualizar varias</span></summary>
        <form action={importarUnidades} className="space-y-3 border-t border-line p-5">
          <p className="text-sm text-mute">
            Una por línea: <code>número; cuota</code> (también con coma o tabulador). Si la unidad ya existe, se actualiza su cuota. Puedes pegar dos columnas desde Excel.
          </p>
          <label className="block text-sm font-semibold">
            Unidades y cuotas
            <textarea name="lista" rows={6} placeholder={"1; 1850\n2; 1850\n3; 2100"} className={`${campo} py-2 font-mono text-sm font-normal`} />
          </label>
          <BotonEnvio className={botonPrimario}>Importar</BotonEnvio>
        </form>
        </details>

          <details className="border-2 border-navy bg-surface" open={!!error}>
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>Agregar una unidad</span></summary>
          <form action={crearUnidad} className="grid gap-3 border-t border-line p-5 sm:grid-cols-3 sm:items-end lg:grid-cols-1">
            <label className="block text-sm font-semibold">
              Número
              <input name="numero" required maxLength={40} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Cuota mensual
              <input name="cuota_mensual" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={0} className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Coeficiente (%)
              <input name="coeficiente" type="number" min={0} step="0.00001" inputMode="decimal" placeholder="opcional" className={campo} />
            </label>
            <BotonEnvio className={`${botonPrimario} sm:col-span-3 lg:col-span-1`}>Agregar</BotonEnvio>
          </form>
          </details>

          <details className="border-2 border-navy bg-surface" open={!!error}>
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-5 py-2 text-lg font-extrabold"><span>La misma cuota para todas</span></summary>
          <form action={aplicarCuotaATodas} className="grid gap-3 border-t border-line p-5 sm:grid-cols-[1fr_auto] sm:items-end lg:grid-cols-1">
            <label className="block text-sm font-semibold">
              Cuota mensual
              <input name="cuota_mensual" type="number" min={0} step="0.01" inputMode="decimal" required className={campo} />
            </label>
            <BotonConfirmar className={botonPrimario} mensaje={`¿Poner esta cuota mensual a las ${activas.length} unidades activas? Se reemplaza la cuota que cada una tiene hoy y no se puede deshacer.`}>
              Aplicar a las {activas.length} activas
            </BotonConfirmar>
          </form>
          </details>
      </div>

      <form action="/admin/cobranza/unidades" className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" type="search" defaultValue={q} placeholder="Buscar unidad o propietario…" aria-label="Buscar unidad o propietario" className="min-h-11 w-full max-w-sm border-2 border-navy bg-bg px-3" />
        <button className={botonSecundario}>Buscar</button>
      </form>
      {q && (
        <p role="status" className="mb-3 text-sm text-mute">
          {encontradas.length} resultados de «{q}».{" "}
          <Link href="/admin/cobranza/unidades" className="inline-flex min-h-11 items-center font-semibold underline">
            Ver todas
          </Link>
        </p>
      )}
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de unidades (arriba)" className="mb-3" />
      <div id="tabla-unidades">
        <Tabla columnas={["Unidad", "Propietario", "Cuota mensual", "Coeficiente (%)", "Notas", "Estado", ""]} vacio={q ? "Ninguna unidad coincide con la búsqueda." : "Aún no hay unidades. Impórtalas arriba o agrégalas una por una."}>
          {p.filas.map((u) => (
            <tr key={u.id}>
              <FilaCorta
                titulo={`Unidad ${u.numero}`}
                detalle={u.propietario ?? "Sin propietario"}
                valor={mxn(Number(u.cuota_mensual))}
                estado={!u.activa ? <Etiqueta tono="gris">Inactiva</Etiqueta> : Number(u.cuota_mensual) > 0 ? undefined : <Etiqueta tono="rojo">Sin cuota</Etiqueta>}
              />
              <td className={`${celda} font-extrabold`}>{u.numero}</td>
              <td className={celda}>{u.propietario ?? <span className="text-mute">Sin propietario</span>}</td>
              <td className={`${celda} tabular-nums ${Number(u.cuota_mensual) > 0 ? "" : "font-extrabold text-red"}`}>{mxn(Number(u.cuota_mensual))}</td>
              <td className={`${celda} tabular-nums`}>{u.coeficiente ?? "—"}</td>
              <td className={`${celda} [overflow-wrap:anywhere]`}>{u.notas || "—"}</td>
              <td className={celda}>{u.activa ? <Etiqueta tono="verde">Activa</Etiqueta> : <Etiqueta tono="gris">Inactiva</Etiqueta>}</td>
              <td className={celda}>
                <PanelEdicion etiqueta={`Editar la unidad ${u.numero}`} titulo={`Unidad ${u.numero}`} descripcion="Propietario, cuota y notas" sello={sello} className={botonSecundario}>
                  <form action={actualizarUnidad.bind(null, u.id)} className="grid gap-3">
                    <label className="block text-sm font-semibold">
                      Propietario
                      <input name="propietario" defaultValue={u.propietario ?? ""} className={campo} />
                    </label>
                    <label className="block text-sm font-semibold">
                      Cuota mensual
                      <input name="cuota_mensual" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={Number(u.cuota_mensual)} className={campo} />
                    </label>
                    <label className="block text-sm font-semibold">
                      Coeficiente (%)
                      <input name="coeficiente" type="number" min={0} step="0.00001" inputMode="decimal" defaultValue={u.coeficiente ?? ""} className={campo} />
                    </label>
                    <label className="block text-sm font-semibold">
                      Notas
                      <input name="notas" defaultValue={u.notas ?? ""} className={campo} />
                    </label>
                    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                      <input type="checkbox" name="activa" defaultChecked={u.activa} className="size-5 accent-green" />
                      Unidad activa
                    </label>
                    <BotonEnvio className={botonPrimario}>Guardar</BotonEnvio>
                  </form>
                </PanelEdicion>
              </td>
            </tr>
          ))}
        </Tabla>
      </div>
      <Paginas p={p} enlace={enlacePagina} etiqueta="Páginas de unidades" className="mt-4" />
    </>
  );
}
