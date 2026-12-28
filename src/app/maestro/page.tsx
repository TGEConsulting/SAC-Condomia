import { Enlace as Link } from "@/app/enlace";
import { createClient } from "@/lib/supabase/server";
import { cambiarEstatus, crearCondominio } from "./acciones";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso, Etiqueta } from "@/app/admin/ui";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Condominios · Panel maestro" };

export default async function Condominios({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const supabase = await createClient();
  const [{ data: condos }, { data: ins }, { data: tickets }] = await Promise.all([
    supabase.from("condominios").select("*").order("creado_en"),
    supabase.from("inscripciones").select("condominio_id").eq("estado", "activo"),
    supabase.from("tickets").select("condominio_id").neq("estado", "resuelto"),
  ]);

  const usuarios = new Map<string, number>();
  ins?.forEach((i) => usuarios.set(i.condominio_id, (usuarios.get(i.condominio_id) ?? 0) + 1));
  const abiertos = new Map<string, number>();
  tickets?.forEach((t) => abiertos.set(t.condominio_id, (abiertos.get(t.condominio_id) ?? 0) + 1));

  return (
    <div className="space-y-8">
      <Aviso ok={ok} error={error} />
      <h2 className="sr-only">Condominios</h2>
      <div className="overflow-x-auto border-2 border-navy bg-surface">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b-2 border-navy bg-track">
            <tr>
              {["Condominio", "Plan", "Unidades", "Usuarios activos", "Tickets", "Estatus", ""].map((h) => (
                <th key={h} className="p-3 font-extrabold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {condos?.map((c) => (
              <tr key={c.id} className="border-b border-line">
                <FilaCorta titulo={c.nombre} detalle={`${c.unidades} unidades · ${usuarios.get(c.id) ?? 0} usuarios`} estado={<Etiqueta tono={c.estatus === "activo" ? "verde" : "rojo"}>{c.estatus === "activo" ? "Activo" : "Suspendido"}</Etiqueta>} />
                <td className="p-3 font-extrabold">
                  <Link href={`/maestro/condominios/${c.id}`} className="inline-flex min-h-11 items-center break-words underline">
                    {c.nombre}
                  </Link>
                </td>
                <td className="p-3 capitalize">{c.plan}</td>
                <td className="p-3">{c.unidades}</td>
                <td className="p-3">{usuarios.get(c.id) ?? 0}</td>
                <td className="p-3">{abiertos.get(c.id) ?? 0}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-1 font-semibold ${
                      c.estatus === "activo" ? "bg-green-soft" : "bg-red-soft text-red"
                    }`}
                  >
                    {c.estatus === "activo" ? "Activo" : "Suspendido"}
                  </span>
                </td>
                <td className="p-3">
                  <form
                    action={cambiarEstatus.bind(
                      null,
                      c.id,
                      c.estatus === "activo" ? "suspendido" : "activo",
                    )}
                  >
                    {c.estatus === "activo" ? (
                      <BotonConfirmar
                        mensaje={`¿Suspender ${c.nombre}? Nadie del condominio podrá entrar hasta que lo reactives.`}
                        className="min-h-11 border-2 border-navy px-3 font-extrabold"
                      >
                        Suspender
                      </BotonConfirmar>
                    ) : (
                      <BotonEnvio className="min-h-11 border-2 border-navy px-3 font-extrabold" pendiente="Reactivando…">
                        Reactivar
                      </BotonEnvio>
                    )}
                  </form>
                </td>
              </tr>
            ))}
            {!condos?.length && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-mute">
                  Aún no hay condominios.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form
        action={crearCondominio}
        className="grid gap-4 border-2 border-navy bg-surface p-5 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end"
      >
        <h2 className="text-xl md:col-span-4">Alta de condominio</h2>
        <label className="block">
          <span className="text-sm font-semibold">Nombre</span>
          <input name="nombre" required className="mt-1 min-h-11 w-full border-2 border-navy bg-bg px-3" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Plan</span>
          <select name="plan" className="mt-1 min-h-11 w-full border-2 border-navy bg-bg px-3">
            <option value="basico">Básico</option>
            <option value="esencial">Esencial</option>
            <option value="pro">Pro</option>
            <option value="premium">Premium</option>
            <option value="empresarial">Empresarial (a la medida)</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Unidades</span>
          <input
            name="unidades"
            type="number"
            min={0}
            defaultValue={0}
            className="mt-1 min-h-11 w-full border-2 border-navy bg-bg px-3"
          />
        </label>
        <BotonEnvio className="min-h-11 border-2 border-navy bg-green px-6 font-extrabold text-tinta-fija shadow-[4px_4px_0_var(--navy)]" pendiente="Creando…">
          Crear
        </BotonEnvio>
      </form>
    </div>
  );
}
