import UserNotifications

extension UNNotificationContent {
    /// El aviso con su título y su texto, ya abiertos. Si no se puede, se queda el texto general con el que llegó.
    func abierto(con claves: Claves?) -> UNMutableNotificationContent {
        let aviso = (mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        let datos = try? claves?.abrir(userInfo)
        aviso.userInfo = [:]
        guard let datos else { return aviso }
        if let titulo = datos["titulo"], !titulo.isEmpty { aviso.title = titulo }
        if let cuerpo = datos["cuerpo"], !cuerpo.isEmpty { aviso.body = cuerpo }
        if let ruta = datos["url"] { aviso.userInfo["ruta"] = ruta }
        return aviso
    }
}
