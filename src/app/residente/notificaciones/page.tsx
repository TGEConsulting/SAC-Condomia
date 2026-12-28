import { BotonEnvio } from "@/app/admin/componentes";
import { descargaAndroid } from "@/lib/app-android";
import { contextoRol } from "@/lib/contexto";
import { Tarjeta } from "../tarjeta";
import { marcarLeidas } from "../push-acciones";
import { PushBoton } from "../push-boton";
import { Regreso } from "../regreso";
import { ListaNotificaciones } from "@/app/lista-notificaciones";
import { EnlaceDescarga } from "../app/aviso-descarga";

export const metadata = { title: "Notificaciones · Residente" };

export default async function Notificaciones() {
  const { supabase, user, unidad, condominio } = await contextoRol(["residente"]);
  const [{ data }, descarga] = await Promise.all([
    supabase
      .from("notificaciones")
      .select("id, titulo, cuerpo, url, leida_en, creado_en")
      .eq("user_id", user.id)
      .order("creado_en", { ascending: false })
      .limit(50),
    descargaAndroid(supabase, user.id, condominio.modulos),
  ]);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <>
      <Regreso href="/residente">Inicio</Regreso>
      <h1 className="sr-only">Notificaciones</h1>
      <Tarjeta titulo="Avisos en tu teléfono">
        <PushBoton />
        {descarga && unidad && <EnlaceDescarga />}
      </Tarjeta>
      <Tarjeta titulo="Notificaciones">
        {(data ?? []).length === 0 ? (
          <p className="text-mute">Aún no tienes notificaciones.</p>
        ) : (
          <>
            {sinLeer > 0 && (
              <form action={marcarLeidas} className="mb-3">
                <BotonEnvio className="min-h-11 w-full rounded-lg border border-mute bg-surface font-extrabold" pendiente="Marcando…">Marcar todas como leídas ({sinLeer})</BotonEnvio>
              </form>
            )}
            <ListaNotificaciones avisos={data ?? []} className="-mx-4 rounded-none border-x-0 sm:-mx-5" />
          </>
        )}
      </Tarjeta>
    </>
  );
}
