import Link from "next/link";
import { contextoRol } from "@/lib/contexto";
import { Tarjeta } from "../../residente/tarjeta";
import { marcarLeidas } from "../../residente/push-acciones";
import { BotonEnvio } from "@/app/admin/componentes";
import { PushBoton } from "../../residente/push-boton";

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
      <Link href="/proveedor" className="inline-flex min-h-11 items-center text-sm font-semibold underline">
        ← Inicio
      </Link>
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
            <ul className="space-y-3">
              {(data ?? []).map((n) => (
                <li key={n.id} className={`border-b border-line pb-3 text-sm ${n.leida_en ? "" : "font-semibold"}`}>
                  <p className="font-extrabold">
                    {!n.leida_en && <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-orange" />}
                    {!n.leida_en && <span className="sr-only">Sin leer: </span>}
                    {n.titulo}
                  </p>
                  {n.cuerpo && <p className="break-words">{n.cuerpo}</p>}
                  <p className="text-xs text-mute">{new Date(n.creado_en).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</p>
                  {n.url && (
                    <Link href={n.url} className="inline-flex min-h-11 items-center text-sm underline">
                      Abrir
                    </Link>
                  )}
                </li>
              ))}
            </ul>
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
