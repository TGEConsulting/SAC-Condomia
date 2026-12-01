import Link from "next/link";
import { conVenceEfectivo } from "@/lib/cuotas";
import { UserRound, Package, CalendarDays, TriangleAlert, HandCoins } from "lucide-react";
import { contextoRol } from "@/lib/contexto";
import { moduloActivo } from "@/lib/modulos";
import { fechaCorta, haceDias, hoyISO } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { confirmarPaquete } from "./acciones";
import { DatosDePago } from "./datos-pago";
import { BotonPagar } from "./boton-pagar";
import { Tarjeta } from "./tarjeta";
import { AvisoBloqueo, cargarBloqueo } from "./bloqueo";

const BOTONES = [
  { href: "/residente/visitas", etiqueta: "Visitas", icono: UserRound, modulo: "visitas" },
  { href: "/residente/visitas#paquetes", etiqueta: "Paquetería", icono: Package, modulo: "paqueteria" },
  { href: "/residente/comunidad#reservaciones", etiqueta: "Reservaciones", icono: CalendarDays, modulo: "reservaciones" },
  { href: "/residente/comunidad#incidencias", etiqueta: "Incidencias", icono: TriangleAlert, modulo: "incidencias" },
];

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export default async function Inicio() {
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  const on = (k: string) => moduloActivo(condominio.modulos, k);
  const hoy = hoyISO();

  const { data: favorData } = await supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId).eq("unidad", unidad ?? "-");
  const aFavor = (favorData ?? []).reduce((s, x) => s + Number(x.monto) - Number(x.aplicado), 0);

  const [aviso, paquete, cuota, reserva, incidencia, contacto, avisoPriv, firmaPriv] = await Promise.all([
    supabase.from("comunicados").select("titulo, creado_en").eq("condominio_id", condominioId).gte("creado_en", haceDias(30)).order("creado_en", { ascending: false }).limit(1),
    supabase.from("paquetes").select("id, mensajeria, estado, modo").or(`residente_id.eq.${user.id},unidad.eq.${unidad ?? "-"}`).in("estado", ["esperado", "recibido"]).order("creado_en", { ascending: false }).limit(1),
    supabase.from("cuotas").select("id, concepto, monto, recargo, monto_pagado, vence, estado, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", unidad ?? "").not("estado", "in", "(pagada,cancelada)").order("vence").limit(1),
    supabase.from("reservaciones").select("area, fecha, estado").eq("residente_id", user.id).gte("fecha", hoy).order("fecha").limit(1),
    supabase.from("incidencias").select("categoria, estado").eq("reportada_por", user.id).not("estado", "in", "(resuelta,cerrada)").order("creado_en", { ascending: false }).limit(1),
    unidad ? supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }) : Promise.resolve({ data: null }),
    supabase.from("avisos_condominio").select("id").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle(),
    supabase.from("firmas_aviso").select("aviso_id").eq("user_id", user.id).eq("unidad", unidad ?? "-"),
  ]);
  const propietario = ((contacto.data ?? []) as { tipo: string }[])[0]?.tipo === "propietario";
  const avisoPorFirmar = !!unidad && propietario && !!avisoPriv.data && !(firmaPriv.data ?? []).some((f) => f.aviso_id === avisoPriv.data!.id);
  const bloqueo = await cargarBloqueo(supabase, condominioId, unidad);
  const faltanDatos = !!unidad && !((contacto.data ?? []) as { confirmado: boolean }[])[0]?.confirmado;

  const a = aviso.data?.[0];
  const p = paquete.data?.[0];
  const c = conVenceEfectivo(cuota.data)[0];
  const r = reserva.data?.[0];
  const i = incidencia.data?.[0];
  const vencida = c && c.vence < hoy;

  return (
    <>
      <AvisoBloqueo b={bloqueo} />
      {avisoPorFirmar && (
        <Link href="/residente/aviso" className="block rounded-xl border-2 border-navy bg-green-soft p-4 text-sm">
          <strong>Firma el aviso de privacidad.</strong> Es necesario para recibir cada mes el estado de cuenta del banco. <span className="font-semibold underline">Leer y firmar</span>
        </Link>
      )}
      {faltanDatos && (
        <Link href="/residente/perfil" className="block rounded-xl border-2 border-navy bg-amber-soft p-4 text-sm">
          <strong>Completa tus datos.</strong> Falta confirmar tu teléfono o celular. <span className="font-semibold underline">Completar ahora</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3">
        {BOTONES.filter((b) => on(b.modulo)).map(({ href, etiqueta, icono: Icono }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-28 flex-col items-center justify-center gap-2 border-2 border-navy bg-green p-3 text-center text-lg font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)]"
          >
            <Icono size={30} />
            {etiqueta}
          </Link>
        ))}
        {propietario && (
          <Link
            href="/residente/perfil#avisar-pago"
            className="col-span-2 flex min-h-16 items-center justify-center gap-3 border-2 border-navy bg-orange p-3 text-center text-lg font-extrabold text-[#132c4b] shadow-[6px_6px_0_var(--navy)]"
          >
            <HandCoins size={28} />
            Avisar mi pago
          </Link>
        )}
      </div>

      {on("comunicados") && (
      <Tarjeta titulo="Aviso">
        {a ? (
          <>
            <p className="font-extrabold">{a.titulo}</p>
            <p className="text-sm text-mute">{fechaCorta(a.creado_en)}</p>
            <Link href="/residente/comunidad" className="mt-2 inline-block text-sm font-semibold underline">
              Ver comunicados
            </Link>
          </>
        ) : (
          <p className="text-mute">Sin avisos nuevos.</p>
        )}
      </Tarjeta>
      )}

      {on("paqueteria") && (
      <Tarjeta titulo="Paquetería">
        {p ? (
          <div className="space-y-2">
            <p className="font-extrabold">{p.mensajeria ?? "Paquete"}</p>
            {p.estado === "recibido" ? (
              <>
                <Etiqueta tono="azul">Ya llegó</Etiqueta>
                <form action={confirmarPaquete.bind(null, p.id)}>
                  <button className="mt-2 min-h-11 w-full border-2 border-navy bg-green font-extrabold text-[#132c4b]">
                    Confirmar recepción
                  </button>
                </form>
              </>
            ) : (
              <Etiqueta tono="ambar">Esperado</Etiqueta>
            )}
          </div>
        ) : (
          <p className="text-mute">No esperas paquetes.</p>
        )}
        <Link href="/residente/visitas" className="mt-2 inline-block text-sm font-semibold underline">
          Avisar un paquete
        </Link>
      </Tarjeta>
      )}

      {propietario && aFavor > 0.009 && (
      <Tarjeta titulo="Saldo a favor">
        <p className="text-3xl font-extrabold">{MXN.format(aFavor)}</p>
        <p className="text-sm text-mute">Ya está depositado en tu cuenta de la unidad; se aplicará a tus cuotas.</p>
      </Tarjeta>
      )}

      {propietario && (
      <Tarjeta titulo="Próximo pago">
        {c ? (
          <>
            <p className="text-3xl font-extrabold">{MXN.format(Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado))}</p>
            <p className="text-sm">{c.concepto}</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-mute">Vence {fechaCorta(`${c.vence}T12:00:00`)}</span>
              {vencida && <Etiqueta tono="rojo">Vencida</Etiqueta>}
            </div>
            <BotonPagar cuotaId={c.id} saldo={Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)} />
            <DatosDePago supabase={supabase} condominioId={condominioId} unidad={unidad} />
          </>
        ) : (
          <p className="text-mute">Estás al corriente.</p>
        )}
      </Tarjeta>
      )}

      {on("reservaciones") && (
      <Tarjeta titulo="Reservaciones">
        {r ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">
              {r.area} · {fechaCorta(`${r.fecha}T12:00:00`)}
            </span>
            <Etiqueta tono={r.estado === "aprobada" ? "verde" : "ambar"}>{r.estado}</Etiqueta>
          </div>
        ) : (
          <p className="text-mute">Sin reservaciones próximas.</p>
        )}
        <Link href="/residente/comunidad" className="mt-2 inline-block text-sm font-semibold underline">
          Solicitar una reservación
        </Link>
      </Tarjeta>
      )}

      {on("incidencias") && (
      <Tarjeta titulo="Incidencia activa">
        {i ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{i.categoria}</span>
            <Etiqueta tono="azul">{i.estado.replace("_", " ")}</Etiqueta>
          </div>
        ) : (
          <p className="text-mute">No tienes incidencias abiertas.</p>
        )}
      </Tarjeta>
      )}
    </>
  );
}
