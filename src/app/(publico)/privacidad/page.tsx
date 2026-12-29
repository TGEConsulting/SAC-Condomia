import Link from "next/link";
import { CONTACTO, DATOS_LEGALES } from "../contenido";

export const metadata = { title: "Aviso de privacidad | Condomia", alternates: { canonical: "/privacidad" } };

const ULTIMA_ACTUALIZACION = "28 de diciembre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-2xl">{titulo}</h2>
      {children}
    </section>
  );
}

export default function Privacidad() {
  const { razonSocial, domicilio, responsableARCO } = DATOS_LEGALES;
  const correo = (
    <a className="underline" href={`mailto:${CONTACTO.correo}`}>
      {CONTACTO.correo}
    </a>
  );
  return (
    <main className="suave mx-auto w-full max-w-3xl space-y-8 px-6 py-12 pr-20 leading-relaxed">
      <Link href="/" className="text-sm underline">
        ← Inicio
      </Link>
      <div>
        <h1 className="text-4xl">Aviso de privacidad integral</h1>
        <p className="mt-2 text-sm text-mute">SAC Condomia · Última actualización: {ULTIMA_ACTUALIZACION}</p>
      </div>

      <Seccion titulo="1. Responsable">
        <p>
          {razonSocial}, con domicilio en {domicilio}, quien opera bajo el nombre comercial «TGE Consulting» (en adelante «TGE»), presta la plataforma SAC Condomia y es responsable del
          tratamiento de los datos de las cuentas de la plataforma y de quienes solicitan una demostración. Respecto de los datos que la
          administración de cada condominio captura y utiliza para operar (directorio, visitas, cuotas, encuestas, entre otros), el
          condominio decide su uso y TGE los trata por su cuenta, bajo sus instrucciones y con las medidas de seguridad descritas en este aviso.
        </p>
        <p>
          Para cualquier asunto de privacidad escribe a {correo}
          {responsableARCO ? `, a la atención de ${responsableARCO}` : ""}.
        </p>
      </Seccion>

      <Seccion titulo="2. Datos personales que recabamos">
        <ul className="list-disc space-y-1 pl-6">
          <li>Identificación y contacto: nombre, correo electrónico y, en su caso, teléfono o celular.</li>
          <li>Relación con el condominio: condominio, unidad, rol (administrador, vigilante, residente, comité, contador o proveedor) y calidad de propietario o residente.</li>
          <li>
            Directorio del condominio: nombre, correo, teléfono y celular de propietarios y residentes de cada unidad,
            capturados por la administración.
          </li>
          <li>
            Control de acceso: nombre del visitante, unidad que visita, vehículo, hora de entrada y de salida, y
            fotografía de la placa del vehículo. A los visitantes que llegan <strong>sin pase con código QR</strong> se
            les toma además una <strong>fotografía de su identificación oficial (INE)</strong>.
          </li>
          <li>
            Repartidores y personas que entregan o dan un servicio, cuando la caseta los registra: nombre y apellido, empresa de
            mensajería, casa a la que van, hora de llegada, <strong>fotografía de su identificación oficial (INE)</strong> y, si llegan
            en vehículo, la placa y su fotografía. La fotografía de la INE solo la ve la administración. Lo demás lo pueden ver la
            caseta, la administración y las cuentas de la casa. Se conserva 90 días.
          </li>
          <li>
            Interfón de caseta, si tu condominio lo usa: guardamos las llamadas entre la caseta y tu casa (quién llega, motivo, hora,
            respuesta y qué cuenta respondió) y los mensajes, escritos o de voz, entre la caseta y tu casa, para autorizar entradas y
            comunicarte con la caseta. De un mensaje de voz guardamos el audio y, si tu teléfono lo pudo convertir, el texto de lo que
            dijiste. Los mensajes los leen y escuchan la caseta, las cuentas de tu casa y la administración de tu condominio; el comité
            no. Se conservan 90 días. El interfón no usa ni muestra tu teléfono. También guardamos las reglas que tu casa elige para cuando
            nadie contesta, quién las cambió y cuándo. Las ven las cuentas de tu casa y la administración; la caseta ve solo la
            regla que aplica a cada llamada. La regla vigente se conserva mientras tu casa la use. Si tu condominio usa la voz del
            interfón, puedes contestar y hablar con la caseta, o llamarle tú hasta 30 minutos después de una llamada que
            nadie contestó en tu casa, que la caseta canceló o en la que dijeron que no. En esas llamadas
            usamos tu micrófono solo desde que contestas, o desde que la caseta te contesta, hasta que cuelgas. No grabamos ni
            guardamos la conversación; guardamos a qué hora se llamó y se contestó, qué cuenta lo hizo y si tu casa cambió su respuesta.
            Qué cuenta fue solo lo ve la administración. Fuera de las llamadas, usamos el micrófono solo mientras grabas o dictas un mensaje. Para convertir a texto lo que dices, algunos
            navegadores mandan ese audio a su propio servicio de voz.
          </li>
          <li>
            Proveedores autorizados: nombre, empresa, servicio, teléfono, número de identificación o gafete, unidades
            que atienden, días y horarios de acceso.
          </li>
          <li>
            Operación del condominio: paquetería, incidencias reportadas (con fotografías), reservaciones, comunicados
            leídos, asistencia y votos en asambleas, rondas de vigilancia, mantenimiento y documentos.
          </li>
          <li>
            Encuestas: las respuestas que das a las encuestas del condominio, <strong>asociadas a tu unidad y a tu cuenta, por lo que no son anónimas</strong>.
            Si contestas por el enlace público o en un formato impreso que captura la administración, se registra la unidad y tus respuestas.
          </li>
          <li>
            Cuotas y pagos: cuotas, recargos, pagos, folios, saldos y estados de cuenta por unidad, los avisos de pago
            que registres, y los comprobantes de transferencia que decidas adjuntar. La administración también puede
            publicar los estados de cuenta bancarios del condominio.
          </li>
          <li>
            Convenios de pago, si pides uno: el adeudo, el plan de pagos, tu nombre y correo, tu firma, la fecha, la dirección IP y el
            navegador desde donde firmaste, y quién lo autorizó. Los ven los propietarios de la casa, la administración y quien lo
            autoriza.
          </li>
          <li>
            Registro de las acciones de las personas con cuenta (bitácora de cambios) y registro de ingresos a la plataforma
            (quién inició sesión y cuándo).
          </li>
          <li>
            Datos para notificaciones: la suscripción de tu teléfono o navegador a los avisos de la aplicación, el historial
            de los avisos que recibes y tu correo electrónico para los avisos por correo. Si usas la app de Condomia para Android,
            guardamos además, de cada celular donde inicias sesión: el identificador que Firebase le da a la app, dos claves para cifrar
            tus avisos, un código derivado del modelo para no avisarte dos veces, y cuándo se registró y se usó por última vez. Para esto
            no usamos tu número de teléfono ni guardamos el modelo. Lo borramos cuando cierras sesión en la app, cuando se elimina tu
            cuenta o cuando Firebase nos informa que la app ya no está instalada.
          </li>
          <li>
            Estadísticas de uso, si tu condominio las tiene encendidas: qué pantalla de la aplicación se abre, la hora, si fue en celular
            o computadora, el condominio, el tipo de cuenta (residente, administración, vigilancia u otro) y un número al azar que
            guardamos en tu aparato y que cambia cada mes. No incluyen tu nombre, tu casa, tu correo, tus saldos ni lo que escribes.
            Dentro de la aplicación solo las ve el Presidente de tu condominio; TGE, que administra el servicio, también puede consultarlas.
          </li>
          <li>Datos de quienes solicitan una demostración: nombre, correo, nombre del condominio y número de unidades.</li>
          <li>Datos técnicos mínimos de sesión necesarios para mantener tu cuenta iniciada.</li>
        </ul>
        <p>
          No recabamos datos personales sensibles en términos de la LFPDPPP ni números de tarjeta. Los pagos de las
          cuotas se hacen únicamente por transferencia bancaria a la cuenta del condominio; la plataforma no procesa pagos ni
          almacena datos de tarjetas. Los comprobantes de transferencia que adjuntes pueden mostrar datos de tu cuenta
          bancaria; te pedimos cubrir los que no sean necesarios.
        </p>
      </Seccion>

      <Seccion titulo="3. Finalidades">
        <p>
          <strong>Necesarias para el servicio:</strong> crear y administrar tu cuenta e inscripción; controlar accesos,
          visitas, entregas y proveedores, incluida la verificación de identidad de visitantes sin pase y de repartidores por motivos de seguridad;
          gestionar paquetería, incidencias, reservaciones, asambleas, encuestas, mantenimiento y documentos; llevar la
          cobranza, emitir recibos y estados de cuenta y conciliar pagos; enviarte avisos y recordatorios (en la
          aplicación, por notificaciones al teléfono y por correo); generar bitácoras de seguridad y de auditoría; dar
          soporte; y responder solicitudes de demostración.
        </p>
        <p>
          <strong>Adicionales:</strong> enviarte información sobre mejoras o nuevos servicios de SAC Condomia. Si no
          deseas este tratamiento, escríbenos al correo indicado y lo dejaremos de hacer sin que ello afecte el servicio.
        </p>
        <p>
          Si tu condominio tiene encendidas las estadísticas de uso, también contamos cuánto se usa la aplicación y qué pantallas se
          abren. Si tu navegador tiene activada la opción de no ser rastreado, no registramos nada de ese navegador.
        </p>
      </Seccion>

      <Seccion titulo="4. Quién ve tus datos">
        <p>
          Dentro de cada condominio, tus datos solo son visibles para las personas que su rol necesita. La
          administración ve las inscripciones, el directorio, la cobranza y la bitácora completa de visitas de su
          condominio. El comité y el contador (solo lectura) ven la información financiera y la bitácora de cambios, no
          el directorio. El vigilante ve los pases de visita pendientes, las visitas que están dentro y las que ingresaron
          en los últimos 7 días, con la fotografía de la placa; los paquetes; los proveedores autorizados; y qué casas
          tienen restringidos los pases y la paquetería, sin ver saldos. Si tu condominio usa el interfón, también ve las
          llamadas y los mensajes entre la caseta y las casas, qué casas tienen cuenta y avisos activados, y la regla que
          aplica a cada llamada. El
          residente ve únicamente lo de su unidad. <strong>La fotografía de la INE solo puede verla la administración.</strong> Ningún condominio puede
          ver los datos de otro. El personal de TGE puede acceder para dar soporte y administrar la plataforma.
        </p>
      </Seccion>

      <Seccion titulo="5. Proveedores y transferencias">
        <p>
          Para operar la plataforma utilizamos proveedores de infraestructura en la nube (alojamiento de la aplicación y
          base de datos, envío de correo electrónico, servicios de notificaciones al teléfono y transmisión de voz del interfón), que tratan los datos por
          cuenta de TGE y bajo sus instrucciones. Los servidores pueden estar fuera de México. No vendemos ni cedemos tus datos a terceros para
          fines comerciales. Solo los comunicaremos sin tu consentimiento cuando lo exija una autoridad competente.
        </p>
        <p>
          Si usas la app para Android, tus avisos llegan por Firebase, un servicio de Google. Salen cifrados: Google no puede leer el
          título, el texto, tu casa, quién llega ni los montos. Google sí sabe que Condomia mandó un aviso a tu celular, a qué hora y
          cuánto tiempo guardarlo, y con eso puede distinguir una llamada de la caseta. Firebase también recoge un identificador de la
          app instalada y datos generales del celular, como marca, modelo y versión de Android. Google conserva ese identificador hasta
          que pedimos borrarlo y, después, hasta 180 días.
        </p>
        <p>
          Las estadísticas de uso, si tu condominio las tiene encendidas, se guardan en PostHog, con servidores en la Unión Europea. Tu
          aparato las manda directo a PostHog, que por eso recibe también la dirección IP de tu conexión.
        </p>
      </Seccion>

      <Seccion titulo="6. Conservación">
        <ul className="list-disc space-y-1 pl-6">
          <li>Cuenta e inscripciones: mientras estén activas, y hasta 12 meses después de la baja.</li>
          <li>Bitácoras de visitas, paquetería y rondas, y alertas SOS: 90 días.</li>
          <li>Fotografías de placas, de la INE de visitantes sin pase y de repartidores, de incidencias, de paquetería y de rondas: 90 días.</li>
          <li>Registros de cobranza, pagos y estados de cuenta: 5 años, por obligaciones contables.</li>
          <li>Recordatorios de cobranza: 12 meses.</li>
          <li>Respuestas de encuestas, bitácora de cambios, registro de ingresos y historial de notificaciones: 24 meses.</li>
          <li>Actas de asambleas: hasta que el condominio las requiera.</li>
          <li>Solicitudes de demostración: 24 meses.</li>
          <li>
            Estadísticas de uso: 12 meses. PostHog borra las vencidas una vez al mes, así que pueden tardar hasta unos dos meses más
            en eliminarse.
          </li>
        </ul>
        <p>Transcurridos los plazos, los datos se eliminan o se anonimizan.</p>
      </Seccion>

      <Seccion titulo="7. Derechos ARCO, revocación y limitación">
        <p>
          Tienes derecho a Acceder a tus datos, Rectificarlos, Cancelarlos u Oponerte a su tratamiento, así como a
          revocar tu consentimiento o limitar el uso o divulgación de tus datos. Envía tu solicitud a {correo}
          {responsableARCO ? ` (atiende: ${responsableARCO})` : ""} indicando tu nombre, el condominio y unidad, el derecho
          que deseas ejercer y una descripción clara de tu petición, acompañada de una identificación oficial.
          Responderemos en un máximo de 20 días hábiles. También puedes limitar el uso de tus datos desactivando los
          avisos de la aplicación en tu teléfono o pidiéndonos que dejemos de enviarte información adicional.
        </p>
      </Seccion>

      <Seccion titulo="8. Cookies">
        <p>
          Usamos únicamente cookies técnicas necesarias para mantener tu sesión y recordar tu condominio activo y tu
          preferencia de modo claro u oscuro. En la app para Android usamos además una cookie técnica para dejar de mandar avisos a ese
          celular cuando cierras sesión. No usamos cookies de publicidad. Si tu condominio tiene encendidas las estadísticas de uso,
          guardamos además en tu aparato un número al azar para contar aparatos. No es una cookie y no se usa para publicidad.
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
