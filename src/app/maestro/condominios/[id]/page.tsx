import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso } from "@/app/admin/ui";
import { alternarModulo, cambiarPlan, crearInvitacion } from "../../acciones";
import { CopiarEnlace } from "../../controles";

import { MODULOS, moduloActivo } from "@/lib/modulos";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Condominio · Panel maestro" };

const ROLES: Record<string, string> = {
  administrador: "Administrador",
  vigilante: "Vigilante",
  residente: "Residente",
  comite: "Residente del comité",
  contador: "Contador (solo lectura)",
  proveedor: "Proveedor",
};

const marcaDeTiempo = () => Date.now();

export default async function Detalle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const { ok, error } = await searchParams;
  const supabase = await createClient();
  const [{ data: c }, { data: ins }, { data: invs }] = await Promise.all([
    supabase.from("condominios").select("*").eq("id", id).single(),
    supabase.from("inscripciones").select("rol").eq("condominio_id", id).eq("estado", "activo"),
    supabase
      .from("invitaciones")
      .select("id, codigo, rol, unidad, expira_en, usada_por")
      .eq("condominio_id", id)
      .order("creado_en", { ascending: false })
      .limit(20),
  ]);
  if (!c) notFound();

  const porRol: Record<string, number> = {};
  ins?.forEach((i) => (porRol[i.rol] = (porRol[i.rol] ?? 0) + 1));
  const modulos = c.modulos as Record<string, boolean>;
  const ahora = marcaDeTiempo();
  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  return (
    <div className="space-y-8">
      <Aviso ok={ok} error={error} />
      <div>
        <h2 className="mt-2 break-words text-3xl">{c.nombre}</h2>
        <p className="text-mute capitalize">
          Plan {c.plan} · {c.unidades} unidades · {c.estatus}
        </p>
      </div>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="border-2 border-navy bg-surface p-5">
          <h3 className="mb-3 text-xl">Módulos</h3>
          <form action={cambiarPlan.bind(null, id)} className="mb-4 flex flex-wrap items-end gap-2">
            <label className="block text-sm font-semibold">
              Plan
              <select key={c.plan} name="plan" defaultValue={c.plan} className="mt-1 min-h-11 border-2 border-navy bg-bg px-3">
                <option value="basico">Básico</option>
                <option value="esencial">Esencial</option>
                <option value="pro">Pro</option>
                <option value="premium">Premium</option>
                <option value="empresarial">Empresarial (a la medida)</option>
              </select>
            </label>
            <BotonConfirmar mensaje="¿Aplicar el plan? Se reemplazan los módulos encendidos o apagados a mano." className="min-h-11 border-2 border-navy bg-surface px-3 font-extrabold">
              Aplicar los módulos del plan
            </BotonConfirmar>
          </form>
          <p className="mb-3 text-xs text-mute">Al aplicar un plan, los módulos se ajustan a lo que incluye. Después puedes encender o apagar cada uno.</p>
          <ul className="space-y-2">
            {MODULOS.map(({ clave: k, etiqueta }) => (
              <li key={k}>
                <form action={alternarModulo.bind(null, id, k, !moduloActivo(modulos, k))}>
                  {/* Apagar un módulo bloquea sus pantallas a todo el condominio: se confirma. Encenderlo no. */}
                  {moduloActivo(modulos, k) ? (
                    <BotonConfirmar
                      mensaje={`¿Apagar «${etiqueta}» en ${c.nombre}? Sus pantallas dejarán de estar disponibles para todo el condominio hasta que lo enciendas de nuevo.`}
                      className="flex min-h-11 w-full touch-manipulation items-center justify-between gap-3 border-2 border-navy px-3 text-left font-semibold active:brightness-95"
                    >
                      {etiqueta}
                      <span className="shrink-0 bg-green px-2 py-0.5 text-sm font-extrabold text-tinta-fija">Activo</span>
                    </BotonConfirmar>
                  ) : (
                    <BotonEnvio className="flex min-h-11 w-full touch-manipulation items-center justify-between gap-3 border-2 border-navy px-3 text-left font-semibold active:brightness-95" pendiente="Encendiendo…">
                      {etiqueta}
                      <span className="shrink-0 bg-track px-2 py-0.5 text-sm font-extrabold">Inactivo</span>
                    </BotonEnvio>
                  )}
                </form>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-2 border-navy bg-surface p-5">
          <h3 className="mb-3 text-xl">Usuarios por rol</h3>
          <ul className="space-y-2">
            {Object.entries(ROLES).map(([k, etiqueta]) => (
              <li key={k} className="flex justify-between border-b border-line py-2">
                <span>{etiqueta}</span>
                <span className="font-extrabold">{porRol[k] ?? 0}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-2 border-navy bg-surface p-5">
        <h3 className="mb-3 text-xl">Invitaciones</h3>
        <form
          action={crearInvitacion.bind(null, id)}
          className="mb-5 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
        >
          <label className="block">
            <span className="text-sm font-semibold">Rol</span>
            <select name="rol" className="mt-1 min-h-11 w-full border-2 border-navy bg-bg px-3">
              {Object.entries(ROLES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Unidad (opcional)</span>
            <input name="unidad" className="mt-1 min-h-11 w-full border-2 border-navy bg-bg px-3" />
          </label>
          <BotonEnvio className="min-h-11 border-2 border-navy bg-green px-6 font-extrabold text-tinta-fija shadow-[4px_4px_0_var(--navy)]" pendiente="Generando…">
            Generar código
          </BotonEnvio>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b-2 border-navy">
                {["Código", "Enlace de registro", "Rol", "Unidad", "Estado"].map((h) => (
                  <th key={h} className="p-2 font-extrabold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {invs?.map((i) => {
                const estado = i.usada_por
                  ? "Usada"
                  : new Date(i.expira_en).getTime() < ahora
                    ? "Vencida"
                    : `Vigente hasta ${new Date(i.expira_en).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric" })}`;
                return (
                  <tr key={i.id} className="border-b border-line">
                    <FilaCorta titulo={<span className="font-mono tracking-widest">{i.codigo}</span>} detalle={`${ROLES[i.rol]}${i.unidad ? ` · unidad ${i.unidad}` : ""}`} estado={<span className="text-xs font-semibold text-mute">{estado}</span>} />
                    <td className="p-2 font-mono font-extrabold tracking-widest">{i.codigo}</td>
                    <td className="p-2 text-xs">
                      <div className="flex flex-col items-end gap-1 md:items-start">
                        <span className="break-all">{`${origen}/registro?codigo=${i.codigo}`}</span>
                        {!i.usada_por && new Date(i.expira_en).getTime() >= ahora && <CopiarEnlace url={`${origen}/registro?codigo=${i.codigo}`} />}
                      </div>
                    </td>
                    <td className="p-2">{ROLES[i.rol]}</td>
                    <td className="p-2">{i.unidad ?? "—"}</td>
                    <td className="p-2">{estado}</td>
                  </tr>
                );
              })}
              {!invs?.length && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-mute">
                    Aún no hay invitaciones.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
