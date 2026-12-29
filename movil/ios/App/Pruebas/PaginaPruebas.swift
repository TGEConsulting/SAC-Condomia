@testable import App
import WebKit
import XCTest

/// La página de Condomia, abierta dentro de la app, y lo que la app le ofrece.
@MainActor
final class PaginaPruebas: XCTestCase {
    private func pagina() async throws -> WKWebView {
        await hasta("abre Condomia", segundos: 40) { Navegacion.unica.pagina?.webView?.isLoading == false && !Navegacion.unica.abriendo }
        return try XCTUnwrap(Navegacion.unica.pagina?.webView)
    }

    private func correr(_ js: String) async throws -> Any? {
        let p = try await pagina()
        return try await p.callAsyncJavaScript(js, contentWorld: .page)
    }

    override func setUp() async throws {
        let p = try await pagina()
        if p.url?.path != "/panel" {
            Navegacion.unica.pagina?.ir("/panel")
            await hasta("vuelve al panel") { p.url?.path == "/panel" && !p.isLoading }
        }
    }

    func testLaPaginaReconoceLaApp() async throws {
        let empezo = Date()
        let va = { (que: String) in print("RASTRO página \(que) \(Int(Date().timeIntervalSince(empezo))) s, estado \(UIApplication.shared.applicationState.rawValue)") }
        let nombre = try await correr("return window.Capacitor.getPlatform()") as? String
        XCTAssertEqual(nombre, "ios")
        va("plataforma")
        let e = try await correr("return await window.Capacitor.Plugins.Caseta.estado()") as? [String: Any]
        va("estado")
        XCTAssertNotNil(e?["avisos"] as? Bool)
        XCTAssertNotNil(e?["timbre"] as? Bool)
        XCTAssertEqual(e?["suena"] as? Bool, false, "sin registrarse no puede sonar")
        XCTAssertNil(e?["version"], "la App Store la actualiza")
        let agente = try await correr("return navigator.userAgent") as? String
        XCTAssertTrue(agente?.contains("CondomiaApp/1") == true)
        va("agente")
        foto("pagina")
        va("foto")
    }

    /// Capacitor abriría en Safari todo lo que no empiece con /panel.
    func testLasDemasPantallasSeQuedanEnLaApp() async throws {
        let p = try await pagina()
        _ = try await correr("location.href = '/residente/interfon'")
        await hasta("sigue dentro de la app") { p.url?.path == "/residente/interfon" && !p.isLoading }
        let sigue = try await correr("return !!window.Capacitor.Plugins.Caseta") as? Bool
        XCTAssertEqual(sigue, true)
    }

    func testLaPaginaCallaLaLlamada() async throws {
        let id = UUID().uuidString.lowercased()
        try await Caseta.poner(id)
        Timbre.unico.sonar(try XCTUnwrap(Llamada(aviso: aviso(id))))
        _ = try await correr("await window.Capacitor.Plugins.Caseta.callar({ llamada: '\(id)' })")
        XCTAssertTrue(Timbre.unico.suenan.isEmpty)
    }

    func testAbreLosAjustesDelTimbre() async throws {
        _ = try await correr("await window.Capacitor.Plugins.Caseta.ajustes()")
        XCTAssertTrue(Navegacion.unica.ajustes)
        try await Task.sleep(for: .seconds(1))
        foto("ajustes")
        Navegacion.unica.ajustes = false
        try await Task.sleep(for: .seconds(1))
    }

    /// Las dos direcciones que da Apple forman el registro; al cerrar la sesión se olvidan junto con las claves.
    func testRegistraYOlvida() async throws {
        Registro.unico.llegoParaLlamadas(Data(repeating: 0xAB, count: 32))
        Registro.unico.llegoParaAvisos(Data(repeating: 0xCD, count: 32))
        let r = try await correr("return await window.Capacitor.Plugins.Caseta.registrar()") as? [String: String]
        XCTAssertNotNil(r?["registro"]?.range(of: "^ios-prueba:[A-Za-z0-9_-]{43,}:[A-Za-z0-9_-]{43,}$", options: .regularExpression), r?["registro"] ?? "")
        XCTAssertEqual(r?["p256dh"], try Claves.guardadas()?.p256dh)
        XCTAssertEqual(r?["modelo"], "")
        _ = try await correr("await window.Capacitor.Plugins.Caseta.olvidar()")
        XCTAssertNil(Registro.unico.completo)
        XCTAssertNil(try Claves.guardadas())
    }
}
