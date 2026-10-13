import Link from "next/link";
import { CONTACTO } from "../contenido";

export const metadata = { title: "Aviso de privacidad · SAC Condomia" };

const ULTIMA_ACTUALIZACION = "10 de octubre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-2xl">{titulo}</h2>
      {children}
    </section>
  );
}

export default function Privacidad() {
  return (
    <main className="suave mx-auto w-full max-w-3xl space-y-8 px-6 py-12 pr-20 leading-relaxed">
      <Link href="/" className="text-sm underline">
        ← Inicio
      </Link>
      <div>
        <h1 className="text-4xl">Aviso de privacidad integral</h1>
        <p className="mt-2 text-sm text-mute">SAC Condomia · Última actualización: {ULTIMA_ACTUALIZACION}</p>
      </div>

      <p role="note" className="border-2 border-navy bg-amber-soft p-4 text-sm font-semibold text-amber">
        Texto elaborado conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares
        (LFPDPPP). Antes de operar con datos reales, un asesor legal debe revisarlo y completar el domicilio y la razón
        social del responsable, y confirmar los plazos de conservación marcados como propuesta.
      </p>

      <Seccion titulo="1. Responsable">
        <p>
          TGE Consulting (razón social y domicilio por confirmar), en adelante «TGE», es responsable del tratamiento de
          tus datos personales a través de la plataforma SAC Condomia. Para cualquier asunto de privacidad escribe a{" "}
          <a className="underline" href={`mailto:${CONTACTO.correo}`}>
            {CONTACTO.correo}
          </a>{" "}
          o por WhatsApp al {CONTACTO.whatsappVisible}.
        </p>
      </Seccion>

      <Seccion titulo="2. Datos personales que recabamos">
        <ul className="list-disc space-y-1 pl-6">
          <li>Identificación y contacto: nombre, correo electrónico y, en su caso, teléfono.</li>
          <li>Relación con el condominio: condominio, unidad, rol (administrador, vigilante, residente, comité o proveedor).</li>
          <li>
            Operación del condominio: registro de visitas (nombre del visitante, vehículo, horarios), paquetería,
            incidencias reportadas, reservaciones, cuotas y pagos, comunicados leídos, votos de encuestas y rondas de
            vigilancia.
          </li>
          <li>Datos de quienes solicitan una demostración: nombre, correo, nombre del condominio y número de unidades.</li>
          <li>Datos técnicos mínimos de sesión necesarios para mantener tu cuenta iniciada.</li>
        </ul>
        <p>No recabamos datos personales sensibles ni datos financieros como números de tarjeta o cuentas bancarias.</p>
      </Seccion>

      <Seccion titulo="3. Finalidades">
        <p>
          <strong>Necesarias para el servicio:</strong> crear y administrar tu cuenta e inscripción; controlar accesos y
          visitas; gestionar paquetería, incidencias, reservaciones, comunicados y cobranza; generar bitácoras de
          seguridad; dar soporte; y responder solicitudes de demostración.
        </p>
        <p>
          <strong>Adicionales:</strong> enviarte información sobre mejoras o nuevos servicios de SAC Condomia. Si no
          deseas este tratamiento, escríbenos al correo indicado y lo dejaremos de hacer sin que ello afecte el servicio.
        </p>
      </Seccion>

      <Seccion titulo="4. Quién ve tus datos">
        <p>
          Dentro de cada condominio, tus datos solo son visibles para las personas que su rol necesita: por ejemplo, la
          administración ve las inscripciones y la cobranza de su condominio, y el residente ve únicamente lo suyo.
          Ningún condominio puede ver los datos de otro. El personal de TGE puede acceder para dar soporte y administrar
          la plataforma.
        </p>
      </Seccion>

      <Seccion titulo="5. Proveedores y transferencias">
        <p>
          Para operar la plataforma utilizamos proveedores de infraestructura en la nube (alojamiento de la aplicación y
          base de datos), que tratan los datos por cuenta de TGE y bajo sus instrucciones. Los servidores pueden estar
          fuera de México. No vendemos ni cedemos tus datos a terceros para fines comerciales. Solo los comunicaremos sin
          tu consentimiento cuando lo exija una autoridad competente.
        </p>
      </Seccion>

      <Seccion titulo="6. Conservación">
        <ul className="list-disc space-y-1 pl-6">
          <li>Cuenta e inscripciones: mientras estén activas, y hasta 12 meses después de la baja (propuesta, por confirmar).</li>
          <li>Bitácoras de visitas, paquetería y rondas: 12 meses (propuesta, por confirmar).</li>
          <li>Fotografías, cuando estén disponibles: 90 días (propuesta, por confirmar).</li>
          <li>Solicitudes de demostración: 24 meses (propuesta, por confirmar).</li>
        </ul>
        <p>Transcurridos los plazos, los datos se eliminan o se anonimizan.</p>
      </Seccion>

      <Seccion titulo="7. Derechos ARCO, revocación y limitación">
        <p>
          Tienes derecho a Acceder a tus datos, Rectificarlos, Cancelarlos u Oponerte a su tratamiento, así como a
          revocar tu consentimiento o limitar el uso o divulgación de tus datos. Envía tu solicitud a{" "}
          <a className="underline" href={`mailto:${CONTACTO.correo}`}>
            {CONTACTO.correo}
          </a>{" "}
          indicando tu nombre, el condominio y unidad, el derecho que deseas ejercer y una descripción clara de tu
          petición, acompañada de una identificación oficial. Responderemos en un máximo de 20 días hábiles.
        </p>
      </Seccion>

      <Seccion titulo="8. Cookies">
        <p>
          Usamos únicamente cookies técnicas necesarias para mantener tu sesión y recordar tu condominio activo y tu
          preferencia de modo claro u oscuro. No usamos cookies de publicidad.
        </p>
      </Seccion>

      <Seccion titulo="9. Cambios a este aviso">
        <p>
          Cualquier cambio se publicará en esta página con su fecha de actualización. Si el cambio altera las
          finalidades, te lo notificaremos por correo.
        </p>
      </Seccion>

      <Seccion titulo="10. Inconformidades">
        <p>
          Si consideras que tu derecho a la protección de datos ha sido vulnerado, puedes acudir a la autoridad
          competente en materia de protección de datos personales.
        </p>
      </Seccion>
    </main>
  );
}
