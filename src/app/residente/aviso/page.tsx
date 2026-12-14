import { contextoRol } from "@/lib/contexto";
import { fechaHora } from "@/lib/fechas";
import { AvisoTexto } from "@/app/aviso-texto";
import { BotonEnvio } from "@/app/admin/componentes";
import { Tarjeta } from "../tarjeta";
import { firmarAviso } from "../aviso-firma-acciones";
import { FirmaCanvas } from "./firma-canvas";
import { Regreso } from "../regreso";

export const metadata = { title: "Aviso de privacidad · Residente" };

export default async function AvisoDelCondominio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  const { data: aviso } = await supabase.from("avisos_condominio").select("id, titulo, contenido, archivo_url").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle();
  if (!aviso) {
    return (
      <>
        <Regreso href="/residente/perfil">Cuenta</Regreso>
        <Tarjeta titulo="Aviso de privacidad" principal>
          <p className="text-mute">{condominio.nombre} aún no ha publicado un aviso para firmar.</p>
        </Tarjeta>
      </>
    );
  }
  const [{ data: firma }, { data: perfil }, { data: contacto }] = await Promise.all([
    supabase.from("firmas_aviso").select("firmado_en").eq("aviso_id", aviso.id).eq("user_id", user.id).eq("unidad", unidad ?? "").maybeSingle(),
    supabase.from("perfiles").select("nombre").eq("id", user.id).single(),
    unidad ? supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }) : Promise.resolve({ data: null }),
  ]);
  const c = ((contacto ?? []) as { telefono: string | null; celular: string | null }[])[0];

  return (
    <>
      <Regreso href="/residente/perfil">Cuenta</Regreso>
      <h1 className="sr-only">Aviso de privacidad</h1>
      {ok && <p role="status" className="rounded-lg bg-green-soft p-3 text-sm font-semibold">{ok}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">{error}</p>}

      {firma ? (
        <Tarjeta titulo="Aviso firmado">
          <p className="text-sm">
            Firmaste este aviso el <strong>{fechaHora(firma.firmado_en)}</strong>. No necesitas volver a firmarlo.
          </p>
        </Tarjeta>
      ) : (
        <Tarjeta titulo="Firma el aviso">
          <p className="mb-3 text-sm text-mute">
            Lee el aviso de {condominio.nombre} y fírmalo. Con tu firma recibirás cada mes por correo el estado de cuenta del banco y podrás consultar los anteriores.
          </p>
          <form action={firmarAviso} className="space-y-3 text-sm">
            <input type="hidden" name="aviso" value={aviso.id} />
            <div className="grid grid-cols-2 gap-3">
              <p>
                <span className="block text-xs font-semibold text-mute">Nombre</span>
                {perfil?.nombre}
              </p>
              <p>
                <span className="block text-xs font-semibold text-mute">Unidad</span>
                {unidad}
              </p>
              <p className="col-span-2 break-all">
                <span className="block text-xs font-semibold text-mute">Correo registrado</span>
                {user.email}
              </p>
            </div>
            <label className="block font-semibold">
              Teléfono de contacto
              <input name="telefono" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} defaultValue={c?.celular ?? c?.telefono ?? ""} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
            </label>
            <div>
              <p className="mb-1 font-semibold">Tu firma</p>
              <FirmaCanvas />
            </div>
            <label className="flex items-start gap-3 font-semibold">
              <input type="checkbox" name="acepto" required className="mt-0.5 size-5 shrink-0 accent-green" />
              Declaro que leí y entendí este aviso, otorgo mi consentimiento y autorizo la entrega de mi estado de cuenta mensual exclusivamente a mi persona.
            </label>
            <BotonEnvio className="min-h-11 w-full rounded-lg border border-navy bg-green font-extrabold text-tinta-fija" pendiente="Firmando…">
              Firmar aviso
            </BotonEnvio>
          </form>
        </Tarjeta>
      )}

      <Tarjeta titulo={aviso.titulo}>
        <AvisoTexto contenido={aviso.contenido} />
        {aviso.archivo_url && (
          <a href={aviso.archivo_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline">
            Descargar el aviso en PDF
          </a>
        )}
      </Tarjeta>
    </>
  );
}
