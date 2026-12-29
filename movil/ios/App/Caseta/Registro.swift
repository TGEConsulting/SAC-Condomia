import PushKit
import UIKit

/**
 Las dos direcciones que Apple le da a este iPhone: una para llamadas y otra para avisos. Son al azar: no llevan teléfono, cuenta ni modelo.
 Se piden hasta que alguien activa los avisos en la página. Al cerrar la sesión se dejan de usar y se borran las claves.
 */
@MainActor
final class Registro: NSObject {
    static let unico = Registro()

    private static let pedido = "avisos.pedido"
    private static let espera: Duration = .seconds(15)
    /// Las versiones instaladas desde Xcode usan el servicio de pruebas de Apple; las de TestFlight y la App Store, el normal.
    #if DEBUG
    private static let tipo = "ios-prueba"
    #else
    private static let tipo = "ios"
    #endif

    private var llamadas: PKPushRegistry?
    private var paraLlamadas: Data?
    private var paraAvisos: Data?
    private var esperan: [CheckedContinuation<String, Never>] = []
    private var limite: Task<Void, Never>?

    /// ¿Puede sonar como llamada? No depende del permiso de notificaciones.
    var listoParaLlamadas: Bool { paraLlamadas != nil }

    /// Al abrir la app, también cuando la abre una llamada: iOS exige estar listo para recibirla de inmediato.
    func arrancar() {
        if UserDefaults.standard.bool(forKey: Self.pedido) { encender() }
    }

    private func encender() {
        if llamadas == nil {
            let r = PKPushRegistry(queue: .main)
            r.delegate = self
            llamadas = r
        }
        llamadas?.desiredPushTypes = [.voIP]
        paraLlamadas = llamadas?.pushToken(for: .voIP) ?? paraLlamadas
        UIApplication.shared.registerForRemoteNotifications()
    }

    /// El registro que guarda Condomia (src/lib/apns.ts), o vacío si no hay conexión.
    func pedir() async -> String {
        UserDefaults.standard.set(true, forKey: Self.pedido)
        encender()
        if let ya = completo { return ya }
        return await withCheckedContinuation { c in
            esperan.append(c)
            limite?.cancel()
            limite = Task { [weak self] in
                try? await Task.sleep(for: Self.espera)
                if !Task.isCancelled { self?.entregar("") }
            }
        }
    }

    func olvidar() {
        UserDefaults.standard.removeObject(forKey: Self.pedido)
        llamadas?.desiredPushTypes = []
        UIApplication.shared.unregisterForRemoteNotifications()
        paraLlamadas = nil
        paraAvisos = nil
        Claves.borrar()
        entregar("") // lo que se estuviera pidiendo era para la sesión que se cerró
    }

    var completo: String? {
        guard let l = paraLlamadas, let a = paraAvisos else { return nil }
        return "\(Self.tipo):\(l.paraWeb):\(a.paraWeb)"
    }

    private func entregar(_ r: String) {
        limite?.cancel()
        let todos = esperan
        esperan = []
        for c in todos { c.resume(returning: r) }
    }

    func llegoParaAvisos(_ d: Data) {
        paraAvisos = d
        if let r = completo { entregar(r) }
    }

    func llegoParaLlamadas(_ d: Data) {
        paraLlamadas = d
        if let r = completo { entregar(r) }
    }

    func sinRegistro() { entregar("") }

    fileprivate func yaNoEs() { paraLlamadas = nil }
}

/// PushKit avisa en el hilo principal: así se le pidió al crearlo.
extension Registro: PKPushRegistryDelegate {
    nonisolated func pushRegistry(_: PKPushRegistry, didUpdate c: PKPushCredentials, for _: PKPushType) {
        let d = c.token
        MainActor.assumeIsolated { llegoParaLlamadas(d) }
    }

    nonisolated func pushRegistry(_: PKPushRegistry, didInvalidatePushTokenFor _: PKPushType) {
        MainActor.assumeIsolated { yaNoEs() }
    }

    /// Hasta iOS 26.3: siempre hay que mostrar una llamada.
    nonisolated func pushRegistry(_: PKPushRegistry, didReceiveIncomingPushWith p: PKPushPayload, for _: PKPushType, completion: @escaping () -> Void) {
        MainActor.assumeIsolated { Timbre.unico.llego(p.dictionaryPayload, obliga: true, listo: completion) }
    }

    /// Desde iOS 26.4 el iPhone dice si hace falta: con la app abierta, por ejemplo, no obliga.
    @available(iOS 26.4, *)
    nonisolated func pushRegistry(_: PKPushRegistry, didReceiveIncomingVoIPPushWith p: PKPushPayload, metadata: PKVoIPPushMetadata, withCompletionHandler completion: @escaping () -> Void) {
        MainActor.assumeIsolated { Timbre.unico.llego(p.dictionaryPayload, obliga: metadata.mustReport, listo: completion) }
    }
}
