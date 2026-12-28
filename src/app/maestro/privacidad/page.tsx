import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { CONTACTO } from "@/app/(publico)/contenido";
import { FECHA_VERSION, plantillaCambioPrivacidad } from "@/lib/privacidad";
import { resumenPrivacidad, TOPE_DIARIO } from "@/lib/privacidad-envio";
import { BotonConfirmar, BotonEnvio } from "@/app/admin/componentes";
import { Aviso, botonPrimario, botonSecundario, celda, Datos, Tabla } from "@/app/admin/ui";
import { enviarAvisoPrivacidad, enviarPruebaPrivacidad } from "../privacidad-acciones";
import { FilaCorta } from "@/app/renglon";

export const metadata = { title: "Privacidad · Panel maestro" };

export default async function Privacidad({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  // El layout ya lo valida; se repite porque esta página lee con la llave de servicio.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: perfil } = await supabase.from("perfiles").select("es_superadmin").eq("id", user.id).single();
  if (!perfil?.es_superadmin) redirect("/panel");

  const r = process.env.SUPABASE_SERVICE_ROLE_KEY ? await resumenPrivacidad(adminClient()).catch(() => null) : null;
  const correo = plantillaCambioPrivacidad({ nombre: "Nombre de la persona" });

  return (
    <div className="space-y-8">
      <Aviso ok={ok} error={error} />
      <div>
        <h2 className="text-xl">Cambio del aviso de privacidad del {FECHA_VERSION}</h2>
        <p className="mt-1 max-w-3xl text-sm text-mute">
          En la aplicación, el aviso sale solo a cada cuenta hasta que la persona toca «Entendido». El correo sale únicamente cuando lo envías aquí.
        </p>
      </div>

      {!r ? (
        <p role="alert" className="border-2 border-red bg-red-soft p-4 font-semibold">
          No se pudieron leer las cuentas. Vuelve a cargar la página; si sigue igual, revisa que la tabla privacidad_avisos exista.
        </p>
      ) : (
        <>
          <Datos
            datos={[
              ["Cuentas activas", r.total.cuentas],
              ["Correos por enviar", r.pendientes],
              ["Correos enviados", r.total.enviados],
              ["Vieron el aviso", r.total.vistos],
            ]}
          />
          <Tabla columnas={["Condominio", "Cuentas", "Con correo confirmado", "Sin confirmar", "Correos enviados", "Vieron el aviso"]}>
            {r.condominios.map((c) => (
              <tr key={c.id}>
                <FilaCorta titulo={c.nombre} detalle={`${c.cuentas} cuentas`} estado={`${c.vistos} lo vieron`} />
                <td className={`${celda} font-extrabold`}>{c.nombre}</td>
                <td className={celda}>{c.cuentas}</td>
                <td className={celda}>{c.conCorreo}</td>
                <td className={celda}>{c.sinConfirmar}</td>
                <td className={celda}>{c.enviados}</td>
                <td className={celda}>{c.vistos}</td>
              </tr>
            ))}
          </Tabla>
          <p className="max-w-3xl text-sm text-mute">
            Quien está en varios condominios cuenta en cada uno, pero recibe un solo correo. A las cuentas que no han confirmado su correo no se les escribe; verán el aviso
            cuando entren. Salen hasta {TOPE_DIARIO} por día, para dejar libres los correos de cuentas nuevas y contraseñas. El día empieza a las 6:00 p. m.
          </p>
          <div className="flex flex-wrap gap-3">
            <form action={enviarPruebaPrivacidad}>
              <BotonEnvio className={botonSecundario} pendiente="Enviando…">
                Enviarme una prueba
              </BotonEnvio>
            </form>
            {r.disponiblesHoy > 0 && (
              <form action={enviarAvisoPrivacidad}>
                <BotonConfirmar mensaje={`Se enviará el correo a ${r.disponiblesHoy} personas. No se puede deshacer. ¿Lo envío?`} className={botonPrimario}>
                  Enviar a {r.disponiblesHoy} personas
                </BotonConfirmar>
              </form>
            )}
            {r.pendientes > 0 && r.disponiblesHoy === 0 && <p className="self-center text-sm font-semibold">Ya salieron los de hoy. Los {r.pendientes} que faltan se pueden enviar después de las 6:00 p. m.</p>}
          </div>
        </>
      )}

      <section className="space-y-2">
        <h3 className="text-lg">Así llega el correo</h3>
        <p className="text-sm">
          <strong>Asunto:</strong> {correo.asunto}
          <br />
          <strong>Las respuestas llegan a:</strong> {CONTACTO.correo}
        </p>
        <iframe title="Vista previa del correo" sandbox="" srcDoc={`<body style="margin:16px;background:#fff">${correo.html}</body>`} className="h-[640px] w-full max-w-[600px] border-2 border-navy bg-white" />
      </section>
    </div>
  );
}
