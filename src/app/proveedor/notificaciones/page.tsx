import { contextoRol } from "@/lib/contexto";
import { Tarjeta } from "../../residente/tarjeta";
import { marcarLeidas } from "../../residente/push-acciones";
import { BotonEnvio } from "@/app/admin/componentes";
import { PushBoton } from "../../residente/push-boton";
import { ListaNotificaciones } from "@/app/lista-notificaciones";

export const metadata = { title: "Notificaciones · Proveedor" };

export default async function Notificaciones() {
  const { supabase, user } = await contextoRol(["proveedor"]);
  const { data } = await supabase
    .from("notificaciones")
    .select("id, titulo, cuerpo, url, leida_en, creado_en")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(50);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <>
      <h1 className="sr-only">Notificaciones</h1>
      {/* La tarjeta se oculta mientras el botón no tenga nada que mostrar (teléfono sin avisos, o app sin instalar en iPhone). */}
      <div className="[&:not(:has(section>div))]:hidden">
        <Tarjeta titulo="Avisos en tu teléfono">
          <PushBoton />
        </Tarjeta>
      </div>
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
    </>
  );
}
