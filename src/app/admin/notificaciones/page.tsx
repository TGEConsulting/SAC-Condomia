import { contextoAdmin } from "@/lib/contexto";
import { PushBoton } from "../../residente/push-boton";
import { marcarLeidas } from "../../residente/push-acciones";
import { Titulo, botonSecundario } from "../ui";
import { ListaNotificaciones } from "@/app/lista-notificaciones";

export const metadata = { title: "Notificaciones · Administración" };

export default async function Notificaciones() {
  const { supabase, user } = await contextoAdmin();
  const { data } = await supabase
    .from("notificaciones")
    .select("id, titulo, cuerpo, url, leida_en, creado_en")
    .eq("user_id", user.id)
    .order("creado_en", { ascending: false })
    .limit(50);
  const sinLeer = (data ?? []).filter((n) => !n.leida_en).length;

  return (
    <div className="max-w-2xl space-y-4">
      <Titulo>Notificaciones</Titulo>
      <section className="border-2 border-navy bg-surface p-4">
        <h2 className="mb-2 text-lg font-extrabold">Avisos en tu teléfono</h2>
        <PushBoton />
      </section>
      <section className="border-2 border-navy bg-surface p-4">
        {(data ?? []).length === 0 ? (
          <p className="text-mute">Aún no tienes notificaciones.</p>
        ) : (
          <>
            <ListaNotificaciones avisos={data ?? []} className="-mx-4 rounded-none border-x-0" />
            {sinLeer > 0 && (
              <form action={marcarLeidas} className="mt-3">
                <button className={`${botonSecundario} w-full`}>Marcar todas como leídas</button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
