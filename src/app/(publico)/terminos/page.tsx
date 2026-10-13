import Link from "next/link";
import { CONTACTO } from "../contenido";

export const metadata = { title: "Términos y condiciones · SAC Condomia" };

const ULTIMA_ACTUALIZACION = "11 de octubre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-2xl">{titulo}</h2>
      {children}
    </section>
  );
}

export default function Terminos() {
  return (
    <main className="suave mx-auto w-full max-w-3xl space-y-8 px-6 py-12 pr-20 leading-relaxed">
      <Link href="/" className="text-sm underline">
        ← Inicio
      </Link>
      <div>
        <h1 className="text-4xl">Términos y condiciones del servicio</h1>
        <p className="mt-2 text-sm text-mute">SAC Condomia · Última actualización: {ULTIMA_ACTUALIZACION}</p>
      </div>

      <p role="note" className="border-2 border-navy bg-amber-soft p-4 text-sm font-semibold text-amber">
        Borrador pendiente de revisión legal. Antes de publicarlo como definitivo, un asesor legal debe completar la razón
        social, el domicilio, la jurisdicción y revisar las limitaciones de responsabilidad y las condiciones de cobro.
      </p>

      <Seccion titulo="1. Quiénes somos y qué es el servicio">
        <p>
          SAC Condomia (Sistema de Administración de Condominios) es una plataforma web y móvil, por suscripción mensual, para administradoras y condominios en
          México. Permite gestionar visitas, paquetería, incidencias, rondas de vigilancia, comunicados, encuestas,
          reservaciones, cobranza y usuarios. La presta TGE Consulting (razón social y domicilio por confirmar), en
          adelante «TGE». Contacto:{" "}
          <a className="underline" href={`mailto:${CONTACTO.correo}`}>
            {CONTACTO.correo}
          </a>
          .
        </p>
      </Seccion>

      <Seccion titulo="2. Quién puede usarla y cómo se obtiene una cuenta">
        <p>
          El servicio se contrata por condominio o administradora. Las cuentas se crean por invitación: un administrador
          genera un código de un solo uso, ligado a un condominio, una unidad y un rol (administrador, vigilante,
          residente, comité o proveedor), que vale 7 días. Cada persona es responsable de mantener en secreto su
          contraseña y de la actividad realizada con su cuenta. Debes tener capacidad legal para obligarte; los menores
          de edad no deben crear cuentas.
        </p>
      </Seccion>

      <Seccion titulo="3. Uso aceptable">
        <ul className="list-disc space-y-1 pl-6">
          <li>Usar la plataforma solo para la administración y operación del condominio al que perteneces.</li>
          <li>No intentar ver datos de otros condominios, ni eludir los permisos de tu rol.</li>
          <li>No subir contenido ilícito, ofensivo, que vulnere derechos de terceros o que contenga datos que no tengas derecho a tratar.</li>
          <li>No interferir con el funcionamiento del servicio, ni automatizar su uso de forma abusiva.</li>
          <li>Los administradores y vigilantes son responsables de la información de visitas, paquetes y residentes que capturan, y de informar a esas personas conforme al aviso de privacidad.</li>
        </ul>
      </Seccion>

      <Seccion titulo="4. Planes, precios y pagos">
        <p>
          Los planes y precios vigentes se publican en la página principal y pueden cambiar con aviso previo. Los precios
          se expresan en pesos mexicanos y, salvo que se indique lo contrario, no incluyen IVA. La forma de facturación,
          el periodo de prueba, las renovaciones y las cancelaciones se acordarán con cada cliente (por definir).
        </p>
        <p>
          Las cuotas de mantenimiento que cobra un condominio a sus residentes son una relación entre el condominio y el
          residente; TGE solo provee la herramienta para registrarlas. Cuando esté disponible el pago en línea, el cobro lo
          procesa un tercero (Mercado Pago) bajo sus propios términos, y TGE no almacena datos de tarjetas.
        </p>
      </Seccion>

      <Seccion titulo="5. Datos y privacidad">
        <p>
          El tratamiento de datos personales se rige por el{" "}
          <Link href="/privacidad" className="underline">
            aviso de privacidad
          </Link>
          . Los datos de cada condominio pertenecen a ese condominio; TGE los trata para prestar el servicio. Al terminar
          el contrato, el administrador puede solicitar la entrega de su información en un formato razonable dentro de un
          plazo por definir, tras el cual se eliminará conforme a los plazos de conservación.
        </p>
      </Seccion>

      <Seccion titulo="6. Disponibilidad y soporte">
        <p>
          TGE procura mantener el servicio disponible, pero no garantiza que funcione sin interrupciones ni sin errores.
          Pueden realizarse mantenimientos y mejoras. El soporte se ofrece por los medios indicados en este sitio, en el
          horario que se acuerde con cada cliente. Los niveles de servicio específicos, de existir, se pactarán por escrito.
        </p>
      </Seccion>

      <Seccion titulo="7. Alcance y limitación de responsabilidad">
        <p>
          SAC Condomia es una herramienta de gestión y registro. No sustituye la vigilancia física, los protocolos de
          seguridad, la atención de emergencias ni el criterio de las personas que operan el condominio. La alerta SOS y
          las notificaciones son un apoyo y no constituyen un servicio de emergencia. En la medida que lo permita la ley,
          TGE no será responsable por daños indirectos, pérdida de ingresos, ni por hechos derivados del uso indebido de la
          plataforma o de la información capturada por los usuarios. El límite de responsabilidad económica se definirá
          en el contrato con cada cliente (por definir).
        </p>
      </Seccion>

      <Seccion titulo="8. Propiedad intelectual">
        <p>
          La plataforma, su diseño, marca y logotipo son propiedad de TGE o de sus licenciantes. Se otorga a los clientes
          una licencia limitada, no exclusiva e intransferible para usarla mientras esté vigente su suscripción. Las
          fotografías de la página principal provienen de Unsplash y se usan conforme a su licencia.
        </p>
      </Seccion>

      <Seccion titulo="9. Suspensión y terminación">
        <p>
          TGE puede suspender un condominio o una cuenta por falta de pago, por incumplimiento de estos términos o por
          razones de seguridad. El cliente puede cancelar según lo pactado. Al suspender un condominio, sus usuarios dejan
          de poder acceder hasta que se reactive.
        </p>
      </Seccion>

      <Seccion titulo="10. Cambios a estos términos">
        <p>
          TGE puede actualizar estos términos; la versión vigente es la publicada en esta página, con su fecha. Si el
          cambio es sustancial, se avisará a los administradores por correo con anticipación razonable.
        </p>
      </Seccion>

      <Seccion titulo="11. Ley aplicable y jurisdicción">
        <p>
          Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Para su interpretación y cumplimiento, las
          partes se someten a los tribunales competentes de (ciudad y estado por definir), renunciando a cualquier otro
          fuero que pudiera corresponderles. Los consumidores conservan los derechos que les otorga la Ley Federal de
          Protección al Consumidor.
        </p>
      </Seccion>
    </main>
  );
}
