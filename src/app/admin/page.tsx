import Link from "next/link";
import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora, haceDias, hoyISO, nombreMes, ultimosMeses } from "@/lib/fechas";
import { cargarEstadoFinanciero, mxn } from "@/lib/finanzas";
import { BotonEnvio } from "./componentes";
import { Etiqueta, Titulo } from "./ui";
import { atenderSOS } from "./sos-acciones";
import { moduloActivo, moduloDeRuta } from "@/lib/modulos";

export const metadata = { title: "Resumen · Administración" };

export default async function Resumen() {
  const { supabase, condominioId, condominio } = await contextoAdmin();
  const hoy = hoyISO();
  const meses = ultimosMeses(6);
  const desde = `${meses[0]}-01`;
  const mesActual = hoy.slice(0, 7);
  const inicioMes = `${mesActual}-01`;
  const anio = Number(hoy.slice(0, 4));

  const [visitas, paquetes, incidencias, cuotas, reservas, comunicados, proximas, sos, abonosMes, gastosPend, avisosPend, unidades, cuentaPagos, invitados, reglas, estado] = await Promise.all([
    supabase.from("visitas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("fecha", hoy),
    supabase.from("paquetes").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).in("estado", ["esperado", "recibido"]),
    supabase.from("incidencias").select("id, categoria, prioridad, ubicacion").eq("condominio_id", condominioId).neq("estado", "cerrada").neq("estado", "resuelta"),
    supabase.from("cuotas").select("estado, vence, monto, recargo, monto_pagado, vence_efectiva").eq("condominio_id", condominioId).neq("estado", "cancelada").gte("vence", desde),
    supabase.from("reservaciones").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "solicitada"),
    supabase.from("comunicados").select("id, titulo, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(4),
    supabase.from("reservaciones").select("id, area, fecha, estado").eq("condominio_id", condominioId).gte("fecha", hoy).order("fecha").limit(4),
    supabase.from("alertas_sos").select("id, creado_en, motivo").eq("condominio_id", condominioId).eq("atendida", false).gte("creado_en", haceDias(7)).order("creado_en", { ascending: false }).limit(5),
    supabase.from("abonos").select("monto").eq("condominio_id", condominioId).eq("sin_ingreso", false).gte("fecha", inicioMes),
    supabase.from("gastos").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
    supabase.from("avisos_pago").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
    supabase.from("unidades").select("cuota_mensual, activa").eq("condominio_id", condominioId),
    supabase.from("cuentas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("recibe_pagos", true).not("clabe", "is", null),
    supabase.from("contactos_unidad").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).not("invitado_en", "is", null),
    supabase.from("cobranza_reglas").select("auto_generar_cuotas, auto_recargos, envio_estado_cuenta").eq("condominio_id", condominioId).maybeSingle(),
    cargarEstadoFinanciero(supabase, condominioId, anio),
  ]);

  const lista = conVenceEfectivo(cuotas.data);
  const saldoDe = (c: { monto: number; recargo: number; monto_pagado: number }) =>
    Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado));
  // Morosidad en dinero: saldo vencido entre lo facturado en el periodo
  const morosas = lista.filter((c) => c.vence < hoy && saldoDe(c) > 0.009);
  const facturado = lista.filter((c) => c.vence < hoy).reduce((s, c) => s + Number(c.monto) + Number(c.recargo), 0);
  const vencido = morosas.reduce((s, c) => s + saldoDe(c), 0);
  const morosidad = facturado ? Math.round((vencido / facturado) * 100) : 0;
  const porMes = meses.map((m) => ({ m, n: morosas.filter((c) => c.vence.startsWith(m)).length }));
  const max = Math.max(1, ...porMes.map((x) => x.n));
  const { data: devueltoMes } = await supabase.from("devoluciones").select("monto").eq("condominio_id", condominioId).gte("fecha", inicioMes);
  const cobradoMes = (abonosMes.data ?? []).reduce((s, a) => s + Number(a.monto), 0) - (devueltoMes ?? []).reduce((s, d) => s + Number(d.monto), 0);
  const saldoCuentas = estado.saldoFinal[Number(hoy.slice(5, 7)) - 1] ?? 0;

  const finanzas = [
    { etiqueta: "Cobrado este mes", valor: mxn(cobradoMes), tono: "text-navy", href: "/admin/cobranza" },
    { etiqueta: "Vencido por cobrar", valor: mxn(vencido), tono: vencido > 0 ? "text-red" : "text-navy", href: "/admin/cobranza" },
    { etiqueta: "Morosidad", valor: `${morosidad}%`, tono: morosidad >= 15 ? "text-red" : "text-navy", href: "/admin/cobranza" },
    { etiqueta: "Saldo en cuentas", valor: mxn(saldoCuentas), tono: "text-navy", href: "/admin/finanzas" },
  ];
  const indicadores = [
    { etiqueta: "Visitas del día", valor: visitas.count ?? 0, href: "/admin/visitas" },
    { etiqueta: "Entregas pendientes", valor: paquetes.count ?? 0, href: "/admin/paqueteria" },
    { etiqueta: "Incidencias abiertas", valor: incidencias.data?.length ?? 0, href: "/admin/incidencias" },
  ];
  const alertas = (incidencias.data ?? []).filter((i) => i.prioridad === "alta");

  // Lo que requiere atención hoy, con acceso directo
  const atender = [
    { n: avisosPend.count ?? 0, texto: "avisos de pago por confirmar", href: "/admin/cobranza/avisos", tono: "azul" },
    { n: morosas.length, texto: "cuotas vencidas sin pagar", href: "/admin/cobranza", tono: "ambar" },
    { n: reservas.count ?? 0, texto: "reservaciones por aprobar", href: "/admin/reservaciones", tono: "ambar" },
    { n: gastosPend.count ?? 0, texto: "gastos pendientes de aprobación del Presidente", href: "/admin/gastos", tono: "azul" },
    { n: alertas.length, texto: "incidencias de prioridad alta", href: "/admin/incidencias", tono: "rojo" },
  ].filter((x) => x.n > 0);

  // Lista de arranque: se muestra mientras falte algo por configurar
  const activas = (unidades.data ?? []).filter((u) => u.activa);
  const pasos = [
    { ok: !!condominio.logo_url, texto: "Sube el logo del condominio", href: "/admin/configuracion" },
    { ok: activas.length > 0 && activas.every((u) => Number(u.cuota_mensual) > 0), texto: "Captura las unidades y su cuota mensual", href: "/admin/cobranza/unidades" },
    { ok: (cuentaPagos.count ?? 0) > 0, texto: "Captura la CLABE de la cuenta que recibe los pagos", href: "/admin/finanzas/cuentas" },
    { ok: (invitados.count ?? 0) > 0, texto: "Invita a los propietarios para que creen su cuenta", href: "/admin/directorio" },
    { ok: !!reglas.data?.auto_generar_cuotas && !!reglas.data?.envio_estado_cuenta, texto: "Activa la automatización de cobranza", href: "/admin/cobranza/automatizada" },
  ];
  const hechos = pasos.filter((p) => p.ok).length;
  // Un indicador solo enlaza a su módulo si el condominio lo tiene activo.
  const conModulo = (href: string) => {
    const m = moduloDeRuta(href);
    return !m || moduloActivo(condominio.modulos, m);
  };
  const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

  return (
    <>
      <Titulo>Resumen</Titulo>

      {!!sos.data?.length && (
        <section role="alert" className="mb-6 rounded-xl border-2 border-navy bg-peligro-fijo p-4 text-white">
          <h2 className="mb-2 text-xl">{sos.data.length === 1 ? "Alerta SOS sin atender" : `${sos.data.length} alertas SOS sin atender`}</h2>
          <ul className="space-y-2">
            {sos.data.map((s) => (
              <li key={s.id}>
                <form action={atenderSOS.bind(null, s.id)} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-extrabold">
                    {s.motivo ?? "Emergencia"} · {fechaHora(s.creado_en)}
                  </span>
                  <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-surface px-3 font-extrabold text-navy">Marcar atendida</BotonEnvio>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hechos < pasos.length && (
        <section className="mb-6 border-2 border-navy bg-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl">Para empezar</h2>
            <span className="text-sm font-semibold text-mute">
              {hechos} de {pasos.length} listos
            </span>
          </div>
          <div className="mb-4 h-2 overflow-hidden rounded-full bg-track" role="progressbar" aria-label="Pasos de configuración completados" aria-valuenow={hechos} aria-valuemin={0} aria-valuemax={pasos.length}>
            <div className="h-full rounded-full bg-green" style={{ width: `${(hechos / pasos.length) * 100}%` }} />
          </div>
          <ul className="space-y-1">
            {pasos.map((p) => (
              <li key={p.texto}>
                <Link href={p.href} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-track">
                  <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${p.ok ? "bg-green text-tinta-fija" : "border border-line"}`}>
                    {p.ok ? "✓" : ""}
                  </span>
                  <span className={p.ok ? "text-mute line-through" : "font-semibold"}>{p.texto}</span>
                  {p.ok && <span className="sr-only">(listo)</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {atender.length > 0 && (
        <section className="mb-6 border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Para atender hoy</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {atender.map((a) => (
              <li key={a.texto}>
                <Link href={a.href} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-track">
                  <Etiqueta tono={a.tono}>{a.n}</Etiqueta>
                  <span className="font-semibold">{a.texto}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* En teléfono cada indicador financiero es un renglón (nombre a la izquierda, monto a la derecha); desde tableta, tarjetas. */}
      <div className="grid gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {finanzas.map((i) => {
          const clase = "flex min-h-14 items-center justify-between gap-3 border-2 border-navy bg-surface px-4 py-2 shadow-[6px_6px_0_var(--navy)] sm:block sm:p-4";
          const contenido = (
            <>
              <span className="block text-sm font-semibold text-mute">{i.etiqueta}</span>
              <span className={`block text-xl font-extrabold tabular-nums sm:text-3xl ${i.tono}`}>{i.valor}</span>
            </>
          );
          return conModulo(i.href) ? (
            <Link key={i.etiqueta} href={i.href} className={`${clase} touch-manipulation hover:bg-track active:bg-track`}>
              {contenido}
            </Link>
          ) : (
            <div key={i.etiqueta} className={clase}>
              {contenido}
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-4">
        {indicadores.map((i) => {
          const clase = "block border-2 border-navy bg-surface p-3 sm:p-4";
          const contenido = (
            <>
              <span className="block text-xs font-semibold text-mute sm:text-sm">{i.etiqueta}</span>
              <span className="block text-2xl font-extrabold tabular-nums sm:text-3xl">{i.valor}</span>
            </>
          );
          return conModulo(i.href) ? (
            <Link key={i.etiqueta} href={i.href} className={`${clase} touch-manipulation hover:bg-track active:bg-track`}>
              {contenido}
            </Link>
          ) : (
            <div key={i.etiqueta} className={clase}>
              {contenido}
            </div>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Incidencias de prioridad alta</h2>
          {alertas.length === 0 ? (
            <p className="text-mute">Todo en orden: no hay incidencias de prioridad alta.</p>
          ) : (
            <ul className="space-y-2">
              {alertas.map((a) => (
                <li key={a.id}>
                  <Link href="/admin/incidencias" className="flex min-h-11 touch-manipulation items-center justify-between gap-3 rounded-lg bg-red-soft p-3 text-red hover:brightness-95 active:brightness-95">
                    <span className="font-semibold">{a.categoria}</span>
                    <span className="text-sm">{a.ubicacion}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-2 border-navy bg-surface p-5">
          <h2 className="mb-3 text-xl">Cuotas vencidas, últimos 6 meses</h2>
          <div className="flex h-40 items-end gap-3" role="img" aria-label={`Cuotas vencidas por mes: ${porMes.map(({ m, n }) => `${nombreMes(m)} ${n}`).join(", ")}`}>
            {porMes.map(({ m, n }) => (
              <div key={m} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className="text-sm font-extrabold">{n}</span>
                <div className="w-full rounded-t-md bg-orange" style={{ height: `${(n / max) * 100}px`, minHeight: 4 }} />
                <span className="text-xs capitalize text-mute">{nombreMes(m)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="border-2 border-navy bg-surface p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-xl">Comunicados recientes</h2>
            {conModulo("/admin/comunicados") && (
              <Link href="/admin/comunicados" className="flex min-h-11 items-center text-sm font-semibold underline">
                Ver todos
              </Link>
            )}
          </div>
          <ul className="space-y-2">
            {comunicados.data?.length ? (
              comunicados.data.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 border-b border-line py-2">
                  <span className="font-semibold">{c.titulo}</span>
                  <span className="text-sm text-mute">{fechaCorta(c.creado_en)}</span>
                </li>
              ))
            ) : (
              <li className="text-mute">
                Aún no has publicado comunicados.{" "}
                <Link href="/admin/comunicados" className="font-semibold underline">
                  Publica el primero
                </Link>
              </li>
            )}
          </ul>
        </section>

        <section className="border-2 border-navy bg-surface p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-xl">Próximas reservaciones</h2>
            {conModulo("/admin/reservaciones") && (
              <Link href="/admin/reservaciones" className="flex min-h-11 items-center text-sm font-semibold underline">
                Ver todas
              </Link>
            )}
          </div>
          <ul className="space-y-2">
            {proximas.data?.length ? (
              proximas.data.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
                  <span className="font-semibold">
                    {r.area} · {fechaCorta(`${r.fecha}T12:00:00`)}
                  </span>
                  <Etiqueta tono={r.estado === "aprobada" ? "verde" : r.estado === "solicitada" ? "ambar" : "gris"}>{mayuscula(r.estado)}</Etiqueta>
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
