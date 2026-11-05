import Link from "next/link";
import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, haceDias, hoyISO } from "@/lib/fechas";
import { cerrarSesion } from "@/app/acciones";
import { botonPrimario, campo, Etiqueta } from "@/app/admin/ui";
import { Resultados } from "@/app/resultados";
import { cerrarEncuesta, crearEncuesta, crearIncidenciaComite, resolverGasto } from "./acciones";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Comite() {
  const { supabase, condominioId, condominio } = await contextoRol(["comite"]);
  const hoy = hoyISO();
  const desde = haceDias(30);

  const [cuotas, gastos, encuestas, rondas, visitas] = await Promise.all([
    supabase.from("cuotas").select("monto, recargo, monto_pagado, estado, vence, vence_efectiva").eq("condominio_id", condominioId).neq("estado", "cancelada"),
    supabase.from("gastos").select("*, categorias_gasto(nombre)").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
    supabase.from("encuestas").select("*").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(5),
    supabase.from("rondas").select("vigilante_id, cerrada_en").eq("condominio_id", condominioId).not("cerrada_en", "is", null).gte("cerrada_en", desde),
    supabase.from("visitas").select("registrada_por").eq("condominio_id", condominioId).not("registrada_por", "is", null).gte("creado_en", desde),
  ]);

  const suma = (xs: { monto: number | string }[]) => xs.reduce((s, x) => s + Number(x.monto), 0);
  const lista = conVenceEfectivo(cuotas.data);
  const cobrado = lista.reduce((s, c) => s + Number(c.monto_pagado), 0);
  const enMora = lista
    .filter((c) => c.vence < hoy)
    .reduce((s, c) => s + Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)), 0);
  const gs = gastos.data ?? [];
  const gastado = suma(gs.filter((g) => g.estado === "aprobado"));
  const pendientes = gs.filter((g) => g.estado === "pendiente");

  const ids = [...new Set([...(rondas.data?.map((r) => r.vigilante_id) ?? []), ...(visitas.data?.map((v) => v.registrada_por!) ?? [])])];
  const { data: perfiles } = await supabase.from("perfiles").select("id, nombre").in("id", ids);
  const nombres = new Map(perfiles?.map((p) => [p.id, p.nombre]));
  const actividad = ids.map((id) => ({
    id,
    rondas: rondas.data?.filter((r) => r.vigilante_id === id).length ?? 0,
    registros: visitas.data?.filter((v) => v.registrada_por === id).length ?? 0,
  }));

  const indicadores = [
    ["Cobrado", MXN.format(cobrado)],
    ["En mora", MXN.format(enMora)],
    ["Gasto aprobado", MXN.format(gastado)],
    ["Balance", MXN.format(cobrado - gastado)],
  ];

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-8 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 pr-14">
        <div>
          <p className="text-sm font-semibold text-orange-dark">{condominio.nombre}</p>
          <h1 className="text-3xl">Comité</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/comite/finanzas" className="flex min-h-11 items-center border-2 border-navy bg-orange px-4 font-extrabold text-[#132c4b] shadow-[4px_4px_0_var(--navy)]">
            Reportes financieros
          </Link>
          <Link href="/comite/auditoria" className="flex min-h-11 items-center border-2 border-navy bg-surface px-4 font-extrabold">
            Bitácora de cambios
          </Link>
          <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center px-3 font-semibold underline">
            Cambiar de rol o usar un código
          </Link>
          <form action={cerrarSesion}>
            <button className="min-h-11 px-3 font-semibold underline">Cerrar sesión</button>
          </form>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {indicadores.map(([e, v]) => (
          <div key={e} className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <p className="text-sm font-semibold text-mute">{e}</p>
            <p className="text-2xl font-extrabold">{v}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-xl">Gastos por aprobar</h2>
        {pendientes.length ? (
          <ul className="space-y-3">
            {pendientes.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 border-2 border-navy bg-surface p-4">
                <div>
                  <p className="font-extrabold">{g.concepto}</p>
                  <p className="text-sm text-mute">
                    {fechaCorta(`${g.fecha}T12:00:00`)}
                    {[(g.categorias_gasto as { nombre: string } | null)?.nombre, g.proveedor, g.referencia].filter(Boolean).map((x) => ` · ${x}`).join("")}
                  </p>
                </div>
                <p className="text-xl font-extrabold">{MXN.format(Number(g.monto))}</p>
                <div className="flex gap-2">
                  <form action={resolverGasto.bind(null, g.id, "aprobado")}>
                    <button className="min-h-11 border-2 border-navy bg-green px-4 font-extrabold text-[#132c4b]">Aprobar</button>
                  </form>
                  <form action={resolverGasto.bind(null, g.id, "rechazado")}>
                    <button className="min-h-11 border-2 border-navy px-4 font-extrabold">Rechazar</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-2 border-navy bg-surface p-4 text-mute">No hay gastos pendientes.</p>
        )}
        {gs.filter((g) => g.estado !== "pendiente").length > 0 && (
          <ul className="mt-3 space-y-2 text-sm">
            {gs
              .filter((g) => g.estado !== "pendiente")
              .slice(0, 6)
              .map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2 border-b border-line py-2">
                  <span>{g.concepto}</span>
                  <span className="flex items-center gap-2">
                    {MXN.format(Number(g.monto))}
                    <Etiqueta tono={g.estado === "aprobado" ? "verde" : "rojo"}>{g.estado}</Etiqueta>
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>

      <details className="max-w-xl border-2 border-navy bg-surface p-4">
        <summary className="cursor-pointer font-extrabold">+ Levantar una incidencia</summary>
        <form action={crearIncidenciaComite} className="mt-3 space-y-3">
          <label className="block text-sm font-semibold">
            Categoría
            <select name="categoria" className={campo}>
              {["Mantenimiento", "Seguridad", "Limpieza", "Ruido", "Áreas comunes", "Otro"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Prioridad
            <select name="prioridad" defaultValue="media" className={campo}>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Ubicación
            <input name="ubicacion" maxLength={120} className={campo} />
          </label>
          <label className="block text-sm font-semibold">
            Descripción
            <textarea name="descripcion" rows={3} maxLength={2000} className={`${campo} py-2`} />
          </label>
          <button className={botonPrimario}>Enviar a la administración</button>
        </form>
      </details>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-xl">Encuestas</h2>
          <form action={crearEncuesta} className="space-y-3 border-2 border-navy bg-surface p-4">
            <label className="block text-sm font-semibold">
              Pregunta
              <input name="pregunta" required className={campo} />
            </label>
            <label className="block text-sm font-semibold">
              Opciones (una por línea, de 2 a 6)
              <textarea name="opciones" rows={4} required className={`${campo} py-2`} />
            </label>
            <button className={botonPrimario}>Publicar encuesta</button>
          </form>
          {encuestas.data?.map((e) => (
            <div key={e.id} className="border-2 border-navy bg-surface p-4">
              <div className="mb-2 flex items-start justify-between gap-2">
                <p className="font-extrabold">{e.pregunta}</p>
                {e.abierta ? (
                  <form action={cerrarEncuesta.bind(null, e.id)}>
                    <button className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold">Cerrar</button>
                  </form>
                ) : (
                  <Etiqueta>Cerrada</Etiqueta>
                )}
              </div>
              <Resultados encuestaId={e.id} opciones={e.opciones as string[]} />
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <h2 className="text-xl">Actividad del personal (30 días)</h2>
          {actividad.length ? (
            <ul className="space-y-2">
              {actividad.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 border-2 border-navy bg-surface p-4">
                  <span className="font-extrabold">{nombres.get(a.id) ?? "Vigilante"}</span>
                  <span className="text-sm">
                    {a.rondas} rondas · {a.registros} registros
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-2 border-navy bg-surface p-4 text-mute">Sin actividad registrada.</p>
          )}
        </div>
      </section>
    </div>
  );
}
