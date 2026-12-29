@testable import App
import AVFoundation
import XCTest

/// Una conversación real contra un LiveKit de prueba en la misma computadora. La otra parte es caseta.mjs, que manda sonido.
@MainActor
final class VozPruebas: XCTestCase {
    private let timbre = Timbre.unico
    private var id = ""

    override func setUp() async throws {
        id = UUID().uuidString.lowercased()
        try await Caseta.poner(id, ["voz": 200])
    }

    override func tearDown() async throws {
        print("RASTRO \(name) \(timbre.rastro)")
        timbre.limpiarEnPrueba()
    }

    /// Contesta una llamada y espera a que la caseta esté del otro lado.
    private func hablar() async throws -> (Pantalla, Conversacion) {
        let l = try XCTUnwrap(Llamada(aviso: aviso(id)))
        timbre.sonar(l)
        try await Task.sleep(for: .milliseconds(500))
        timbre.contestarEnPrueba(l.uuid)
        let p = try XCTUnwrap(timbre.pantalla), v = try XCTUnwrap(p.voz)
        // La primera conexión en la Mac de las pruebas tarda mucho más que en un iPhone.
        await hasta("se conecta", segundos: 60) { v.fase != .conectando }
        XCTAssertEqual(v.fase, .esperando)
        try? AVAudioSession.sharedInstance().setActive(true) // en un iPhone lo hace la pantalla de llamadas
        timbre.sonidoEnPrueba()
        _ = try await Caseta.pedir("entra", ["llamada": id])
        await hasta("llega el sonido de la caseta", segundos: 40) { v.fase == .hablando }
        return (p, v)
    }

    func testHablanYSiguenDespuesDeAutorizar() async throws {
        let (p, v) = try await hablar()
        await hasta("se nota cuando habla la caseta", segundos: 15) { v.seOye }
        foto("hablando")
        try await Task.sleep(for: .seconds(5))
        let oye = try await Caseta.pedir("oye", ["llamada": id])
        print("MICROFONO fallo=\(v.falloDelMicrofono ?? "ninguno") caseta=\(oye)")
        // Sin el micrófono de mentira del flujo no hay nada que oír.
        if AVAudioSession.sharedInstance().isInputAvailable { XCTAssertGreaterThan(oye["muestras"] as? Int ?? 0, 0, "la caseta recibe el micrófono de la casa") }
        timbre.responder(p, autoriza: true)
        await hasta("autoriza") { p.decidida }
        try await Task.sleep(for: .seconds(9))
        XCTAssertEqual(v.fase, .hablando, "autorizar no corta")
        XCTAssertTrue(timbre.pantalla === p)
        foto("autorizada")
        _ = try await Caseta.pedir("sale", ["llamada": id])
        await hasta("termina cuando cuelga la caseta") { v.fase == .termino }
        XCTAssertEqual(p.aviso, "Entrada autorizada. La caseta ya lo sabe.")
        await hasta("y sigue en Condomia", segundos: 6) { self.timbre.pantalla == nil }
    }

    func testColgarNoDecideNada() async throws {
        let (p, v) = try await hablar()
        timbre.colgar(p)
        await hasta("cuelga") { v.fase == .termino }
        await hasta("quedan los botones") { p.voz == nil && !p.termino }
        XCTAssertEqual(p.aviso, "La conversación terminó. Falta autorizar o no.")
        let r = try await Caseta.pidieron(id)
        XCTAssertFalse(r.contains { $0["ruta"] as? String == "/api/interfon/responder" })
    }

    func testNoAutorizarCorta() async throws {
        try await Caseta.poner(id, ["voz": 200, "estado": "no_autorizada"])
        let (p, v) = try await hablar()
        timbre.responder(p, autoriza: false)
        await hasta("corta") { v.fase == .termino && p.termino }
        XCTAssertEqual(p.aviso, "Entrada no autorizada. La caseta ya lo sabe.")
    }

    func testSeAcabaElTiempo() async throws {
        try await Caseta.poner(id, ["voz": 200, "segundos": 20])
        let (_, v) = try await hablar()
        await hasta("termina sola", segundos: 30) { v.fase == .termino }
    }

    func testSinServicioDeVozQuedanLosBotones() async throws {
        try await Caseta.poner(id, ["voz": 200, "url": "ws://127.0.0.1:9"])
        let l = try XCTUnwrap(Llamada(aviso: aviso(id)))
        timbre.sonar(l)
        timbre.contestarEnPrueba(l.uuid)
        let p = try XCTUnwrap(timbre.pantalla)
        await hasta("lo dice", segundos: 45) { p.aviso == "No se pudo conectar la voz. Autoriza o no con los botones." }
        XCTAssertNil(p.voz)
    }
}
