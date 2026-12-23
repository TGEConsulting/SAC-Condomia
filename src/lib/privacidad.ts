import { CONTACTO } from "@/app/(publico)/contenido";
import { escapar, URL_SITIO } from "@/lib/envio";

/**
 * Versión vigente del aviso de privacidad (/privacidad) que se avisa en la aplicación y por correo.
 * Al cambiar el aviso: actualiza VERSION, FECHA_VERSION, PUBLICADA_EN y los textos de abajo y de src/app/aviso-privacidad-tarjeta.tsx.
 * Los textos solo dicen lo que el aviso publicado dice.
 */
export const VERSION = "2026-12-22";
export const FECHA_VERSION = "22 de diciembre de 2026";
/** Momento en que se publicó: quien creó su cuenta después ya aceptó esta versión al registrarse. */
export const PUBLICADA_EN = "2026-12-23T00:07:00Z";

const seccion = (titulo: string, puntos: string[]) =>
  `<p style="margin:16px 0 4px"><strong>${titulo}</strong></p><ul style="margin:0;padding-left:20px">${puntos.map((p) => `<li style="margin:4px 0">${p}</li>`).join("")}</ul>`;

/** Correo que explica qué cambió en el aviso de privacidad. */
export function plantillaCambioPrivacidad(o: { nombre: string }) {
  const html = `<div style="font-family:Arial,sans-serif;color:#132c4b;max-width:520px">
    <h2 style="margin:0 0 12px">Actualizamos el aviso de privacidad</h2>
    <p>Hola${o.nombre.trim() ? ` ${escapar(o.nombre.trim())}` : ""},</p>
    <p>El ${FECHA_VERSION} actualizamos el aviso de privacidad de SAC Condomia. Esto es lo que cambia.</p>
    ${seccion("Si tu condominio usa el interfón de caseta", [
      "Guardamos las llamadas de la caseta a tu casa: quién llega, el motivo, la hora, la respuesta y qué cuenta respondió.",
      "Guardamos los mensajes entre la caseta y tu casa durante 90 días. Los leen la caseta, las cuentas de tu casa y la administración. El comité no.",
      "Guardamos las reglas que tu casa elige para cuando nadie contesta, quién las cambió y cuándo. Las ven las cuentas de tu casa y la administración. La caseta ve solo la regla que aplica a cada llamada.",
      "La caseta ve qué casas tienen cuenta y avisos activados.",
      "El interfón <strong>no usa ni muestra tu teléfono</strong>.",
    ])}
    ${seccion("Si tu condominio usa la voz del interfón", [
      "Usamos tu micrófono solo desde que contestas hasta que cuelgas.",
      "<strong>No grabamos ni guardamos la conversación.</strong> Guardamos a qué hora se contestó y qué cuenta lo hizo.",
      "Se suma un proveedor de transmisión de voz. Los servidores de nuestros proveedores pueden estar fuera de México.",
    ])}
    ${seccion("En todos los condominios", [
      "El aviso ahora detalla qué ve el vigilante: los pases de visita pendientes; las visitas que están dentro y las que ingresaron en los últimos 7 días, con la foto de la placa; los paquetes; los proveedores autorizados; y qué casas tienen restringidos los pases y la paquetería, sin ver saldos.",
    ])}
    <p style="margin:20px 0"><a href="${URL_SITIO}/privacidad" style="background:#8cc56f;color:#132c4b;font-weight:bold;padding:12px 18px;text-decoration:none;border:2px solid #132c4b;display:inline-block">Leer el aviso completo</a></p>
    <p>Si tienes dudas o quieres ejercer tus derechos sobre tus datos, escribe a <a href="mailto:${CONTACTO.correo}">${CONTACTO.correo}</a>.</p>
    <p style="font-size:12px;color:#3b4660">Recibes este correo porque tienes una cuenta en SAC Condomia.</p></div>`;
  return { asunto: "Actualizamos el aviso de privacidad de SAC Condomia", html };
}
