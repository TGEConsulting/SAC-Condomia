import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { hoyISO } from "@/lib/fechas";
import { alternarCategoria, crearCategoria, eliminarCategoria } from "../../finanzas-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, Titulo, Etiqueta } from "../../ui";
import { Renglon, Renglones } from "@/app/renglon";

export const metadata = { title: "Categorías de gasto · Administración" };

const GRUPOS: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };

/** Lee todas las filas por páginas de 1,000 (el máximo que entrega Supabase). */
async function todas<T>(pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; desde < 100000; desde += 1000) {
    const { data, error } = await pagina(desde, desde + 999);
    if (error) throw new Error(`No se pudieron leer los gastos: ${error.message}`);
    const lote = (data ?? []) as T[];
    filas.push(...lote);
    if (lote.length < 1000) break;
  }
  return filas;
}

export default async function Categorias({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; anio?: string }> }) {
  const { ok, error, anio: anioParam } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const anioHoy = hoyISO().slice(0, 4);
  const anio = /^\d{4}$/.test(anioParam ?? "") ? anioParam! : anioHoy;

  const [{ data }, gastos, partidas, { data: programados }] = await Promise.all([
    supabase.from("categorias_gasto").select("*").eq("condominio_id", condominioId).order("orden").order("nombre"),
    todas<{ categoria_id: string | null; fecha: string }>((a, b) => supabase.from("gastos").select("categoria_id, fecha").eq("condominio_id", condominioId).not("categoria_id", "is", null).order("id").range(a, b)),
    todas<{ categoria_id: string | null; gastos: { fecha: string } | null }>((a, b) => supabase.from("gasto_partidas").select("categoria_id, gastos(fecha)").eq("condominio_id", condominioId).not("categoria_id", "is", null).order("id").range(a, b)),
    supabase.from("gastos_programados").select("categoria_id").eq("condominio_id", condominioId).not("categoria_id", "is", null),
  ]);
  const categorias = data ?? [];

  // Movimientos por categoría: en el año elegido y en total
  const enAnio = new Map<string, number>();
  const total = new Map<string, number>();
  const anios = new Set<string>([anioHoy]);
  const contar = (cat: string | null, fecha: string | undefined) => {
    if (!cat || !fecha) return;
    total.set(cat, (total.get(cat) ?? 0) + 1);
    anios.add(fecha.slice(0, 4));
    if (fecha.startsWith(anio)) enAnio.set(cat, (enAnio.get(cat) ?? 0) + 1);
  };
  gastos.forEach((g) => contar(g.categoria_id, g.fecha));
  partidas.forEach((p) => contar(p.categoria_id, p.gastos?.fecha));
  const enPrograma = new Set((programados ?? []).map((p) => p.categoria_id as string));
  const listaAnios = [...anios].sort().reverse();

  return (
    <>
      <Titulo>Categorías de gasto</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Los gastos <strong>fijos</strong> se repiten cada mes (vigilancia, luz, limpieza…) y los <strong>variables</strong> son eventuales (reparaciones, equipos…). Así se agrupan en el estado financiero. Una categoría sin ningún gasto registrado se puede eliminar; una con gastos se desactiva para que ya no aparezca al capturar.
      </p>

      <form action={crearCategoria} className="mb-6 grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_auto] md:items-end">
        <h2 className="text-xl md:col-span-3">Nueva categoría</h2>
        <label className="block text-sm font-semibold">
          Nombre
          <input name="nombre" required minLength={2} className={campo} />
        </label>
        <label className="block text-sm font-semibold">
          Tipo
          <select name="tipo" className={campo}>
            <option value="fijo">Fijo</option>
            <option value="variable">Variable</option>
            <option value="otro">Otros egresos</option>
          </select>
        </label>
        <BotonEnvio className={botonPrimario} pendiente="Creando…">Crear</BotonEnvio>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Movimientos de</span>
        <nav aria-label="Año" className="flex flex-wrap gap-2">
          {listaAnios.map((a) => (
            <Link
              key={a}
              href={a === anioHoy ? "/admin/gastos/categorias" : `/admin/gastos/categorias?anio=${a}`}
              aria-current={a === anio ? "page" : undefined}
              className={`flex min-h-11 items-center border-2 border-navy px-3 text-sm font-extrabold ${a === anio ? "bg-green text-tinta-fija" : "bg-surface"}`}
            >
              {a}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {Object.entries(GRUPOS).map(([tipo, titulo]) => (
          <section key={tipo} className="border-2 border-navy bg-surface p-4">
            <h2 className="mb-3 text-lg">{titulo}</h2>
            <Renglones>
              {categorias
                .filter((c) => c.tipo === tipo)
                .map((c) => {
                  const n = enAnio.get(c.id) ?? 0;
                  const t = total.get(c.id) ?? 0;
                  const programada = enPrograma.has(c.id);
                  const sePuedeBorrar = t === 0 && !programada;
                  return (
                    <Renglon
                      key={c.id}
                      titulo={<span className={c.activa ? "font-semibold" : "font-normal text-mute line-through"}>{c.nombre}</span>}
                      detalle={n ? `${n} ${n === 1 ? "gasto" : "gastos"} en ${anio}` : `Sin gastos en ${anio}`}
                      estado={c.activa ? undefined : <Etiqueta tono="gris">Inactiva</Etiqueta>}
                    >
                      {(programada || (!n && t > 0)) && (
                        <p className="mb-2 text-mute">
                          {[!n && t > 0 ? `${t} ${t === 1 ? "gasto" : "gastos"} en otros años` : null, programada ? "Está en el programa de gastos" : null].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      <span className="flex flex-wrap gap-2">
                        {sePuedeBorrar && (
                          <form action={eliminarCategoria.bind(null, c.id)}>
                            <input type="hidden" name="anio" value={anio} />
                            <BotonConfirmar mensaje={`¿Eliminar la categoría «${c.nombre}»? No tiene gastos registrados; también se borra su presupuesto, si tiene.`} className="min-h-11 border-2 border-red px-3 text-xs font-extrabold text-red">
                              Eliminar
                            </BotonConfirmar>
                          </form>
                        )}
                        <form action={alternarCategoria.bind(null, c.id, !c.activa)}>
                          <BotonEnvio className="min-h-11 border-2 border-navy px-3 text-xs font-extrabold" pendiente="…">{c.activa ? "Desactivar" : "Activar"}</BotonEnvio>
                        </form>
                      </span>
                    </Renglon>
                  );
                })}
              {!categorias.some((c) => c.tipo === tipo) && <li className="p-3 text-sm text-mute">Sin categorías.</li>}
            </Renglones>
          </section>
        ))}
      </div>
    </>
  );
}
