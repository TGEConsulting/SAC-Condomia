@testable import App
import CryptoKit
import UserNotifications
import XCTest

/// Las claves y el primer texto son el ejemplo público del estándar (RFC 8291); los otros dos se cerraron con la librería del servidor.
enum Ejemplo {
    static let auth = Data(deWeb: "BTBZMqHH6r4Tts7J_aSIgg")!
    static let claves = try! Claves(guardadas: Data(deWeb: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94")! + auth)
    static let privada = try! P256.KeyAgreement.PrivateKey(rawRepresentation: Data(deWeb: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94")!)
    static let delEstandar = Data(deWeb: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN")!
    static let paquete = "jPhzzD2eutFF2wOGKplasgAAEABBBCTeIiUsG5uulprP3zX8-dPnW4OPA0pgwuqXiftOuth-CB8gWWUp41Uxr0jvrTVfS7f-mP2o44PzmxBDcEk2I8n68r3MudSacfrUqBvN7pcrK2ulEMJwN4ixrbh0w8R2ahb32zhW19Ds8zX0iPJi2u_7WNZbzIrRpT_3Webjlz3q0QDjTyZ9JOVi28o9fbDq0tKh4TWdkQFpuaYO2TqeknKyf9Eh0v3Ohc833g"
}

final class CifradoPruebas: XCTestCase {
    override func tearDown() { Claves.borrar() }

    func testAbreElEjemploDelEstandar() throws {
        XCTAssertEqual(try Cifrado.abrir(Ejemplo.delEstandar, con: Ejemplo.privada, auth: Ejemplo.auth), "When I grow up, I want to be a watermelon")
        XCTAssertEqual(Ejemplo.claves.p256dh, "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4")
    }

    func testNoAbreLoAlteradoNiLoDeOtroIphone() {
        var alterado = Ejemplo.delEstandar
        alterado[alterado.count - 1] ^= 1
        XCTAssertThrowsError(try Cifrado.abrir(alterado, con: Ejemplo.privada, auth: Ejemplo.auth), "alterado")
        XCTAssertThrowsError(try Cifrado.abrir(Ejemplo.delEstandar, con: .init(), auth: Ejemplo.auth), "de otro iPhone")
        XCTAssertThrowsError(try Cifrado.abrir(Ejemplo.delEstandar.prefix(90), con: Ejemplo.privada, auth: Ejemplo.auth), "incompleto")
        XCTAssertThrowsError(try Cifrado.abrir(Data(), con: Ejemplo.privada, auth: Ejemplo.auth), "vacío")
    }

    func testLasClavesSeCreanUnaVezYSeConservan() throws {
        Claves.borrar()
        XCTAssertNil(try Claves.guardadas())
        let una = try Claves.deEsteCelular(), otra = try Claves.deEsteCelular()
        XCTAssertEqual([una.p256dh, una.auth], [otra.p256dh, otra.auth])
        XCTAssertNotNil(una.p256dh.range(of: "^B[A-P][A-Za-z0-9_-]{85}$", options: .regularExpression), "como las pide celulares_app_cifrado.sql")
        XCTAssertNotNil(una.auth.range(of: "^[A-Za-z0-9_-]{22}$", options: .regularExpression))
        Claves.borrar()
        XCTAssertNotEqual(una.p256dh, try Claves.deEsteCelular().p256dh, "cada quien tiene las suyas")
    }

    /// Lo mismo que hace la extensión con la app cerrada.
    func testUnAvisoCifradoSeLee() {
        let llego = UNMutableNotificationContent()
        llego.title = "Condomia"
        llego.body = "Tienes un aviso de Condomia. Ábrelo para verlo."
        llego.userInfo = ["cifrado": Ejemplo.paquete]
        XCTAssertEqual(llego.abierto(con: Ejemplo.claves).title, "Llegó un paquete")
        XCTAssertNil(llego.abierto(con: Ejemplo.claves).userInfo["cifrado"])
        for claves in [nil, Claves()] {
            XCTAssertEqual(llego.abierto(con: claves).title, "Condomia", "sin sus claves se queda el texto general")
        }
        llego.userInfo = ["titulo": "Sin cifrar", "cuerpo": "No lo manda Condomia"]
        XCTAssertEqual(llego.abierto(con: Ejemplo.claves).title, "Condomia", "sin cifrar no se muestra")
    }

    func testSoloAbrePantallasDeCondomia() {
        XCTAssertEqual(Rutas.deCondomia("/residente/interfon/11111111-1111-4111-8111-111111111111"), "/residente/interfon/11111111-1111-4111-8111-111111111111")
        for mala in ["https://otra.test", "//otra.test", "/residente/../x", "/otra", "/residente?x=1", "", "/residente\n"] { XCTAssertNil(Rutas.deCondomia(mala), mala) }
    }
}
