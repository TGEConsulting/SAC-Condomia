import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { mxn } from "@/lib/finanzas";
import { aprobarAviso, cancelarResolucion, confirmarAvisoSinAbonar, rechazarAviso } from "../../avisos-acciones";
import { BotonConfirmar, BotonEnvio } from "../../componentes";
import { CamposAviso } from "./monto-aviso";
import { Aviso, campo, Etiqueta, Titulo } from "../../ui";
import { Renglon, Renglones } from "@/app/renglon";
import { preciosDe, tagsDeAviso, textoTags, totalTags } from "@/lib/tags-aviso";

export const metadata = { title: "Avisos de pago de los residentes · Administración" };

export default async function Avisos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; ver?: string }> }) {
  const { ok, error, ver } = await searchParams;
  const { supabase, condominioId } = await contextoAdmin();
  const resueltos = ver === "resueltos";
  const [{ data: avisos }, { data: cuentas }] = await Promise.all([
    supabase
      .from("avisos_pago")
      .select("id, unidad, cuota_id, cuotas, monto, fecha, referencia, nota, comprobante, estado, motivo, abono_folio, aplicado_sin_abono, creado_en, tags_peatonales, tags_vehiculares, precio_tag_peatonal, precio_tag_vehicular, tag_cuotas")
      .eq("condominio_id", condominioId)
      .in("estado", resueltos ? ["aprobado", "rechazado"] : ["pendiente"])
      .order("creado_en", { ascending: !resueltos })
      .limit(100),
    supabase.from("cuentas").select("id, nombre").eq("condominio_id", condominioId).eq("activa", true).eq("recibe_pagos", true).order("nombre"),
  ]);
  const lista = avisos ?? [];
  const unidades = [...new Set(lista.map((a) => a.unidad))];
  const [{ data: cuotas }, { data: propietarios }] = await Promise.all([
    unidades.length
      ? supabase.from("cuotas").select("id, unidad, concepto, monto, recargo, monto_pagado").eq("condominio_id", condominioId).in("unidad", unidades).not("estado", "in", "(pagada,cancelada)").order("vence")
      : Promise.resolve({ data: [] }),
    unidades.length ? supabase.from("unidades").select("numero, propietario").eq("condominio_id", condominioId).in("numero", unidades) : Promise.resolve({ data: [] }),
  ]);
  // Avisos repartidos entre varias cuotas: todos sus folios
  const { data: aplicaciones } = resueltos && lista.length ? await supabase.from("avisos_pago_aplicaciones").select("aviso_id, folio").in("aviso_id", lista.map((a) => a.id)).order("creado_en") : { data: [] };
  const foliosDe = new Map<string, string[]>();
  for (const x of aplicaciones ?? []) foliosDe.set(x.aviso_id, [...(foliosDe.get(x.aviso_id) ?? []), x.folio]);
  // Los tags que sí se registraron al confirmar (pueden ser menos de los pedidos)
  const idsTags = lista.flatMap((a) => (a.tag_cuotas as string[] | null) ?? []);
  const { data: cargosTag } = idsTags.length ? await supabase.from("cuotas").select("id, concepto").in("id", idsTags) : { data: [] };
  const conceptoTag = new Map((cargosTag ?? []).map((c) => [c.id as string, c.concepto as string]));
  const duenio = new Map((propietarios ?? []).map((u) => [u.numero as string, u.propietario as string | null]));
  // Comprobantes: enlaces temporales de 1 hora
  const enlaces = new Map<string, string>();
  for (const a of lista) {
    if (!a.comprobante) continue;
    const { data } = await supabase.storage.from("evidencias").createSignedUrl(a.comprobante, 3600);
    if (data?.signedUrl) enlaces.set(a.id, data.signedUrl);
  }

  return (
    <>
      <Titulo>Avisos de pago de los residentes</Titulo>
      <Aviso ok={ok} error={error} />
      <nav className="mb-4 flex gap-2" aria-label="Estado">
        <Link href="/admin/cobranza/avisos" aria-current={!resueltos ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${!resueltos ? "bg-green text-tinta-fija" : "bg-surface"}`}>
          Pendientes
        </Link>
        <Link href="/admin/cobranza/avisos?ver=resueltos" aria-current={resueltos ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold ${resueltos ? "bg-green text-tinta-fija" : "bg-surface"}`}>
          Resueltos
        </Link>
      </nav>
      <p className="mb-4 max-w-3xl text-sm text-mute">
        Cuando un residente transfiere, avisa desde su perfil con el comprobante. Verifica el depósito en tu banco y confírmalo aquí: se registra el pago con folio y el residente recibe una notificación.
      </p>

      {!resueltos && (
        <details className="mb-4 max-w-3xl border-2 border-navy bg-surface">
          <summary className="con-flecha flex min-h-11 cursor-pointer items-center px-4 text-sm font-extrabold"><span>Cómo funciona «Confirmar sin abonar» y los centavos</span></summary>
          <p className="border-t border-line p-4 text-sm text-mute">«Confirmar sin abonar» da la cuota por pagada y genera el recibo, pero no lo cuenta como ingreso (para pagos que ya registraste en otra parte). Los centavos con el número de casa (menos de $1 de más) se suman al pago y no son saldo a favor. Si el monto supera el saldo de la cuota por $1 o más, la cuota se liquida y el excedente queda como saldo a favor de la unidad, que luego aplicas a otra cuota desde su detalle en Cobranza.</p>
        </details>
      )}

      {lista.length === 0 && <p className="border-2 border-navy bg-surface p-6 text-center text-mute">{resueltos ? "Aún no hay avisos resueltos." : "No hay avisos pendientes. Todo al día."}</p>}

      <Renglones className={lista.length ? "max-w-5xl" : "hidden"}>
        {lista.map((a) => {
          const suyas = (cuotas ?? []).filter((c) => c.unidad === a.unidad).map((c) => ({ id: c.id as string, concepto: c.concepto as string, saldo: Math.max(0, Number(c.monto) + Number(c.recargo) - Number(c.monto_pagado)) }));
          const marcadas = ((a.cuotas as string[] | null)?.length ? (a.cuotas as string[]) : a.cuota_id ? [a.cuota_id as string] : []);
          const varios = foliosDe.get(a.id) ?? [];
          const tags = tagsDeAviso(a);
          const pedido = textoTags(tags);
          const precios = preciosDe({ peatonal: a.precio_tag_peatonal, vehicular: a.precio_tag_vehicular });
          const registrados = ((a.tag_cuotas as string[] | null) ?? []).map((id) => conceptoTag.get(id)).filter(Boolean).join(" y ");
          const folios = varios.length > 1 ? `folios ${varios.join(", ")}` : `folio ${a.abono_folio}`;
          return (
            <Renglon
              key={a.id}
              abierto={!resueltos && lista.length === 1}
              titulo={`Unidad ${a.unidad}`}
              detalle={`Transferencia del ${fechaCorta(`${a.fecha}T12:00:00`)}${enlaces.get(a.id) ? "" : " · sin comprobante"}${pedido ? ` · pide ${pedido}` : ""}`}
              valor={mxn(Number(a.monto))}
              estado={a.estado === "pendiente" ? undefined : <Etiqueta tono={a.estado === "aprobado" ? "verde" : "rojo"}>{a.estado === "aprobado" ? (a.abono_folio ? "Registrado" : "Confirmado") : "Rechazado"}</Etiqueta>}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-mute">
                    {duenio.get(a.unidad) ?? "Sin propietario"}
                    {a.referencia ? ` · ref. ${a.referencia}` : ""}
                  </p>
                  {a.nota && <p className="mt-1 text-sm">«{a.nota}»</p>}
                  {pedido && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">Pide {pedido}</span> ({mxn(totalTags(tags, precios))}).
                      {a.estado === "aprobado" && (registrados ? ` Se registró: ${registrados}.` : " No se registró ningún tag.")}
                      {registrados && (
                        <>
                          {" "}
                          <Link href="/admin/tags" className="font-semibold underline">Dar de alta en Tags de acceso</Link>
                        </>
                      )}
                    </p>
                  )}
                  {enlaces.get(a.id) ? (
                    <a href={enlaces.get(a.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold underline">
                      Ver comprobante
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-mute">Sin comprobante adjunto.</p>
                  )}
                </div>
                {a.estado !== "pendiente" && (
                  <div className="flex flex-col items-end gap-2">
                    <Etiqueta tono={a.estado === "aprobado" ? "verde" : "rojo"}>
                      {a.estado === "aprobado" ? (a.abono_folio ? (a.aplicado_sin_abono ? `Recibo sin ingreso · ${folios}` : `Registrado · ${folios}`) : "Confirmado sin abonar") : `Rechazado${a.motivo ? ` · ${a.motivo}` : ""}`}
                    </Etiqueta>
                    <form action={cancelarResolucion.bind(null, a.id)}>
                      <BotonConfirmar
                        className="min-h-11 rounded-lg border border-navy bg-surface px-3 text-sm font-extrabold text-red"
                        mensaje={a.estado === "aprobado" ? (a.abono_folio ? `¿Cancelar este aviso? Se borra el pago (${folios}), cada cuota recupera su saldo y el aviso vuelve a pendientes.` : "¿Cancelar este aviso? La cuota recupera su saldo y el aviso vuelve a pendientes.") : "¿Cancelar el rechazo? El aviso vuelve a pendientes."}
                      >
                        Cancelar
                      </BotonConfirmar>
                    </form>
                  </div>
                )}
              </div>

              {a.estado === "pendiente" && (
                <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
                  <form action={aprobarAviso.bind(null, a.id)} className="grid gap-3 sm:grid-cols-3 sm:items-end">
                    <CamposAviso cuotas={suyas} marcadas={marcadas} avisado={Number(a.monto)} tags={tags} precios={precios} className={campo} />
                    <label className="block text-sm font-semibold">
                      Fecha en que se hizo el pago
                      <input name="fecha" type="date" defaultValue={a.fecha} max={hoyISO()} required className={campo} />
                    </label>
                    <label className="block text-sm font-semibold">
                      Cuenta de depósito
                      <select name="cuenta" required className={campo}>
                        {(cuentas ?? []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <BotonEnvio className="min-h-11 rounded-lg border border-navy bg-green px-4 font-extrabold text-tinta-fija" pendiente="Registrando…">
                      Confirmar y registrar
                    </BotonEnvio>
                    <BotonConfirmar
                      formAction={confirmarAvisoSinAbonar.bind(null, a.id)}
                      formNoValidate
                      className="mt-3 min-h-11 rounded-lg border border-navy bg-surface px-4 font-extrabold sm:col-span-3 sm:mt-0"
                      mensaje={`¿Confirmar sin abonar el aviso de la unidad ${a.unidad}? Se dan por pagadas las cuotas marcadas y se genera el recibo, pero no se cuenta como ingreso.`}
                    >
                      Confirmar sin abonar
                    </BotonConfirmar>
                  </form>
                  <form action={rechazarAviso.bind(null, a.id)} className="space-y-2">
                    <label className="block text-sm font-semibold">
                      Motivo del rechazo
                      <input name="motivo" required minLength={3} placeholder="No vemos el depósito" className={campo} />
                    </label>
                    <BotonConfirmar className="min-h-11 w-full rounded-lg border border-navy px-4 font-extrabold text-red" mensaje="¿Rechazar este aviso? Se le notificará al residente con el motivo.">
                      Rechazar
                    </BotonConfirmar>
                  </form>
                </div>
              )}
            </Renglon>
          );
        })}
      </Renglones>
    </>
  );
}
