import UserNotifications

/**
 Abre cada aviso en el propio iPhone antes de que se vea. Lo que llega por Apple dice solo «Tienes un aviso de Condomia»; el título y el
 texto vienen cifrados. Funciona con la app cerrada.
 */
final class Servicio: UNNotificationServiceExtension {
    override func didReceive(_ pedido: UNNotificationRequest, withContentHandler listo: @escaping (UNNotificationContent) -> Void) {
        listo(pedido.content.abierto(con: try? Claves.guardadas()))
    }
}
