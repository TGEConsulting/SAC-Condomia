import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, haceDias, hoyISO } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { Tarjeta } from "@/app/residente/tarjeta";
import { resolverGasto } from "./acciones";
import { BotonConfirmar } from "@/app/admin/componentes";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Comite() {
  const { supabase, condominioId } = await contextoRol(["comite"]);
  const hoy = hoyISO();
  const desde = haceDias(30);

  const [cuotas, gastos, rondas, visitas] = await Promise.all([
    supabase.from("cuotas").select("monto, recargo, monto_pagado, estado, vence, vence_efectiva").eq("condominio_id", condominioId).neq("estado", "cancelada"),
    supabase.from("gastos").select("*, categorias_gasto(nombre)").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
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
  const { data: perfiles } = ids.length ? await supabase.from("perfiles").select("id, nombre").in("id", ids) : { data: [] as { id: string; nombre: string }[] };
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
    <>
      <section className="grid grid-cols-2 gap-3">
        {indicadores.map(([e, v]) => (
          <div key={e} className="border-2 border-navy bg-surface p-3 shadow-[4px_4px_0_var(--navy)]">
            <p className="text-xs font-semibold text-mute">{e}</p>
            <p className="text-lg font-extrabold">{v}</p>
          </div>
        ))}
      </section>

      <Tarjeta titulo={`Gastos por aprobar${pendientes.length ? ` (${pendientes.length})` : ""}`}>
        {pendientes.length ? (
          <ul className="space-y-4">
            {pendientes.map((g) => (
              <li key={g.id} className="space-y-2 border-b border-line pb-4 last:border-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold">{g.concepto}</p>
                    <p className="text-sm text-mute">
                      {fechaCorta(`${g.fecha}T12:00:00`)}
                      {[(g.categorias_gasto as { nombre: string } | null)?.nombre, g.proveedor, g.referencia].filter(Boolean).map((x) => ` · ${x}`).join("")}
                    </p>
                  </div>
                  <p className="text-lg font-extrabold">{MXN.format(Number(g.monto))}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <form action={resolverGasto.bind(null, g.id, "aprobado")}>
                    <button className="min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">Aprobar</button>
                  </form>
                  <form action={resolverGasto.bind(null, g.id, "rechazado")}>
                    <BotonConfirmar mensaje="¿Rechazar este gasto? La administración recibirá el rechazo." className="min-h-11 w-full border-2 border-navy font-extrabold">Rechazar</BotonConfirmar>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">No hay gastos pendientes.</p>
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
      </Tarjeta>

      <Tarjeta titulo="Actividad del personal (30 días)">
        {actividad.length ? (
          <ul className="space-y-2">
            {actividad.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line pb-2 text-sm">
                <span className="font-extrabold">{nombres.get(a.id) ?? "Vigilante"}</span>
                <span>
                  {a.rondas} rondas · {a.registros} registros
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">Sin actividad registrada.</p>
        )}
      </Tarjeta>
    </>
  );
}
