import { Enlace as Link } from "@/app/enlace";
import { contextoRol } from "@/lib/contexto";
import { cerrarSesion } from "@/app/acciones";
import { Tarjeta } from "../../residente/tarjeta";
import { marcarLeidas } from "../../residente/push-acciones";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Regreso } from "../regreso";
import { PushBoton } from "../../residente/push-boton";
import { ListaNotificaciones } from "@/app/lista-notificaciones";

export const metadata = { title: "Notificaciones y cuenta · Vigilancia" };

export default async function Notificaciones() {
  const { supabase, user } = await contextoRol(["vigilante"]);
  const { data } = await supabase
    .from("notificaciones")
    .select("id, titulo, cuerpo, url, leida_en, creado_en")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(50);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <>
      <Regreso />
      <h1 className="sr-only">Notificaciones y cuenta</h1>
      <Tarjeta titulo="Notificaciones">
        {(data ?? []).length === 0 ? (
          <p className="text-mute">Aún no tienes notificaciones.</p>
        ) : (
          <>
            <ListaNotificaciones avisos={data ?? []} className="-mx-4 rounded-none border-x-0 sm:-mx-5" />
            {sinLeer > 0 && (
              <form action={marcarLeidas} className="mt-3">
                <BotonEnvio className="min-h-11 w-full border-2 border-navy bg-surface font-extrabold">Marcar todas como leídas</BotonEnvio>
              </form>
            )}
          </>
        )}
      </Tarjeta>
      <Tarjeta titulo="Cuenta">
        <div className="space-y-2">
          <Link href="/vigilante/cuenta" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface px-3 text-center text-sm font-extrabold">
            Mi cuenta, privacidad y términos
          </Link>
          <Link href="/seleccionar-condominio?cambiar=1" className="flex min-h-11 items-center justify-center border-2 border-navy bg-surface px-3 text-center text-sm font-extrabold">
            Cambiar de rol o usar un código de invitación
          </Link>
          <form action={cerrarSesion} className="pt-3">
            <BotonConfirmar mensaje="¿Cerrar la sesión de vigilancia en este teléfono?" className="min-h-11 w-full touch-manipulation border-2 border-navy bg-surface text-sm font-extrabold">Cerrar sesión</BotonConfirmar>
          </form>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Avisos en tu teléfono">
        <PushBoton />
      </Tarjeta>
    </>
  );
}
