import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, haceDias, hoyISO } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { Tarjeta } from "@/app/residente/tarjeta";
import { resolverGasto } from "./acciones";
import { BotonConfirmar } from "@/app/admin/componentes";
import Link from "next/link";
import { cargarEstadoFinanciero } from "@/lib/finanzas";
import { urlsFirmadas } from "@/lib/fotos";
import { Miniatura } from "@/app/miniatura";

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Comite() {
  const { supabase, condominioId } = await contextoRol(["comite"]);
  const hoy = hoyISO();
  const desde = haceDias(30);

  const [cuotas, gastos, rondas, visitas, estado] = await Promise.all([
    supabase.from("cuotas").select("monto, recargo, monto_pagado, estado, vence, vence_efectiva").eq("condominio_id", condominioId).neq("estado", "cancelada"),
    supabase.from("gastos").select("*, categorias_gasto(nombre)").eq("condominio_id", condominioId).order("creado_en", { ascending: false }),
    supabase.from("rondas").select("vigilante_id, cerrada_en").eq("condominio_id", condominioId).not("cerrada_en", "is", null).gte("cerrada_en", desde),
    supabase.from("visitas").select("registrada_por").eq("condominio_id", condominioId).not("registrada_por", "is", null).gte("creado_en", desde),
    cargarEstadoFinanciero(supabase, condominioId, Number(hoy.slice(0, 4))),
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

  // El saldo en cuentas es el mismo que ve la administración en su resumen (estado financiero del mes en curso).
  const saldoCuentas = estado.saldoFinal[Number(hoy.slice(5, 7)) - 1] ?? 0;
  const resueltos = gs.filter((g) => g.estado !== "pendiente").slice(0, 6);
  const comprobantes = await urlsFirmadas(supabase, pendientes.map((g) => g.comprobante as string | null));
  const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

  const indicadores = [
    { etiqueta: "Saldo en cuentas", nota: "Al día de hoy", valor: MXN.format(saldoCuentas), tono: "" },
    { etiqueta: "En mora", nota: "Vencido sin pagar", valor: MXN.format(enMora), tono: enMora > 0.009 ? "text-red" : "" },
    { etiqueta: "Cobrado", nota: "Histórico", valor: MXN.format(cobrado), tono: "" },
    { etiqueta: "Gasto aprobado", nota: "Histórico", valor: MXN.format(gastado), tono: "" },
  ];

  return (
    <>
      <section className="grid grid-cols-2 gap-3">
        {indicadores.map((i) => (
          <Link key={i.etiqueta} href="/comite/finanzas" className="block touch-manipulation border-2 border-navy bg-surface p-3 shadow-[4px_4px_0_var(--navy)] active:bg-track focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue">
            <span className="block text-xs font-semibold text-mute">{i.etiqueta}</span>
            <span className={`block text-lg font-extrabold tabular-nums ${i.tono}`}>{i.valor}</span>
            <span className="block text-xs text-mute">{i.nota}</span>
          </Link>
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
                  <p className="text-lg font-extrabold tabular-nums">{MXN.format(Number(g.monto))}</p>
                </div>
                {g.comprobante && comprobantes.get(g.comprobante) ? (
                  <div>
                    <Miniatura url={comprobantes.get(g.comprobante)} alt={`Comprobante de ${g.concepto}`} />
                    <p className="text-xs text-mute">Toca el comprobante para verlo completo.</p>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-amber">Sin comprobante adjunto.</p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <form action={resolverGasto.bind(null, g.id, "aprobado")}>
                    <BotonConfirmar mensaje={`¿Aprobar «${g.concepto}» por ${MXN.format(Number(g.monto))}? No se puede deshacer desde el comité.`} className="min-h-11 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-[#132c4b] active:brightness-95">Aprobar</BotonConfirmar>
                  </form>
                  <form action={resolverGasto.bind(null, g.id, "rechazado")}>
                    <BotonConfirmar mensaje="¿Rechazar este gasto? La administración recibirá el rechazo." className="min-h-11 w-full touch-manipulation border-2 border-navy font-extrabold active:bg-track">Rechazar</BotonConfirmar>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">No hay gastos pendientes.</p>
        )}
      </Tarjeta>

      {resueltos.length > 0 && (
        <Tarjeta titulo="Últimos gastos resueltos">
          <ul className="text-sm">
            {resueltos.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                <span>
                  <span className="block font-semibold">{g.concepto}</span>
                  <span className="block text-mute">{fechaCorta(`${g.fecha}T12:00:00`)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {MXN.format(Number(g.monto))}
                  <Etiqueta tono={g.estado === "aprobado" ? "verde" : "rojo"}>{mayuscula(g.estado)}</Etiqueta>
                </span>
              </li>
            ))}
          </ul>
          <Link href="/comite/finanzas" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline">
            Ver finanzas
          </Link>
        </Tarjeta>
      )}

      <Tarjeta titulo="Actividad del personal (30 días)">
        {actividad.length ? (
          <ul className="space-y-2">
            {actividad.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line pb-2 text-sm last:border-0 last:pb-0">
                <span className="font-extrabold">{nombres.get(a.id) ?? "Vigilante sin nombre"}</span>
                <span>
                  {a.rondas} {a.rondas === 1 ? "ronda" : "rondas"} · {a.registros} {a.registros === 1 ? "visita" : "visitas"} sin QR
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
