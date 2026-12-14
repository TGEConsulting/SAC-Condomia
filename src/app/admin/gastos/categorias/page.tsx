import Link from "next/link";
import { contextoAdmin } from "@/lib/contexto";
import { alternarCategoria, crearCategoria } from "../../finanzas-acciones";
import { BotonEnvio } from "../../componentes";
import { Aviso, botonPrimario, campo, Titulo } from "../../ui";

export const metadata = { title: "Categorías de gasto · Administración" };

const GRUPOS: Record<string, string> = { fijo: "Gastos fijos", variable: "Gastos variables", otro: "Otros egresos" };

export default async function Categorias({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const { data } = await supabase.from("categorias_gasto").select("*").eq("condominio_id", condominioId).order("orden").order("nombre");
  const categorias = data ?? [];

  return (
    <>
      <Link href="/admin/gastos" className="inline-flex min-h-11 items-center text-sm underline">
        ← Gastos
      </Link>
      <Titulo>Categorías de gasto</Titulo>
      <Aviso ok={ok} error={error} />
      <p className="mb-6 max-w-3xl text-sm text-mute">
        Los gastos <strong>fijos</strong> se repiten cada mes (vigilancia, luz, limpieza…) y los <strong>variables</strong> son eventuales (reparaciones, equipos…). Así se agrupan en el estado financiero. Una categoría con gastos no se borra: se desactiva para que ya no aparezca al capturar.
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

      <div className="grid gap-6 md:grid-cols-3">
        {Object.entries(GRUPOS).map(([tipo, titulo]) => (
          <section key={tipo} className="border-2 border-navy bg-surface p-4">
            <h2 className="mb-3 text-lg">{titulo}</h2>
            <ul className="space-y-2">
              {categorias
                .filter((c) => c.tipo === tipo)
                .map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className={c.activa ? "" : "text-mute line-through"}>{c.nombre}</span>
                    <form action={alternarCategoria.bind(null, c.id, !c.activa)}>
                      <BotonEnvio className="min-h-11 border-2 border-navy px-3 text-xs font-extrabold" pendiente="…">{c.activa ? "Desactivar" : "Activar"}</BotonEnvio>
                    </form>
                  </li>
                ))}
              {!categorias.some((c) => c.tipo === tipo) && <li className="text-sm text-mute">Sin categorías.</li>}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
