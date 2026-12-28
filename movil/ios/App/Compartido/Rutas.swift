import Foundation

enum Rutas {
    /// Solo se abren pantallas de Condomia, nunca una dirección completa.
    static func deCondomia(_ ruta: String?) -> String? {
        guard let ruta, ruta.range(of: "^/(residente|admin|vigilante|proveedor)(/[a-z0-9-]+)*(#[a-z0-9-]+)?\\z", options: .regularExpression) != nil else { return nil }
        return ruta
    }
}
