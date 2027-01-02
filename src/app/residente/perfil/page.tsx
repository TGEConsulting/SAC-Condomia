import type { SupabaseClient } from "@supabase/supabase-js";
import { Enlace as Link } from "@/app/enlace";
import { conVenceEfectivo } from "@/lib/cuotas";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { Etiqueta } from "@/app/admin/ui";
import { Salir } from "@/app/salir";
import { conciliarPago } from "@/lib/mercadopago";
import { conciliarOrdenPaypal } from "@/lib/paypal";
import { cargarConfig } from "@/lib/pagos-config";
import { BotonPagar } from "../boton-pagar";
import { DatosDePago } from "../datos-pago";
import { Tarjeta } from "../tarjeta";
import { TarjetaHuella } from "@/app/huella/tarjeta";
import { avisarPago, completarMisDatos } from "../avisos-acciones";
import { BotonEnvio } from "@/app/admin/componentes";
import { ComprobanteInput } from "../comprobante-input";
import { MontoConTags } from "../monto-con-tags";
import { preciosDe, tagsDeAviso, textoTags } from "@/lib/tags-aviso";
import { Renglon, Renglones } from "@/app/renglon";
import { OpcionesAnuales, type OpcionAnual } from "./opciones-anuales";

export const metadata = { title: "Cuenta · Residente" };

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

const AVISOS: Record<string, { tono: string; texto: string }> = {
  ok: { tono: "bg-green-soft", texto: "Pago recibido. Tu cuota se marcará como pagada en cuanto el proveedor lo confirme." },
  pendiente: { tono: "bg-amber-soft text-amber", texto: "Tu pago está pendiente de confirmación. Te avisaremos al acreditarse." },
  error: { tono: "bg-red-soft text-red", texto: "No se pudo completar el pago. Puedes intentarlo de nuevo." },
  invalida: { tono: "bg-red-soft text-red", texto: "Esa cuota ya no está disponible para pago." },
  no_disponible: { tono: "bg-amber-soft text-amber", texto: "El pago en línea aún no está disponible." },
  solo_propietarios: { tono: "bg-amber-soft text-amber", texto: "El pago en línea solo está disponible para los propietarios." },
};

export default async function Perfil({
  searchParams,
}: {
  searchParams: Promise<{ pago?: string; payment_id?: string; proveedor?: string; token?: string; aviso_ok?: string; aviso_error?: string; datos_ok?: string; datos_error?: string }>;
}) {
  const { pago: pagoParam, payment_id, proveedor, token, aviso_ok, aviso_error, datos_ok, datos_error } = await searchParams;
  let pago = pagoParam;
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  // Al volver de PayPal se captura la orden aprobada y se aplica a la cuota
  // Al volver de Mercado Pago se concilia de inmediato, sin esperar el aviso en segundo plano
  if (payment_id && /^\d{1,20}$/.test(payment_id)) {
    const mp = await cargarConfig(condominioId, "mercadopago");
    if (mp) await conciliarPago(payment_id, condominioId, mp.cfg);
  }
  const pp = proveedor === "paypal" && token ? await cargarConfig(condominioId, "paypal") : null;
  if (pp && token) {
    const r = await conciliarOrdenPaypal(token, user.id, condominioId, pp);
    pago = !r.ok ? "error" : r.estado === "aprobado" ? "ok" : r.estado === "pendiente" ? "pendiente" : "error";
  }
  const aviso = pago ? AVISOS[pago] : undefined;
  const [{ data: perfil }, { data: cuotasBase }, { data: avisosPago }, { data: contactoFila }, { data: avisoPriv }, { data: firmasPriv }, { data: preciosFila }] = await Promise.all([
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
    supabase.from("cuotas").select("*, vence_efectiva").eq("condominio_id", condominioId).eq("unidad", unidad ?? "").neq("estado", "cancelada").order("vence", { ascending: false }).limit(12),
    supabase.from("avisos_pago").select("id, monto, fecha, estado, motivo, abono_folio, creado_en, tags_peatonales, tags_vehiculares").eq("user_id", user.id).eq("condominio_id", condominioId).order("creado_en", { ascending: false }).limit(5),
    unidad ? supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }) : Promise.resolve({ data: null }),
    supabase.from("avisos_condominio").select("id").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle(),
    supabase.from("firmas_aviso").select("aviso_id").eq("user_id", user.id).eq("unidad", unidad ?? "-"),
    unidad ? supabase.rpc("precios_tags", { p_condominio: condominioId }) : Promise.resolve({ data: null }),
  ]);
  const precios = preciosDe(((preciosFila ?? []) as { peatonal: number | null; vehicular: number | null }[])[0]);
  const ofreceTags = [precios.peatonal !== null && `peatonal ${MXN.format(precios.peatonal)}`, precios.vehicular !== null && `vehicular ${MXN.format(precios.vehicular)}`].filter(Boolean).join(" y ");
  const contacto = ((contactoFila ?? []) as { tipo: string; telefono: string | null; celular: string | null; confirmado: boolean }[])[0];
  const propietario = contacto?.tipo === "propietario";
  const veEstadosBanco = propietario && !!avisoPriv && (firmasPriv ?? []).some((f) => f.aviso_id === avisoPriv.id);
  const cuotas = conVenceEfectivo(cuotasBase);
  // Saldo a favor de la unidad: excedentes y pagos anticipados que aún no se aplican a una cuota.
  const { data: favorData } = propietario && unidad ? await supabase.from("saldos_favor").select("monto, aplicado").eq("condominio_id", condominioId).eq("unidad", unidad) : { data: null };
  const aFavor = (favorData ?? []).reduce((t, x) => t + Number(x.monto) - Number(x.aplicado), 0);
  // Años pagados completos con descuento: sus cuotas se cubren solas cada mes
  const { data: anuales } =
    propietario && unidad
      ? await supabase.from("pagos_anuales").select("id, anio, descuento, por_aplicar, por_aplicar_sin_ingreso").eq("condominio_id", condominioId).eq("unidad", unidad).eq("estado", "activo").gte("anio", Number(hoyISO().slice(0, 4))).order("anio")
      : { data: null };
  // Pagar cada mes o el año completo con descuento: vacío fuera de temporada o si el condominio no da descuento
  const { data: opciones } = propietario && unidad ? await supabase.rpc("pago_anual_opciones", { p_condominio: condominioId, p_unidad: unidad }) : { data: null };
  const abiertas = cuotas.filter((c) => c.estado !== "pagada");
  // Llega abierta la cuota más antigua por pagar, con su botón de pago a la vista.
  const porPagar = [...abiertas].sort((a, b) => a.vence.localeCompare(b.vence))[0];
  const hoyMx = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

  return (
    <>
      <h1 className="sr-only">Cuenta</h1>
      {aviso && (
        <p role={pago === "error" || pago === "invalida" ? "alert" : "status"} className={`rounded-lg p-3 text-sm font-semibold ${aviso.tono}`}>
          {aviso.texto}
        </p>
      )}
      <Tarjeta titulo="Mi cuenta">
        <p className="font-extrabold">{perfil?.nombre}</p>
        <p className="text-sm text-mute">{user.email}</p>
        <p className="mt-1 text-sm">
          {condominio.nombre}
          {unidad ? ` · Unidad ${unidad}` : ""}
        </p>
      </Tarjeta>

      <EnlaceSecretario supabase={supabase} userId={user.id} condominioId={condominioId} />
      {propietario && (
      <Tarjeta titulo="Estado de cuenta">
        {(anuales ?? []).map((a) => (
          <div key={a.id} className="mb-3 rounded-lg border-2 border-navy bg-green-soft p-3">
            <p className="text-sm font-semibold">Año {a.anio} pagado, con {Number(a.descuento)} % de descuento</p>
            <p className="text-sm">Tu cuota ordinaria de cada mes se cubre sola; no tienes que pagarla. Falta aplicar {MXN.format(Number(a.por_aplicar) + Number(a.por_aplicar_sin_ingreso))}.</p>
          </div>
        ))}
        {aFavor > 0.009 && (
          <div className="mb-3 rounded-lg border-2 border-navy bg-green-soft p-3">
            <p className="text-sm font-semibold">Saldo a favor</p>
            <p className="text-2xl font-extrabold tabular-nums">{MXN.format(aFavor)}</p>
            <p className="text-sm">Ya está en la cuenta de tu unidad; la administración lo aplicará a tus cuotas.</p>
          </div>
        )}
        {cuotas?.length ? (
          <Renglones className="-mx-4 rounded-none border-x-0 sm:-mx-5">
            {cuotas.map((c) => {
              const total = Number(c.monto) + Number(c.recargo);
              const pagado = Number(c.monto_pagado);
              const vencida = c.vence < hoyMx;
              return (
                <Renglon
                  key={c.id}
                  abierto={c.id === porPagar?.id}
                  titulo={c.concepto}
                  detalle={`${vencida ? "Venció" : "Vence"} el ${fechaCorta(`${c.vence}T12:00:00`)}`}
                  valor={MXN.format(c.estado === "pagada" ? total : total - pagado)}
                  estado={
                    <Etiqueta tono={c.estado === "pagada" ? "verde" : vencida ? "rojo" : pagado > 0 ? "azul" : "ambar"}>
                      {c.estado === "pagada" ? "Pagada" : vencida ? (pagado > 0 ? "Vencida · pago parcial" : "Vencida") : pagado > 0 ? "Pago parcial" : "Pendiente"}
                    </Etiqueta>
                  }
                >
                  <div className="space-y-2">
                    {Number(c.recargo) > 0 && <p className="text-red">Cuota {MXN.format(Number(c.monto))} más recargo {MXN.format(Number(c.recargo))}.</p>}
                    {pagado > 0 && c.estado !== "pagada" && <p>Total {MXN.format(total)} · pagado {MXN.format(pagado)} · saldo {MXN.format(total - pagado)}</p>}
                    {c.folio ? (
                      <Link href={`/residente/recibo/${encodeURIComponent(c.folio)}`} className="inline-flex min-h-11 items-center font-semibold underline">
                        Ver recibo {c.folio}
                      </Link>
                    ) : (
                      c.estado === "pagada" && <p className="text-mute">Sin folio de recibo.</p>
                    )}
                    {c.estado !== "pagada" && (
                      <p className="flex flex-wrap gap-x-5">
                        <a href="#como-pagar" className="inline-flex min-h-11 items-center font-semibold underline">Cómo pagar</a>
                        <a href="#avisar-pago" className="inline-flex min-h-11 items-center font-semibold underline">Ya la pagué: avisar</a>
                      </p>
                    )}
                    {c.estado !== "pagada" && <BotonPagar cuotaId={c.id} saldo={total - pagado} />}
                  </div>
                </Renglon>
              );
            })}
          </Renglones>
        ) : (
          <p className="text-mute">Sin cuotas registradas.</p>
        )}
      </Tarjeta>
      )}

      <OpcionesAnuales opciones={(opciones ?? []) as OpcionAnual[]} />

      {veEstadosBanco && (
        <Tarjeta titulo="Estados de cuenta del banco">
          <p className="text-sm text-mute">Consulta los estados de cuenta mensuales del condominio.</p>
          <Link href="/residente/estados-bancarios" className="mt-3 flex min-h-11 items-center justify-center border-2 border-navy bg-green font-extrabold text-tinta-fija">
            Ver estados de cuenta del banco
          </Link>
        </Tarjeta>
      )}


      {(datos_ok || datos_error || (unidad && !contacto?.confirmado)) && (
        <Tarjeta titulo="Completa tus datos" id="mis-datos">
          {datos_ok && <p role="status" className="mb-3 rounded-lg bg-green-soft p-3 text-sm font-semibold">{datos_ok}</p>}
          {datos_error && <p role="alert" className="mb-3 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{datos_error}</p>}
          {!contacto?.confirmado && (
            <>
              <p className="text-sm text-mute">La administración necesita un teléfono o celular para avisos y emergencias. Si eres propietario, la administración lo registra en el directorio.</p>
              <form action={completarMisDatos} className="mt-3 space-y-3 text-sm">
                <input type="hidden" name="tipo" value="residente" />
                <div className="grid grid-cols-2 gap-3">
                  <label className="block font-semibold">
                    Celular
                    <input name="celular" type="tel" inputMode="tel" maxLength={25} defaultValue={contacto?.celular ?? ""} autoComplete="tel" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
                  </label>
                  <label className="block font-semibold">
                    Teléfono
                    <input name="telefono" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} defaultValue={contacto?.telefono ?? ""} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
                  </label>
                </div>
                <p className="text-xs text-mute">Basta con uno de los dos.</p>
                <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Guardando…">
                  Guardar mis datos
                </BotonEnvio>
              </form>
            </>
          )}
        </Tarjeta>
      )}

      {!!unidad && (
      <Tarjeta titulo="Cómo pagar" id="como-pagar">
        <DatosDePago supabase={supabase} condominioId={condominioId} unidad={unidad} />
        {ofreceTags && (
          <p className="mt-3 border-t border-line pt-3 text-sm">
            <span className="font-semibold">¿Necesitas un tag nuevo?</span> Precio: {ofreceTags}. Súmalo a tu transferencia y elígelo en <a href="#avisar-pago" className="font-semibold underline">Avisar mi pago</a>.
          </p>
        )}
      </Tarjeta>
      )}

      {!!unidad && (
      <Tarjeta titulo="Avisar mi pago" id="avisar-pago">
        <p className="text-sm text-mute">¿Ya transferiste? Cuéntanos y adjunta tu comprobante; la administración lo confirmará y registrará tu pago.</p>
        {aviso_ok && <p role="status" className="mt-2 rounded-lg bg-green-soft p-3 text-sm font-semibold">{aviso_ok}</p>}
        {aviso_error && <p role="alert" className="mt-2 rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{aviso_error}</p>}
        <form action={avisarPago} className="mt-3 space-y-3 text-sm">
          <p className="text-xs text-mute">Los campos con <span aria-hidden>*</span><span className="sr-only">asterisco</span> son obligatorios.</p>
          {abiertas.length > 0 && (
            <fieldset>
              <legend className="font-semibold">Cuotas que pagaste</legend>
              <p className="text-xs text-mute">Marca todas las que cubre tu transferencia. Si no estás seguro, déjalas sin marcar.</p>
              <ul className="mt-1 space-y-1">
                {abiertas.map((c) => (
                  <li key={c.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-bg px-3 py-1.5 has-[:checked]:border-mute has-[:checked]:bg-green-soft">
                      <input type="checkbox" name="cuota" value={c.id} className="size-5 shrink-0 accent-green" />
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.concepto}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{MXN.format(Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)))}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <MontoConTags precios={precios}>
            <label className="block font-semibold">
              Fecha <span aria-hidden>*</span>
              <input name="fecha" type="date" max={hoyMx} defaultValue={hoyMx} required className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
            </label>
          </MontoConTags>
          <label className="block font-semibold">
            Clave de rastreo o referencia (opcional)
            <input name="referencia" maxLength={80} autoComplete="off" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
          </label>
          <ComprobanteInput />
          <label className="block font-semibold">
            Nota (opcional)
            <input name="nota" maxLength={300} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
          </label>
          <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Enviando…">
            Enviar aviso
          </BotonEnvio>
        </form>
        {(avisosPago ?? []).length > 0 && (
          <>
            <h3 className="mb-2 mt-4 border-t border-line pt-3 text-base">Avisos que enviaste</h3>
            <Renglones className="-mx-4 rounded-none border-x-0 sm:-mx-5">
              {(avisosPago ?? []).map((a) => (
                <Renglon
                  key={a.id}
                  titulo={MXN.format(Number(a.monto))}
                  detalle={`Pago del ${fechaCorta(`${a.fecha}T12:00:00`)}`}
                  estado={
                    <Etiqueta tono={a.estado === "aprobado" ? "verde" : a.estado === "rechazado" ? "rojo" : "ambar"}>
                      {a.estado === "aprobado" ? "Registrado" : a.estado === "rechazado" ? "No confirmado" : "En revisión"}
                    </Etiqueta>
                  }
                >
                  <p>Lo enviaste el {fechaCorta(a.creado_en)}.</p>
                  {textoTags(tagsDeAviso(a)) && <p>Pediste {textoTags(tagsDeAviso(a))}.</p>}
                  {a.abono_folio && <p>Folio {a.abono_folio}</p>}
                  {a.estado === "rechazado" && a.motivo && <p className="font-semibold text-red">Motivo: {a.motivo}</p>}
                  {a.estado !== "aprobado" && a.estado !== "rechazado" && <p className="text-mute">La administración lo está revisando.</p>}
                </Renglon>
              ))}
            </Renglones>
          </>
        )}
      </Tarjeta>
      )}

      <TarjetaHuella supabase={supabase} user={user} />

      <div className="flex flex-col gap-3">
        <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface font-extrabold">
          Cambiar de rol o condominio
        </Link>
        <Link href="/invitacion" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface font-extrabold">
          Tengo un código de invitación
        </Link>
        <Salir>
          <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold" pendiente="Cerrando sesión…">Cerrar sesión</BotonEnvio>
        </Salir>
        <p className="flex flex-wrap justify-center gap-x-6 text-sm font-semibold">
          <Link href="/privacidad" className="inline-flex min-h-11 items-center underline">
            Aviso de privacidad
          </Link>
          <Link href="/eliminar-cuenta" className="inline-flex min-h-11 items-center underline">
            Eliminar mi cuenta
          </Link>
        </p>
      </div>
    </>
  );
}

/** Solo lo ve el Secretario: autoriza el convenio de la casa del Presidente. */
async function EnlaceSecretario({ supabase, userId, condominioId }: { supabase: SupabaseClient; userId: string; condominioId: string }) {
  const { data } = await supabase.from("inscripciones").select("id").eq("user_id", userId).eq("condominio_id", condominioId).eq("estado", "activo").eq("secretario", true).limit(1);
  if (!data?.length) return null;
  return (
    <Link href="/residente/convenio/secretario" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface px-4 text-sm font-extrabold">
      Convenio de la casa del Presidente
    </Link>
  );
}
