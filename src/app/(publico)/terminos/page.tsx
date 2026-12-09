import Link from "next/link";
import { CONTACTO, DATOS_LEGALES } from "../contenido";

export const metadata = { title: "Términos y condiciones | Condomia", alternates: { canonical: "/terminos" } };

const ULTIMA_ACTUALIZACION = "10 de noviembre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-2xl">{titulo}</h2>
      {children}
    </section>
  );
}

export default function Terminos() {
  const { razonSocial, domicilio, jurisdiccion } = DATOS_LEGALES;
  return (
    <main className="suave mx-auto w-full max-w-3xl space-y-8 px-6 py-12 pr-20 leading-relaxed">
      <Link href="/" className="text-sm underline">
        ← Inicio
      </Link>
      <div>
        <h1 className="text-4xl">Términos y condiciones del servicio</h1>
        <p className="mt-2 text-sm text-mute">SAC Condomia · Última actualización: {ULTIMA_ACTUALIZACION}</p>
      </div>

      <Seccion titulo="1. Quiénes somos y qué es el servicio">
        <p>
          SAC Condomia (Sistema de Administración de Condominios) es una plataforma web y móvil, por suscripción mensual,
          para administradoras y condominios en México. Permite gestionar visitas, paquetería, incidencias, rondas de
          vigilancia, comunicados, encuestas, reservaciones, asambleas, documentos, mantenimiento, gastos, finanzas,
          cobranza, estados de cuenta, avisos y notificaciones, y usuarios. La presta {razonSocial}, con domicilio en {domicilio}, quien opera bajo el nombre comercial «TGE Consulting» (en adelante «TGE»). Contacto:{" "}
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
          residente, comité, contador o proveedor), que vale 7 días. Cada persona es responsable de mantener en secreto su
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
          <li>En las encuestas, responder con veracidad y solo por tu unidad; el condominio puede limitar el número de respuestas por unidad y descartar las duplicadas o abusivas.</li>
          <li>Los administradores y vigilantes son responsables de la información de visitas, paquetes y residentes que capturan, y de informar a esas personas conforme al aviso de privacidad.</li>
        </ul>
      </Seccion>

      <Seccion titulo="4. Planes, precios y pagos">
        <p>
          Los planes (Básico, Esencial, Pro, Premium y Empresarial a la medida) y sus precios vigentes se publican en la
          página principal y pueden cambiar con aviso previo. Cada plan incluye ciertos módulos; TGE puede activar o
          desactivar módulos de un condominio conforme a su plan contratado. Los precios se expresan en pesos mexicanos y,
          salvo que se indique lo contrario, no incluyen IVA. El servicio se factura por mensualidad y se paga por
          transferencia bancaria; el periodo de prueba, las renovaciones y las cancelaciones se acuerdan por escrito con
          cada cliente.
        </p>
        <p>
          Las cuotas de mantenimiento que cobra un condominio a sus residentes son una relación entre el condominio y el
          residente, y se pagan únicamente por transferencia bancaria a la cuenta del condominio. TGE solo provee la
          herramienta para registrarlas, conciliarlas y avisar los pagos. La plataforma no procesa pagos en línea ni
          almacena datos de tarjetas.
        </p>
      </Seccion>

      <Seccion titulo="5. Datos y privacidad">
        <p>
          El tratamiento de datos personales se rige por el{" "}
          <Link href="/privacidad" className="underline">
            aviso de privacidad
          </Link>
          . Los datos de cada condominio pertenecen a ese condominio; TGE los trata para prestar el servicio. Al terminar
          el contrato, el administrador puede solicitar la entrega de su información en un formato razonable dentro de los
          30 días naturales siguientes a su solicitud, tras lo cual se eliminará conforme a los plazos de conservación.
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
          las notificaciones, incluidas las que llegan al teléfono, son un apoyo y no constituyen un servicio de
          emergencia; su entrega depende de servicios de terceros y del dispositivo. En la medida que lo permita la ley,
          TGE no será responsable por daños indirectos, pérdida de ingresos, ni por hechos derivados del uso indebido de la
          plataforma o de la información capturada por los usuarios. La responsabilidad económica total de TGE frente a un
          cliente se limita, en la medida que lo permita la ley, al importe de las mensualidades pagadas por ese cliente en
          los tres meses anteriores al hecho que dio origen a la reclamación.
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
          partes se someten a los tribunales competentes de {jurisdiccion}, renunciando a cualquier otro
          fuero que pudiera corresponderles. Los consumidores conservan los derechos que les otorga la Ley Federal de
          Protección al Consumidor.
        </p>
      </Seccion>
    </main>
  );
}
