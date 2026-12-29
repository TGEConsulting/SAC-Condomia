import { CONTACTO } from "@/app/(publico)/contenido";
import { escapar, URL_SITIO } from "@/lib/envio";
import instalador from "@/lib/instalador-android.json";

/**
 * Versión vigente del aviso de privacidad (/privacidad) que se avisa en la aplicación y por correo.
 * Al cambiar el aviso: actualiza VERSION, FECHA_VERSION, PUBLICADA_EN y los textos de abajo y de src/app/aviso-privacidad-tarjeta.tsx.
 * Los textos solo dicen lo que el aviso publicado dice.
 */
export const VERSION = "2026-12-28";
export const FECHA_VERSION = "28 de diciembre de 2026";
/** Momento en que se publicó: quien creó su cuenta después ya aceptó esta versión al registrarse. */
export const PUBLICADA_EN = "2026-12-28T04:50:00Z";

const seccion = (titulo: string, puntos: string[]) =>
  `<p style="margin:16px 0 4px"><strong>${titulo}</strong></p><ul style="margin:0;padding-left:20px">${puntos.map((p) => `<li style="margin:4px 0">${p}</li>`).join("")}</ul>`;

/** Correo que explica qué cambió en el aviso de privacidad. */
export function plantillaCambioPrivacidad(o: { nombre: string }) {
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">Actualizamos el aviso de privacidad</h2>
    <p>Hola${o.nombre.trim() ? ` ${escapar(o.nombre.trim())}` : ""},</p>
    <p>Actualizamos el aviso de privacidad de SAC Condomia. La versión vigente es del ${FECHA_VERSION}. Esto es lo que cambia.</p>
    ${seccion("Si tu condominio usa el interfón de caseta", [
      "Guardamos las llamadas entre la caseta y tu casa: quién llega, el motivo, la hora, la respuesta y qué cuenta respondió.",
      "Guardamos los mensajes entre la caseta y tu casa, <strong>escritos o de voz</strong>, durante 90 días. Los leen y escuchan la caseta, las cuentas de tu casa y la administración. El comité no.",
      "De un mensaje de voz guardamos el audio y, si tu teléfono lo pudo convertir, el texto. Para convertirlo, algunos navegadores mandan ese audio a su propio servicio de voz.",
      "Guardamos las reglas que tu casa elige para cuando nadie contesta, quién las cambió y cuándo. Las ven las cuentas de tu casa y la administración. La caseta ve solo la regla que aplica a cada llamada.",
      "La caseta ve qué casas tienen cuenta y avisos activados.",
      "El interfón <strong>no usa ni muestra tu teléfono</strong>.",
    ])}
    ${seccion("Si tu condominio usa la voz del interfón", [
      "También puedes llamar tú a la caseta, hasta 30 minutos después de una llamada que nadie contestó en tu casa, que la caseta canceló o en la que dijeron que no.",
      "En las llamadas usamos tu micrófono solo desde que contestas, o desde que la caseta te contesta, hasta que cuelgas.",
      "<strong>No grabamos ni guardamos lo que se habla.</strong> Guardamos a qué hora se llamó y se contestó, qué cuenta lo hizo y si tu casa cambió su respuesta.",
      "Se suma un proveedor de transmisión de voz. Los servidores de nuestros proveedores pueden estar fuera de México.",
    ])}
    ${seccion(`Si instalas la app de Condomia para Android${["residentes", "todos"].includes(instalador.para) ? "" : " (por ahora está en pruebas)"}`, [
      "Tus avisos llegan por Firebase, un servicio de Google. Van cifrados: <strong>Google no puede leer</strong> el texto, tu casa, quién llega ni los montos.",
      "Google sí sabe que te mandamos un aviso y a qué hora, y recibe un identificador de la app y datos generales del celular, como marca, modelo y versión de Android.",
      "Guardamos ese identificador y lo necesario para cifrar tus avisos. Para esto no usamos tu número de teléfono.",
    ])}
    ${seccion("Si pides un convenio de pago", [
      "Guardamos el adeudo, el plan de pagos, tu nombre y correo, tu firma, y la fecha, la dirección IP y el navegador desde donde firmaste. Los ven los propietarios de la casa, la administración y quien lo autoriza.",
    ])}
    ${seccion("Si tu condominio registra a los repartidores", [
      "La caseta anota su nombre, la empresa, la casa, la hora y la placa, y toma foto de la placa y de su INE. <strong>La foto de la INE solo la ve la administración.</strong> Se conserva 90 días.",
    ])}
    ${seccion("Si tu condominio enciende las estadísticas de uso", [
      "Contamos qué pantallas se abren, a qué hora y si fue en celular o computadora, con un número al azar de tu aparato que cambia cada mes. <strong>No incluyen tu nombre, tu casa, tus saldos ni lo que escribes.</strong>",
      "Dentro de la aplicación solo las ve el Presidente de tu condominio. Se guardan 12 meses en PostHog, un proveedor con servidores en la Unión Europea. PostHog puede tardar hasta unos dos meses más en borrarlas.",
    ])}
    ${seccion("En todos los condominios", [
      "El aviso ahora detalla qué ve el vigilante: los pases de visita pendientes; las visitas que están dentro y las que ingresaron en los últimos 7 días, con la foto de la placa; los paquetes; los proveedores autorizados; y qué casas tienen restringidos los pases y la paquetería, sin ver saldos.",
    ])}
    <p style="margin:20px 0"><a href="${URL_SITIO}/privacidad" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Leer el aviso completo</a></p>
    <p>Si tienes dudas o quieres ejercer tus derechos sobre tus datos, escribe a <a href="mailto:${CONTACTO.correo}">${CONTACTO.correo}</a>.</p>
    <p style="font-size:12px;color:#3b4660">Recibes este correo porque tienes una cuenta en SAC Condomia.</p></div>`;
  return { asunto: "Actualizamos el aviso de privacidad de SAC Condomia", html };
}
