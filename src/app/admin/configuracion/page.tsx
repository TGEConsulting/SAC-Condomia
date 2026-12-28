import { Enlace as Link } from "@/app/enlace";
import { contextoAdmin } from "@/lib/contexto";
import { adminClient } from "@/lib/supabase/admin";
import { cifradoConfigurado, pagosEnLineaHabilitados } from "@/lib/pagos-config";
import { URL_SITIO } from "@/lib/envio";
import { cambiarActivo, guardarProveedor, quitarProveedor } from "../pagos-acciones";
import { quitarLogo, subirLogo } from "../logo-acciones";
import { actualizarArea, agregarArea, asignarReglamento, quitarArea } from "../areas-acciones";
import { BotonConfirmar, BotonEnvio } from "../componentes";
import { Aviso, botonPrimario, campo, Titulo } from "../ui";

export const metadata = { title: "Configuración del condominio · Administración" };

export default async function Configuracion({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, condominio, condominioId } = await contextoAdmin();
  const { data: configurados } = await adminClient().from("pagos_config").select("proveedor, modo, activo").eq("condominio_id", condominioId);
  const { data: areas } = await supabase.from("areas_reservables").select("id, nombre, cuota, reembolso, reglamento_id").eq("condominio_id", condominioId).order("nombre");
  const { data: docsPublicados } = await supabase.from("documentos").select("id, titulo").eq("condominio_id", condominioId).eq("visible_residentes", true).order("titulo");
  const estado = new Map((configurados ?? []).map((c) => [c.proveedor as string, c]));
  const cifrado = cifradoConfigurado();
  const cobroEnLinea = pagosEnLineaHabilitados();
  const campoSecreto = "mt-1 block w-full min-h-11 border-2 border-navy bg-bg px-3";

  return (
    <>
      <Titulo>Configuración del condominio</Titulo>
      <Aviso ok={ok} error={error} />

      <section className="max-w-xl space-y-4 border-2 border-navy bg-surface p-5">
        <h2 className="text-xl">Logo del condominio</h2>
        <p className="text-sm text-mute">
          Se muestra en el menú del administrador, en la aplicación de los residentes y en el estado de cuenta impreso. PNG, JPG o WebP, hasta 1 MB. Mejor si es cuadrado o horizontal y con fondo transparente.
        </p>
        {condominio.logo_url ? (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={condominio.logo_url} alt={`Logo de ${condominio.nombre}`} className="max-h-24 max-w-[200px] border-2 border-navy bg-white object-contain p-2" />
            <form action={quitarLogo}>
              <BotonConfirmar className="min-h-11 border-2 border-navy px-4 font-extrabold text-red" mensaje="¿Quitar el logo del condominio?">Quitar logo</BotonConfirmar>
            </form>
          </div>
        ) : (
          <p className="text-sm font-semibold">Aún no hay logo.</p>
        )}
        <form action={subirLogo} className="space-y-3">
          <label className="block text-sm font-semibold">
            {condominio.logo_url ? "Reemplazar logo" : "Subir logo"}
            <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className={campo} />
          </label>
          <BotonEnvio className={botonPrimario} pendiente="Subiendo…">Guardar logo</BotonEnvio>
        </form>
      </section>
      <section className="mt-8 max-w-xl space-y-4 border-2 border-navy bg-surface p-5">
        <h2 className="text-xl">Lugares para reservar</h2>
        <p className="text-sm text-mute">Son las opciones que los residentes ven al solicitar una reservación (salón, alberca, asador…). Quitar un lugar no borra las reservaciones que ya se hicieron.</p>
        <p className="text-sm text-mute">Si un lugar tiene reglamento, el residente debe leerlo y firmar de enterado con su nombre para poder apartar. El reglamento se elige entre los documentos publicados para residentes en <Link href="/admin/documentos" className="font-semibold underline">Documentos</Link>.</p>
        <p className="text-sm text-mute">Al apartar un lugar se genera sola una cuota extraordinaria para la unidad; cuando se registra su cobro, el apartado pasa a reservado. La parte reembolsable se devuelve cuando el residente entrega el área y tú lo autorizas. Con cuota de $0 el lugar no genera cuota. Los apartados de la Mesa Directiva, que se hacen en Reservaciones, no generan cuota ni piden firma.</p>
        {(areas ?? []).length === 0 ? (
          <p className="text-sm font-semibold">Aún no hay lugares: los residentes no podrán solicitar reservaciones.</p>
        ) : (
          <ul className="space-y-2">
            {(areas ?? []).map((a) => (
              <li key={a.id} className="space-y-2 border border-line px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{a.nombre}</span>
                  <form action={quitarArea.bind(null, a.id)}>
                    <BotonConfirmar className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold text-red" mensaje={`¿Quitar «${a.nombre}» de los lugares reservables?`}>Quitar</BotonConfirmar>
                  </form>
                </div>
                <form key={`${a.cuota}|${a.reembolso}`} action={actualizarArea.bind(null, a.id)} className="grid grid-cols-2 items-end gap-3 sm:flex">
                  <label className="block text-sm font-semibold sm:w-32">
                    Cuota ($)
                    <input name="cuota" type="number" inputMode="decimal" min={0} step="0.01" required defaultValue={Number(a.cuota)} className={campo} />
                  </label>
                  <label className="block text-sm font-semibold sm:w-32">
                    Reembolso ($)
                    <input name="reembolso" type="number" inputMode="decimal" min={0} step="0.01" required defaultValue={Number(a.reembolso)} className={campo} />
                  </label>
                  <BotonEnvio className="col-span-2 min-h-11 border-2 border-navy px-3 text-sm font-extrabold" pendiente="Guardando…">Guardar montos</BotonEnvio>
                </form>
                <form key={`reg|${a.reglamento_id ?? ""}`} action={asignarReglamento.bind(null, a.id)} className="grid items-end gap-3 sm:flex">
                  <label className="block text-sm font-semibold sm:flex-1">
                    Reglamento que se firma al apartar
                    <select key={a.reglamento_id ?? ""} name="reglamento" defaultValue={a.reglamento_id ?? ""} className={campo}>
                      <option value="">Sin reglamento</option>
                      {(docsPublicados ?? []).map((d) => (
                        <option key={d.id} value={d.id}>{d.titulo}</option>
                      ))}
                    </select>
                  </label>
                  <BotonEnvio className="min-h-11 border-2 border-navy px-3 text-sm font-extrabold" pendiente="Guardando…">Guardar reglamento</BotonEnvio>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={agregarArea} className="grid grid-cols-2 items-end gap-3 sm:flex">
          <label className="col-span-2 block text-sm font-semibold sm:flex-1">
            Nuevo lugar
            <input name="nombre" required minLength={2} maxLength={60} placeholder="Ej. Roof garden" className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:w-28">
            Cuota ($)
            <input name="cuota" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={3200} className={campo} />
          </label>
          <label className="block text-sm font-semibold sm:w-28">
            Reembolso ($)
            <input name="reembolso" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={2000} className={campo} />
          </label>
          <BotonEnvio className={`${botonPrimario} col-span-2`} pendiente="Agregando…">Agregar</BotonEnvio>
        </form>
      </section>
      {cobroEnLinea && (
      <section className="mt-8 max-w-3xl space-y-4 border-2 border-navy bg-surface p-5">
        <h2 className="text-xl">Cobro de cuotas en línea</h2>
        <p className="text-sm text-mute">
          Los residentes pagan sus cuotas directo a <strong>las cuentas de este condominio</strong>: el dinero llega a tu cuenta de Mercado Pago, Stripe o PayPal, no a SAC Condomia. Configura una o varias; en la app del residente aparece un botón por cada una activa. Las credenciales se guardan cifradas y no se vuelven a mostrar; para cambiarlas, pega las nuevas. La transferencia con CLABE sigue disponible siempre.
        </p>
        {!cifrado && (
          <p className="border-2 border-navy bg-amber-soft p-3 text-sm font-semibold text-amber">
            El servidor aún no puede guardar credenciales (falta la llave de cifrado). Avisa a soporte de TGE.
          </p>
        )}

        {([
          ["mercadopago", "Mercado Pago"],
          ["stripe", "Stripe"],
          ["paypal", "PayPal"],
        ] as const).map(([clave, nombre]) => {
          const e = estado.get(clave);
          return (
            <details key={clave} className="border-2 border-navy" open={!e}>
              <summary className="con-flecha flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 font-extrabold">
                <span>
                  {nombre}
                  <span className="block text-sm font-semibold text-mute">
                    {e ? `Configurado · ${e.modo === "prueba" ? "pruebas" : "producción"} · ${e.activo ? "activo" : "pausado"}` : "Sin configurar"}
                  </span>
                </span>
              </summary>
              <div className="space-y-3 border-t-2 border-navy p-3">
                {clave === "mercadopago" && (
                  <p className="text-xs text-mute">
                    En mercadopago.com.mx/developers crea una aplicación «Checkout Pro» con tu cuenta. En Webhooks (evento «Pagos») registra: <code className="break-all">{URL_SITIO}/api/mercadopago/webhook?c={condominioId}</code>
                  </p>
                )}
                {clave === "stripe" && (
                  <p className="text-xs text-mute">
                    En Stripe → Developers → Webhooks, agrega <code className="break-all">{URL_SITIO}/api/stripe/webhook?c={condominioId}</code> con los eventos checkout.session.completed y checkout.session.async_payment_succeeded; de ahí sale el secreto whsec_.
                  </p>
                )}
                {clave === "paypal" && (
                  <p className="text-xs text-mute">En developer.paypal.com → Apps &amp; Credentials crea una app (Sandbox para probar, Live para cobrar). No requiere webhook.</p>
                )}
                <form action={guardarProveedor.bind(null, clave)} className="space-y-3">
                  {clave === "mercadopago" && (
                    <>
                      <label className="block text-sm font-semibold">
                        Access Token
                        <input name="access_token" type="password" autoComplete="off" required className={campoSecreto} />
                      </label>
                      <label className="block text-sm font-semibold">
                        Clave secreta del webhook (recomendada)
                        <input name="webhook_secret" type="password" autoComplete="off" className={campoSecreto} />
                      </label>
                    </>
                  )}
                  {clave === "stripe" && (
                    <>
                      <label className="block text-sm font-semibold">
                        Llave secreta (sk_test_… o sk_live_…)
                        <input name="secret_key" type="password" autoComplete="off" required className={campoSecreto} />
                      </label>
                      <label className="block text-sm font-semibold">
                        Secreto del webhook (whsec_…)
                        <input name="webhook_secret" type="password" autoComplete="off" required className={campoSecreto} />
                      </label>
                    </>
                  )}
                  {clave === "paypal" && (
                    <>
                      <label className="block text-sm font-semibold">
                        Client ID
                        <input name="client_id" type="password" autoComplete="off" required className={campoSecreto} />
                      </label>
                      <label className="block text-sm font-semibold">
                        Secret
                        <input name="secret" type="password" autoComplete="off" required className={campoSecreto} />
                      </label>
                      <label className="block text-sm font-semibold">
                        Modo
                        <select key={e?.modo ?? "prueba"} name="modo" defaultValue={e?.modo ?? "prueba"} className={campoSecreto}>
                          <option value="prueba">Pruebas (Sandbox)</option>
                          <option value="produccion">Producción (Live)</option>
                        </select>
                      </label>
                    </>
                  )}
                  <BotonEnvio className={botonPrimario} disabled={!cifrado}>
                    {e ? "Reemplazar credenciales" : "Guardar credenciales"}
                  </BotonEnvio>
                </form>
                {e && (
                  <div className="flex flex-wrap gap-2">
                    <form action={cambiarActivo.bind(null, clave, !e.activo)}>
                      <BotonEnvio className="min-h-11 border-2 border-navy px-4 font-extrabold" pendiente="Un momento…">{e.activo ? "Pausar" : "Activar"}</BotonEnvio>
                    </form>
                    <form action={quitarProveedor.bind(null, clave)}>
                      <BotonConfirmar className="min-h-11 border-2 border-navy px-4 font-extrabold text-red" mensaje="¿Eliminar las credenciales de este proveedor? Tendrás que volver a pegarlas.">Eliminar</BotonConfirmar>
                    </form>
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </section>
      )}
    </>
  );
}
