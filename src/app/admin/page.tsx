import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora, hoyISO, nombreMes, ultimosMeses } from "@/lib/fechas";
import { Etiqueta, Titulo } from "./ui";

export default async function Resumen() {
  const { supabase, condominioId } = await contextoAdmin();
  const hoy = hoyISO();
  const meses = ultimosMeses(6);
  const desde = `${meses[0]}-01`;

  const [visitas, paquetes, incidencias, cuotas, reservas, comunicados, proximas, sos] = await Promise.all([
    supabase.from("visitas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("fecha", hoy),
    supabase.from("paquetes").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).in("estado", ["esperado", "recibido"]),
    supabase.from("incidencias").select("id, categoria, prioridad, ubicacion").eq("condominio_id", condominioId).neq("estado", "cerrada").neq("estado", "resuelta"),
    supabase.from("cuotas").select("estado, vence, monto, recargo, monto_pagado").eq("condominio_id", condominioId).neq("estado", "cancelada").gte("vence", desde),
    supabase.from("reservaciones").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "solicitada"),
    supabase.from("comunicados").select("id, titulo, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(4),
    supabase.from("reservaciones").select("id, area, fecha, estado").eq("condominio_id", condominioId).gte("fecha", hoy).order("fecha").limit(4),
    supabase.from("alertas_sos").select("id, creado_en").eq("condominio_id", condominioId).eq("atendida", false).order("creado_en", { ascending: false }).limit(5),
  ]);

  const lista = cuotas.data ?? [];
  const saldoDe = (c: { monto: number; recargo: number; monto_pagado: number }) =>
    Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado));
  // Morosidad en dinero: saldo vencido entre lo facturado en el periodo
  const morosas = lista.filter((c) => c.vence < hoy && saldoDe(c) > 0.009);
  const facturado = lista.filter((c) => c.vence < hoy).reduce((s, c) => s + Number(c.monto) + Number(c.recargo), 0);
  const vencido = morosas.reduce((s, c) => s + saldoDe(c), 0);
  const morosidad = facturado ? Math.round((vencido / facturado) * 100) : 0;
  const porMes = meses.map((m) => ({
    m,
    n: morosas.filter((c) => c.vence.startsWith(m)).length,
  }));
  const max = Math.max(1, ...porMes.map((x) => x.n));

  const indicadores = [
    { etiqueta: "Visitas del día", valor: visitas.count ?? 0 },
    { etiqueta: "Paquetería pendiente", valor: paquetes.count ?? 0 },
    { etiqueta: "Incidencias abiertas", valor: incidencias.data?.length ?? 0 },
    { etiqueta: "Morosidad", valor: `${morosidad}%` },
    { etiqueta: "Reservaciones por aprobar", valor: reservas.count ?? 0 },
  ];
  const alertas = (incidencias.data ?? []).filter((i) => i.prioridad === "alta");

  return (
    <>
      <Titulo>Resumen</Titulo>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {indicadores.map((i) => (
          <div key={i.etiqueta} className="border-2 border-navy bg-surface p-4 shadow-[6px_6px_0_var(--navy)]">
            <p className="text-sm font-semibold text-mute">{i.etiqueta}</p>
            <p className="text-4xl font-extrabold">{i.valor}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Alertas de seguridad</h2>
          {sos.data?.map((s) => (
            <p key={s.id} className="mb-2 bg-red-soft p-3 font-extrabold text-red">
              SOS emitido por vigilancia · {fechaHora(s.creado_en)}
            </p>
          ))}
          {alertas.length === 0 && !sos.data?.length ? (
            <p className="text-mute">Sin alertas de prioridad alta.</p>
          ) : (
            <ul className="space-y-2">
              {alertas.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 bg-red-soft p-3 text-red">
                  <span className="font-semibold">{a.categoria}</span>
                  <span className="text-sm">{a.ubicacion}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Morosidad, últimos 6 meses</h2>
          <div className="flex h-40 items-end gap-3" role="img" aria-label="Cuotas vencidas por mes">
            {porMes.map(({ m, n }) => (
              <div key={m} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className="text-sm font-extrabold">{n}</span>
                <div className="w-full bg-orange" style={{ height: `${(n / max) * 100}px`, minHeight: 4 }} />
                <span className="text-xs capitalize text-mute">{nombreMes(m)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Comunicados recientes</h2>
          <ul className="space-y-2">
            {comunicados.data?.length ? (
              comunicados.data.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 border-b border-line py-2">
                  <span className="font-semibold">{c.titulo}</span>
                  <span className="text-sm text-mute">{fechaCorta(c.creado_en)}</span>
                </li>
              ))
            ) : (
              <li className="text-mute">Aún no hay comunicados.</li>
            )}
          </ul>
        </section>

        <section className="border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Próximas reservaciones</h2>
          <ul className="space-y-2">
            {proximas.data?.length ? (
              proximas.data.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
                  <span className="font-semibold">
                    {r.area} · {fechaCorta(`${r.fecha}T12:00:00`)}
                  </span>
                  <Etiqueta tono={r.estado === "aprobada" ? "verde" : r.estado === "solicitada" ? "ambar" : "gris"}>
                    {r.estado}
                  </Etiqueta>
                </li>
              ))
            ) : (
              <li className="text-mute">Sin reservaciones próximas.</li>
            )}
          </ul>
        </section>
      </div>
    </>
  );
}
