@testable import App
import AVFoundation
import UIKit
import WebKit
import XCTest

/// Condomia en miniatura, en la computadora que corre las pruebas (movil/ios/pruebas/caseta.mjs): nunca se abre condomia.mx.
enum Caseta {
    static func poner(_ llamada: String, _ d: [String: Any] = [:]) async throws {
        _ = try await pedir("control", d.merging(["llamada": llamada]) { $1 })
    }

    /// Lo que la app le pidió a Condomia de esa llamada.
    static func pidieron(_ llamada: String) async throws -> [[String: Any]] {
        try await pedir("pidieron", ["llamada": llamada])["pedidos"] as? [[String: Any]] ?? []
    }

    static func pedir(_ ruta: String, _ d: [String: Any]) async throws -> [String: Any] {
        var p = URLRequest(url: Servidor.base.appendingPathComponent(ruta))
        p.httpMethod = "POST"
        p.timeoutInterval = 120
        p.httpBody = try JSONSerialization.data(withJSONObject: d)
        let (r, _) = try await URLSession.shared.data(for: p)
        return try JSONSerialization.jsonObject(with: r) as? [String: Any] ?? [:]
    }
}

extension XCTestCase {
    @MainActor
    func hasta(_ que: String, segundos: Double = 10, _ f: @MainActor () async throws -> Bool, archivo: StaticString = #filePath, linea: UInt = #line) async rethrows {
        let fin = ContinuousClock.now + .seconds(segundos)
        while ContinuousClock.now < fin {
            if try await f() { return }
            try? await Task.sleep(for: .milliseconds(100))
        }
        XCTFail("No pasó: \(que)", file: archivo, line: linea)
    }

    func aviso(_ id: String, segundos: Int = 40, intento: Int = 1) -> [String: String] {
        ["llamada": id, "intento": "\(intento)", "segundos": "\(segundos)", "titulo": "Llaman de la caseta", "cuerpo": "Casa 12: Persona de Prueba (visita). Toca para responder.", "url": "/residente/interfon/\(id)", "voz": "1"]
    }

    /// Una foto chica en el registro de la prueba: es la forma de ver las pantallas sin una Mac.
    @MainActor
    func foto(_ nombre: String) {
        guard let v = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first else { return }
        let ancho: CGFloat = 300, alto = ancho * v.bounds.height / v.bounds.width
        let f = UIGraphicsImageRendererFormat()
        f.scale = 1
        let i = UIGraphicsImageRenderer(size: CGSize(width: ancho, height: alto), format: f).image { _ in v.drawHierarchy(in: CGRect(x: 0, y: 0, width: ancho, height: alto), afterScreenUpdates: true) }
        print("FOTO \(nombre) \(i.jpegData(compressionQuality: 0.6)?.base64EncodedString() ?? "")")
    }
}

@MainActor
final class LlamadaPruebas: XCTestCase {
    private let timbre = Timbre.unico
    private var id = ""

    override func setUp() async throws {
        id = UUID().uuidString.lowercased()
        try await Caseta.poner(id)
    }

    override func tearDown() async throws {
        print("RASTRO \(name) \(timbre.rastro)")
        timbre.limpiarEnPrueba()
    }

    private func sonar(_ segundos: Int = 40) throws -> Llamada {
        let l = try XCTUnwrap(Llamada(aviso: aviso(id, segundos: segundos)))
        timbre.sonar(l)
        return l
    }

    func testLeeElAvisoDeUnaLlamada() throws {
        let l = try XCTUnwrap(Llamada(aviso: aviso(id)))
        XCTAssertEqual(l.nombre, "Caseta, casa 12: Persona de Prueba (visita)")
        XCTAssertEqual(l.ruta, "/residente/interfon/\(id)")
        XCTAssertEqual(l.uuid, Llamada(aviso: aviso(id))?.uuid, "el mismo aviso es la misma llamada")
        XCTAssertNotEqual(l.uuid, Llamada(aviso: aviso(id, intento: 2))?.uuid, "otro intento suena de nuevo")
        XCTAssertNil(Llamada(aviso: aviso(id, segundos: 0)))
        XCTAssertNil(Llamada(aviso: aviso("../otra")))
        XCTAssertNil(Llamada(aviso: ["titulo": "Llegó un paquete"]))
        XCTAssertEqual(Llamada(aviso: ["prueba": "1", "segundos": "30"])?.prueba, true)
    }

    func testElIphoneAceptaMostrarLaLlamada() async throws {
        let l = try XCTUnwrap(Llamada(aviso: aviso(id)))
        let listo = expectation(description: "CallKit contestó")
        timbre.sonar(l) { listo.fulfill() }
        await fulfillment(of: [listo], timeout: 10)
        try await Task.sleep(for: .seconds(1))
        XCTAssertEqual(timbre.rastro.first { $0.hasPrefix("CallKit") }, "CallKit: suena")
        XCTAssertEqual(timbre.suenan, [l])
    }

    func testUnAvisoCifradoSuenaUnaSolaVez() async throws {
        Claves.borrar()
        let claves = try Claves.deEsteCelular()
        let r = try await Caseta.pedir("cifrar", ["p256dh": claves.p256dh, "auth": claves.auth, "datos": aviso(id)])
        let cifrado = try XCTUnwrap(r["cifrado"] as? String)
        for _ in 0..<2 {
            let listo = expectation(description: "se le avisa a PushKit")
            timbre.llego(["cifrado": cifrado], obliga: false) { listo.fulfill() }
            await fulfillment(of: [listo], timeout: 10)
        }
        XCTAssertEqual(timbre.suenan.map(\.id), [id])
        timbre.rechazarEnPrueba(timbre.suenan[0].uuid)
        let listo = expectation(description: "repetido después de rechazar")
        timbre.llego(["cifrado": cifrado], obliga: true) { listo.fulfill() }
        await fulfillment(of: [listo], timeout: 10)
        XCTAssertTrue(timbre.suenan.isEmpty)
        let pedidos = try await Caseta.pidieron(id)
        XCTAssertFalse(pedidos.contains { $0["ruta"] as? String == "/api/interfon/responder" }, "rechazar no le responde a la caseta")
        Claves.borrar()
    }

    func testUnAvisoIlegibleNoSuenaPeroCumpleConElIphone() async {
        let listo = expectation(description: "se le avisa a PushKit")
        timbre.llego(["titulo": "Sin cifrar", "segundos": "30", "prueba": "1"], obliga: true) { listo.fulfill() }
        await fulfillment(of: [listo], timeout: 10)
        XCTAssertTrue(timbre.suenan.isEmpty)
    }

    func testSeCallaCuandoAlguienMasResponde() async throws {
        _ = try sonar()
        try await Task.sleep(for: .seconds(3))
        XCTAssertEqual(timbre.suenan.count, 1)
        try await Caseta.poner(id, ["suena": false])
        await hasta("se calla") { self.timbre.suenan.isEmpty }
    }

    func testSeCallaAlAcabarseElTiempo() async throws {
        _ = try sonar(3)
        await hasta("se calla", segundos: 6) { self.timbre.suenan.isEmpty }
    }

    func testLaPaginaLaCalla() throws {
        _ = try sonar()
        timbre.callar("otra")
        XCTAssertEqual(timbre.suenan.count, 1)
        timbre.callar(id)
        XCTAssertTrue(timbre.suenan.isEmpty)
    }

    func testSinVozQuedanLosBotonesYAutoriza() async throws {
        try await Caseta.poner(id, ["voz": 404])
        await Galletas.poner("sb-prueba-auth-token", "vieja")
        let l = try sonar()
        timbre.contestarEnPrueba(l.uuid)
        let p = try XCTUnwrap(timbre.pantalla)
        await hasta("ofrece los botones") { p.aviso == "Autoriza o no con los botones." }
        try await Task.sleep(for: .milliseconds(500))
        foto("botones")
        timbre.responder(p, autoriza: true)
        await hasta("autoriza") { p.termino }
        XCTAssertEqual(p.aviso, "Entrada autorizada. La caseta ya lo sabe.")
        let r = try await Caseta.pidieron(id).filter { $0["ruta"] as? String == "/api/interfon/responder" }
        XCTAssertEqual(r.count, 1)
        XCTAssertEqual(r[0]["autoriza"] as? Bool, true)
        XCTAssertEqual(r[0]["origen"] as? String, "http://127.0.0.1:8787")
        XCTAssertTrue((r[0]["galletas"] as? String ?? "").contains("sb-prueba-auth-token=vieja"), "va con la sesión de la página: \(r[0]["galletas"] ?? "")")
        let galletas = await Galletas.leer()
        XCTAssertEqual(galletas.first { $0.name == "sb-prueba-auth-token" }?.value, "renovada", "guarda la sesión que renovó el servidor")
        await hasta("se quita sola", segundos: 5) { self.timbre.pantalla == nil }
        await hasta("y sigue en esa llamada") { Navegacion.unica.pagina?.webView?.url?.path == l.ruta }
    }

    func testSiNoHayRedDejaIntentarOtraVez() async throws {
        try await Caseta.poner(id, ["voz": 404, "responder": 503])
        let l = try sonar()
        timbre.contestarEnPrueba(l.uuid)
        let p = try XCTUnwrap(timbre.pantalla)
        await hasta("ofrece los botones") { p.voz == nil }
        timbre.responder(p, autoriza: false)
        await hasta("avisa que no salió") { p.aviso.hasPrefix("No se pudo enviar") && !p.enviando }
        try await Caseta.poner(id, ["voz": 404, "estado": "no_autorizada"])
        timbre.responder(p, autoriza: false)
        await hasta("ahora sí") { p.aviso == "Entrada no autorizada. La caseta ya lo sabe." }
    }

    func testSiYaContestaronLoDice() async throws {
        try await Caseta.poner(id, ["voz": 409, "resultado": "ya_contestada"])
        let l = try sonar()
        timbre.contestarEnPrueba(l.uuid)
        let p = try XCTUnwrap(timbre.pantalla)
        await hasta("lo dice") { p.termino }
        XCTAssertEqual(p.aviso, "Otra persona de tu casa ya está hablando con la caseta.")
        XCTAssertEqual(timbre.enCurso, 0)
    }

    func testSinSesionAbreCondomia() async throws {
        try await Caseta.poner(id, ["voz": 307])
        let l = try sonar()
        timbre.contestarEnPrueba(l.uuid)
        await hasta("quita la pantalla") { self.timbre.pantalla == nil }
        await hasta("abre la llamada en la página") { Navegacion.unica.pagina?.webView?.url?.path == l.ruta }
    }

    func testLaPruebaDelTimbreNoLlamaACondomia() async throws {
        let l = Llamada(prueba: 20)
        timbre.sonar(l)
        timbre.contestarEnPrueba(l.uuid)
        XCTAssertEqual(timbre.pantalla?.aviso, "El timbre funciona. Era una prueba, no se avisó a la caseta.")
        await hasta("termina sola", segundos: 6) { self.timbre.enCurso == 0 && self.timbre.pantalla == nil }
    }
}

extension Galletas {
    static func poner(_ nombre: String, _ valor: String) async {
        let almacen = WKWebsiteDataStore.default().httpCookieStore
        // La que puso el servidor en otra prueba es HttpOnly: no se deja cambiar por una que no lo es.
        for g in await almacen.allCookies() where g.name == nombre { await almacen.deleteCookie(g) }
        let g = HTTPCookie(properties: [.name: nombre, .value: valor, .domain: "127.0.0.1", .path: "/", .expires: Date(timeIntervalSinceNow: 3600)])!
        await almacen.setCookie(g)
    }
}
