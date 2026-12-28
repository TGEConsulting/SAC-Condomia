import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { Tarjeta } from "../tarjeta";
import { Regreso } from "../regreso";

export const metadata = { title: "Estados del banco · Residente" };

const regreso = <Regreso href="/residente/perfil">Cuenta</Regreso>;

export default async function EstadosBancarios() {
  const { supabase, user, condominioId, unidad, condominio } = await contextoRol(["residente"]);
  const { data: contactoFila } = unidad ? await supabase.rpc("mi_contacto", { p_condominio: condominioId, p_unidad: unidad }) : { data: null };
  if (((contactoFila ?? []) as { tipo: string }[])[0]?.tipo !== "propietario") {
    return (
      <>
        {regreso}
        <Tarjeta titulo="Estados de cuenta del banco" principal>
          <p className="text-sm">Los estados de cuenta del banco son solo para los propietarios de la unidad.</p>
        </Tarjeta>
      </>
    );
  }
  const { data: aviso } = await supabase.from("avisos_condominio").select("id").eq("condominio_id", condominioId).eq("vigente", true).maybeSingle();
  const { data: firma } = aviso
    ? await supabase.from("firmas_aviso").select("id").eq("aviso_id", aviso.id).eq("user_id", user.id).eq("unidad", unidad ?? "").maybeSingle()
    : { data: null };

  if (!aviso || !firma) {
    return (
      <>
      {regreso}
      <Tarjeta titulo="Estados de cuenta del banco" principal>
        <p className="text-sm">
          Para recibir y consultar el estado de cuenta bancario de {condominio.nombre} necesitas firmar primero el aviso de privacidad.
        </p>
        {aviso && (
          <Link href="/residente/aviso" className="mt-3 flex min-h-11 items-center justify-center rounded-lg border border-navy bg-green font-extrabold text-tinta-fija">
            Leer y firmar el aviso
          </Link>
        )}
      </Tarjeta>
      </>
    );
  }

  const [{ data }, { data: vencidas }] = await Promise.all([
    supabase.from("estados_bancarios").select("id, titulo, periodo, ruta, creado_en").eq("condominio_id", condominioId).order("periodo", { ascending: false }),
    supabase.from("cuotas").select("id").eq("condominio_id", condominioId).eq("unidad", unidad ?? "").in("estado", ["pendiente", "vencida"]).neq("tipo", "fondo_reserva").lt("vence", hoyISO()).lt("periodo", `${hoyISO().slice(0, 7)}-01`).limit(1),
  ]);
  const estados = data ?? [];
  const enlaces = new Map<string, string>();
  for (const e of estados) {
    const { data: u } = await supabase.storage.from("estados_bancarios").createSignedUrl(e.ruta, 600);
    if (u?.signedUrl) enlaces.set(e.id, u.signedUrl);
  }

  return (
    <>
    {regreso}
    <Tarjeta titulo="Estados de cuenta del banco" principal>
      {estados.length === 0 ? (
        <p className="text-sm text-mute">
          {vencidas?.length
            ? "Tienes cuotas vencidas: el acceso a los estados de cuenta se reanuda en cuanto las regularices."
            : "Aún no hay estados de cuenta publicados. Los recibirás por correo cuando la administración los suba."}
        </p>
      ) : (
        <ul className="space-y-3">
          {estados.map((e) => (
            <li key={e.id} className="border-b border-line pb-3">
              {enlaces.get(e.id) ? (
                <a href={enlaces.get(e.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-extrabold underline">
                  {e.titulo}
                </a>
              ) : (
                <span className="font-extrabold">{e.titulo} <span className="font-normal text-mute">(no disponible por ahora)</span></span>
              )}
              <p className="text-sm text-mute">Publicado el {fechaCorta(e.creado_en)}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-mute">Pueden contener datos de otros condóminos y proveedores: úsalos solo para transparencia, como indica el aviso que firmaste.</p>
    </Tarjeta>
    </>
  );
}
