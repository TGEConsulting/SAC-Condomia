import { Enlace as Link } from "@/app/enlace";
import { ChevronRight } from "lucide-react";
import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, fechaHora, haceDias, hoyISO, ultimosMeses } from "@/lib/fechas";
import { BotonEnvio } from "./componentes";
import { Etiqueta, Titulo } from "./ui";
import { atenderSOS } from "./sos-acciones";
import { moduloActivo, moduloDeRuta } from "@/lib/modulos";
import { TableroResumen } from "./tablero-resumen";
import { tocaEnMes } from "@/lib/programa";
import { mxn } from "@/lib/finanzas";

export const metadata = { title: "Resumen · Administración" };

export default async function Resumen({ searchParams }: { searchParams: Promise<{ anio?: string; mes?: string }> }) {
  const { anio: anioParam, mes: mesParam } = await searchParams;
  const { supabase, condominioId, condominio, presidente } = await contextoAdmin();
  const hoy = hoyISO();
  // Periodo del tablero: año (hasta el actual) y, si se eligió, un mes que ya haya empezado
  const anioTablero = /^\d{4}$/.test(anioParam ?? "") && anioParam! <= hoy.slice(0, 4) ? anioParam! : hoy.slice(0, 4);
  const mesTablero = /^(0[1-9]|1[0-2])$/.test(mesParam ?? "") && `${anioTablero}-${mesParam}` <= hoy.slice(0, 7) ? mesParam! : "";
  const meses = ultimosMeses(6);
  const desde = `${meses[0]}-01`;

  const [visitas, paquetes, incidencias, cuotas, reservas, comunicados, proximas, sos, gastosPend, gastosPorPagar, avisosPend, unidades, cuentaPagos, invitados, reglas] = await Promise.all([
    supabase.from("visitas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("fecha", hoy),
    supabase.from("paquetes").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).in("estado", ["esperado", "recibido"]),
    supabase.from("incidencias").select("id, categoria, prioridad, ubicacion").eq("condominio_id", condominioId).neq("estado", "cerrada").neq("estado", "resuelta"),
    supabase.from("cuotas").select("estado, vence, monto, recargo, monto_pagado, vence_efectiva").eq("condominio_id", condominioId).neq("estado", "cancelada").gte("vence", desde),
    supabase.from("reservaciones").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "solicitada"),
    supabase.from("comunicados").select("id, titulo, creado_en").eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(4),
    supabase.from("reservaciones").select("id, area, fecha, estado").eq("condominio_id", condominioId).gte("fecha", hoy).order("fecha").limit(4),
    supabase.from("alertas_sos").select("id, creado_en, motivo, emitida_por").eq("condominio_id", condominioId).eq("atendida", false).gte("creado_en", haceDias(7)).order("creado_en", { ascending: false }).limit(5),
    supabase.from("gastos").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
    supabase.from("gastos").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "aprobado").is("pagado_en", null),
    supabase.from("avisos_pago").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("estado", "pendiente"),
    supabase.from("unidades").select("cuota_mensual, activa").eq("condominio_id", condominioId),
    supabase.from("cuentas").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).eq("recibe_pagos", true).not("clabe", "is", null),
    supabase.from("contactos_unidad").select("id", { count: "exact", head: true }).eq("condominio_id", condominioId).not("invitado_en", "is", null),
    supabase.from("cobranza_reglas").select("auto_generar_cuotas, auto_recargos, envio_estado_cuenta").eq("condominio_id", condominioId).maybeSingle(),
  ]);

  // Pagos del programa de gastos que tocan esta semana (lunes a domingo) y todavía no se pagan.
  const diaSemana = (new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7;
  const semana = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${hoy}T12:00:00Z`) + (i - diaSemana) * 86400000).toISOString().slice(0, 10));
  const ultimoDia = (f: string) => new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)), 0)).getUTCDate();
  const [{ data: programados }, { data: delPrograma }] = await Promise.all([
    supabase.from("gastos_programados").select("id, concepto, monto, dia, cada_meses, mes_inicio").eq("condominio_id", condominioId).eq("activo", true),
    supabase.from("gastos").select("programado_id, fecha, pagado_en").eq("condominio_id", condominioId).not("programado_id", "is", null).neq("estado", "rechazado").gte("fecha", `${semana[0].slice(0, 7)}-01`).lte("fecha", `${semana[6].slice(0, 7)}-${ultimoDia(semana[6])}`),
  ]);
  const pagadoEnMes = new Set((delPrograma ?? []).filter((g) => g.pagado_en).map((g) => `${g.programado_id}|${String(g.fecha).slice(0, 7)}`));
  const pagosSemana = semana.flatMap((f) =>
    ((programados ?? []) as { id: string; concepto: string; monto: number; dia: number; cada_meses: number; mes_inicio: string | null }[])
      .filter((p) => tocaEnMes(p.cada_meses, p.mes_inicio, f.slice(0, 7)) && Math.min(p.dia, ultimoDia(f)) === Number(f.slice(8)) && !pagadoEnMes.has(`${p.id}|${f.slice(0, 7)}`))
      .map((p) => ({ ...p, fecha: f })),
  );
  const diaLargo = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", timeZone: "UTC" });

  // Quién mandó cada alerta SOS: nombre, y su casa o su puesto en el condominio.
  const emisores = [...new Set((sos.data ?? []).map((s) => s.emitida_por as string))];
  const [perfilesSos, puestosSos] = emisores.length
    ? await Promise.all([
        supabase.from("perfiles").select("id, nombre").in("id", emisores),
        supabase.from("inscripciones").select("user_id, rol, unidad").eq("condominio_id", condominioId).in("user_id", emisores),
      ])
    : [{ data: [] }, { data: [] }];
  const quienSos = (id: string) => {
    const nombre = (perfilesSos.data ?? []).find((p) => p.id === id)?.nombre as string | undefined;
    const puesto = (puestosSos.data ?? []).find((p) => p.user_id === id);
    const donde = puesto?.unidad ? `unidad ${puesto.unidad}` : puesto?.rol === "vigilante" ? "caseta" : puesto?.rol === "administrador" ? "administración" : null;
    return [nombre ?? "Sin nombre registrado", donde].filter(Boolean).join(", ");
  };

  const lista = conVenceEfectivo(cuotas.data);
  const saldoDe = (c: { monto: number; recargo: number; monto_pagado: number }) =>
    Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado));
  const morosas = lista.filter((c) => c.vence < hoy && saldoDe(c) > 0.009);
  const indicadores = [
    { etiqueta: "Visitas del día", valor: visitas.count ?? 0, href: "/admin/visitas" },
    { etiqueta: "Entregas pendientes", valor: paquetes.count ?? 0, href: "/admin/paqueteria" },
    { etiqueta: "Incidencias abiertas", valor: incidencias.data?.length ?? 0, href: "/admin/incidencias" },
  ];
  const alertas = (incidencias.data ?? []).filter((i) => i.prioridad === "alta");

  // Lo que requiere atención hoy, con acceso directo. Al Presidente se le habla de lo que le toca decidir a él.
  const frase = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  const nGastos = gastosPend.count ?? 0;
  const nPagar = gastosPorPagar.count ?? 0;
  const nAvisos = avisosPend.count ?? 0;
  const nReservas = reservas.count ?? 0;
  const atender = [
    { n: alertas.length, texto: frase(alertas.length, "incidencia de prioridad alta", "incidencias de prioridad alta"), href: "/admin/incidencias", tono: "bg-red" },
    { n: nGastos, texto: presidente ? `Tienes ${frase(nGastos, "gasto por aprobar", "gastos por aprobar")}` : frase(nGastos, "gasto espera la aprobación del Presidente", "gastos esperan la aprobación del Presidente"), href: presidente ? "/admin/gastos#por-aprobar" : "/admin/gastos?estado=pendiente", tono: "bg-orange" },
    { n: nPagar, texto: presidente ? `Tienes ${frase(nPagar, "gasto aprobado por pagar", "gastos aprobados por pagar")}` : frase(nPagar, "gasto aprobado que falta pagar", "gastos aprobados que falta pagar"), href: presidente ? "/admin/gastos#por-pagar" : "/admin/gastos?estado=aprobado", tono: "bg-orange" },
    ...pagosSemana.map((p) => ({
      n: 1,
      texto: `${p.fecha < hoy ? "Pago atrasado" : p.fecha === hoy ? "Pagar hoy" : `Pagar el ${diaLargo(p.fecha)}`}: ${p.concepto} · ${mxn(Number(p.monto))}`,
      href: `/admin/gastos/programa?mes=${p.fecha.slice(0, 7)}`,
      tono: p.fecha <= hoy ? "bg-red" : "bg-orange",
    })),
    { n: nAvisos, texto: frase(nAvisos, "aviso de pago por confirmar", "avisos de pago por confirmar"), href: "/admin/cobranza/avisos", tono: "bg-orange" },
    { n: nReservas, texto: frase(nReservas, "reservación por aprobar", "reservaciones por aprobar"), href: "/admin/reservaciones", tono: "bg-orange" },
    { n: morosas.length, texto: frase(morosas.length, "cuota vencida sin pagar", "cuotas vencidas sin pagar"), href: "/admin/cobranza?estado=vencidas#cuotas", tono: "bg-blue" },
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
                  <span className="min-w-0">
                    <span className="block text-lg font-extrabold first-letter:uppercase">{s.motivo ?? "Emergencia"}</span>
                    <span className="block font-semibold">La mandó {quienSos(s.emitida_por as string)}</span>
                    <span className="block text-sm">{fechaHora(s.creado_en)}</span>
                  </span>
                  <BotonEnvio className="min-h-11 rounded-lg border border-white bg-white px-4 font-extrabold text-peligro-fijo">Marcar atendida</BotonEnvio>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="atender" className="mb-6 overflow-hidden rounded-xl border border-line bg-surface">
        <h2 id="atender" className="px-4 pb-2 pt-4 text-xl">Para atender hoy</h2>
        {atender.length ? (
          <ul>
            {atender.map((a) => (
              <li key={`${a.href}|${a.texto}`} className="border-t border-line">
                <Link href={a.href} className="flex min-h-12 touch-manipulation items-center gap-3 px-4 py-2 hover:bg-track active:bg-track">
                  <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${a.tono}`} />
                  <span className="flex-1 font-semibold">{a.texto}</span>
                  <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-mute" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-line px-4 py-3 text-mute">Todo al día: no hay nada pendiente por ahora.</p>
        )}
      </section>

      <TableroResumen supabase={supabase} condominioId={condominioId} anio={anioTablero} mes={mesTablero} hoy={hoy} />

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

      {hechos < pasos.length && (
        <section className="mt-8 border-2 border-navy bg-surface p-5">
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
