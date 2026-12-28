import AVFoundation
import Capacitor
import UIKit

/// Lo que condomia.mx puede pedirle a la app (src/app/residente/app-celular.ts). Capacitor solo lo ofrece a las páginas de Condomia.
@objc(CasetaPlugin)
final class CasetaPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "CasetaPlugin"
    let jsName = "Caseta"
    let pluginMethods: [CAPPluginMethod] = ["estado", "registrar", "pedirAvisos", "ajustes", "olvidar", "callar"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }

    /// Sin `version`: la App Store actualiza la app, no la página.
    @objc func estado(_ p: CAPPluginCall) {
        Task { @MainActor in p.resolve(await Self.enQueEsta()) }
    }

    @MainActor
    private static func enQueEsta() async -> [String: Any] {
        let avisos = await Avisador.permitidos()
        let microfono = AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
        return ["avisos": avisos, "timbre": avisos && microfono, "suena": Registro.unico.listoParaLlamadas]
    }

    /// Las claves son para que Condomia cierre los avisos de este iPhone: sin ellas no manda ninguno. El modelo no hace falta.
    @objc func registrar(_ p: CAPPluginCall) {
        Task { @MainActor in
            guard let claves = try? Claves.deEsteCelular() else { return p.reject("No se pudieron preparar los avisos") }
            p.resolve(["registro": await Registro.unico.pedir(), "modelo": "", "p256dh": claves.p256dh, "auth": claves.auth])
        }
    }

    @objc func pedirAvisos(_ p: CAPPluginCall) {
        Task { @MainActor in
            await Permisos.avisos()
            p.resolve(await Self.enQueEsta())
        }
    }

    @objc func ajustes(_ p: CAPPluginCall) {
        Task { @MainActor in
            Navegacion.unica.ajustes = true
            p.resolve()
        }
    }

    /// Al cerrar la sesión.
    @objc func olvidar(_ p: CAPPluginCall) {
        Task { @MainActor in
            Registro.unico.olvidar()
            p.resolve()
        }
    }

    @objc func callar(_ p: CAPPluginCall) {
        let llamada = p.getString("llamada")
        Task { @MainActor in
            if let llamada { Timbre.unico.callar(llamada) }
            p.resolve()
        }
    }
}

@MainActor
enum Permisos {
    /// iOS solo pregunta una vez: si ya dijeron que no, queda abrir los ajustes.
    static func avisos() async {
        let centro = UNUserNotificationCenter.current()
        if await centro.notificationSettings().authorizationStatus == .notDetermined {
            _ = try? await centro.requestAuthorization(options: [.alert, .sound, .badge])
        } else if !(await Avisador.permitidos()) {
            abrirAjustes(UIApplication.openNotificationSettingsURLString)
        }
    }

    static func microfono() async {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .notDetermined: _ = await AVCaptureDevice.requestAccess(for: .audio)
        case .authorized: break
        default: abrirAjustes(UIApplication.openSettingsURLString)
        }
    }

    private static func abrirAjustes(_ donde: String) {
        if let u = URL(string: donde) { UIApplication.shared.open(u) }
    }
}
