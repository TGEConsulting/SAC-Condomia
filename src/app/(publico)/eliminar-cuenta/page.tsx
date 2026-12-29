import { cookies } from "next/headers";
import Link from "next/link";
import { BotonEnvio } from "@/app/admin/componentes";
import { createClient } from "@/lib/supabase/server";
import { CONTACTO } from "../contenido";
import { pedirEliminarCuenta } from "./acciones";
import { BAJA_PEDIDA } from "./pedida";

export const metadata = { title: "Eliminar tu cuenta | Condomia", alternates: { canonical: "/eliminar-cuenta" } };

const ERRORES: Record<string, string> = {
  marca: "Marca la casilla para confirmar que quieres eliminar tu cuenta.",
  envio: `No se pudo enviar tu solicitud. Intenta de nuevo o escríbenos a ${CONTACTO.correo}.`,
};
const ASUNTO = "Eliminar mi cuenta de SAC Condomia";
const CARTA = "Quiero que eliminen mi cuenta de SAC Condomia.\n\nNombre:\nCondominio y casa:\n";

/** La abre cualquiera, también sin la app ni sesión: Google Play pide una página así. */
export default async function EliminarCuenta({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const pedida = !!user && (await cookies()).get(BAJA_PEDIDA)?.value === user.id;
  return (
    <main className="suave mx-auto w-full max-w-3xl space-y-8 px-6 py-12 pr-20 leading-relaxed">
      <Link href={user ? "/panel" : "/"} className="inline-flex min-h-11 items-center text-sm underline">
        ← {user ? "Volver" : "Inicio"}
      </Link>
      <div>
        <h1 className="text-4xl">Eliminar tu cuenta</h1>
        <p className="mt-2 text-sm text-mute">SAC Condomia, la app Condomia de TGE Consulting</p>
      </div>

      <section className="space-y-3" aria-labelledby="pedirlo">
        <h2 id="pedirlo" className="text-2xl">Cómo pedirlo</h2>
        {pedida ? (
          <p role="status" className="border-2 border-navy bg-green-soft p-4 font-semibold">
            Recibimos tu solicitud. Te contestaremos a {user.email} en un máximo de 20 días hábiles. Mientras tanto tu cuenta sigue funcionando.
          </p>
        ) : user ? (
          <form action={pedirEliminarCuenta} className="space-y-4 border-2 border-navy bg-surface p-4">
            <p>
              Vas a pedir que eliminemos la cuenta <strong className="break-all">{user.email}</strong>.
            </p>
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" name="seguro" value="si" required className="size-5 shrink-0" />
              Entiendo que voy a perder el acceso y que no se puede deshacer.
            </label>
            {error && ERRORES[error] && (
              <p role="alert" className="bg-red-soft p-3 text-sm font-semibold text-red">
                {ERRORES[error]}
              </p>
            )}
            <BotonEnvio className="min-h-11 w-full border-2 border-red bg-surface px-4 py-2.5 font-extrabold text-red" pendiente="Enviando…">
              Pedir que eliminen mi cuenta
            </BotonEnvio>
          </form>
        ) : (
          <>
            <p>
              <Link href="/login" className="font-semibold underline">Inicia sesión</Link>, entra a <strong>Cuenta</strong> y toca <strong>Eliminar mi cuenta</strong>.
            </p>
            <p>
              Si ya no puedes entrar, escribe desde el correo de tu cuenta a{" "}
              <a className="break-all font-semibold underline" href={`mailto:${CONTACTO.correo}?subject=${encodeURIComponent(ASUNTO)}&body=${encodeURIComponent(CARTA)}`}>
                {CONTACTO.correo}
              </a>{" "}
              con tu nombre, tu condominio y tu casa.
            </p>
          </>
        )}
        <p>Te contestamos en un máximo de 20 días hábiles. Quitar la app de tu celular no elimina tu cuenta.</p>
      </section>

      <section className="space-y-2" aria-labelledby="se-elimina">
        <h2 id="se-elimina" className="text-2xl">Qué se elimina</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Tu acceso, y el nombre y el correo de tu cuenta.</li>
          <li>Tu relación con cada condominio y cada casa dentro de Condomia.</li>
          <li>Los celulares y navegadores registrados para tus avisos, y el historial de avisos.</li>
          <li>Tus anuncios del Mercado vecinal.</li>
        </ul>
      </section>

      <section className="space-y-2" aria-labelledby="se-conserva">
        <h2 id="se-conserva" className="text-2xl">Qué se conserva y por cuánto tiempo</h2>
        <p>Son registros del condominio. Se quedan solo por estos plazos y después se eliminan o se anonimizan:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Cuotas, pagos y estados de cuenta de la casa: 5 años, por obligaciones contables.</li>
          <li>Visitas, paquetes, y llamadas y mensajes con la caseta, con sus fotografías: 90 días.</li>
          <li>Respuestas de encuestas y bitácora de cambios: 24 meses.</li>
          <li>Actas de asambleas: hasta que el condominio las requiera.</li>
        </ul>
        <p>
          El directorio de la casa lo captura la administración de tu condominio. Para corregirlo o quitar tus datos de ahí, pídeselo a ella o
          escríbenos.
        </p>
        <p>
          Las estadísticas de uso, si tu condominio las tiene encendidas, se guardan 12 meses. No llevan tu nombre, tu casa ni tu cuenta:
          como no sabemos cuáles son tuyas, no podemos borrarlas por separado.
        </p>
        <p>
          Más detalles en el <Link href="/privacidad" className="font-semibold underline">aviso de privacidad</Link>.
        </p>
      </section>
    </main>
  );
}
