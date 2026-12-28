import UserNotifications

/// Los avisos comunes: visitas, paquetes, comunicados. Los que llegan por Apple los abre antes la extensión (Avisos/Servicio.swift).
final class Avisador: NSObject, UNUserNotificationCenterDelegate {
    static let unico = Avisador()

    /// Un aviso que pone la propia app, sin pasar por ningún servidor.
    static func local(_ titulo: String, _ cuerpo: String, ruta: String) {
        let c = UNMutableNotificationContent()
        c.title = titulo
        c.body = cuerpo
        c.userInfo = ["ruta": ruta]
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: ruta, content: c, trigger: nil))
    }

    static func permitidos() async -> Bool {
        let e = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        return e == .authorized || e == .provisional || e == .ephemeral
    }

    func userNotificationCenter(_: UNUserNotificationCenter, willPresent _: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func userNotificationCenter(_: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async {
        guard let ruta = r.notification.request.content.userInfo["ruta"] as? String else { return }
        await MainActor.run { Navegacion.abrir(ruta) }
    }
}
