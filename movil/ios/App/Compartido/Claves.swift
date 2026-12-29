import CryptoKit
import Foundation
import Security

/**
 Las claves de este iPhone para abrir sus avisos. Se crean aquí la primera vez y se guardan en el llavero del iPhone, sin copia en iCloud ni
 en respaldos. La privada nunca sale; las otras dos se le dan a Condomia para que cierre los avisos. Las comparten la app y la extensión
 de avisos (Avisos/), que es la que los abre cuando la app está cerrada.
 */
struct Claves {
    /// El único dato que viaja por Apple.
    static let cifrado = "cifrado"

    private let privada: P256.KeyAgreement.PrivateKey
    private let secreto: Data

    var p256dh: String { privada.publicKey.x963Representation.paraWeb }
    var auth: String { secreto.paraWeb }

    init() {
        privada = P256.KeyAgreement.PrivateKey()
        secreto = SymmetricKey(size: .bits128).withUnsafeBytes { Data($0) }
    }

    /// 32 bytes de la clave privada y 16 de `auth`.
    init(guardadas d: Data) throws {
        guard d.count == 48 else { throw Cifrado.Ilegible() }
        privada = try P256.KeyAgreement.PrivateKey(rawRepresentation: d.prefix(32))
        secreto = Data(d.suffix(16))
    }

    var paraGuardar: Data { privada.rawRepresentation + secreto }

    /// Los datos del aviso. Falla si viene sin cifrar: Condomia nunca los manda así.
    func abrir(_ aviso: [AnyHashable: Any]) throws -> [String: String] {
        guard let t = aviso[Self.cifrado] as? String, let d = Data(deWeb: t) else { throw Cifrado.Ilegible() }
        let texto = try Cifrado.abrir(d, con: privada, auth: secreto)
        guard let datos = try? JSONDecoder().decode([String: String].self, from: Data(texto.utf8)) else { throw Cifrado.Ilegible() }
        return datos
    }

    // MARK: - Llavero

    struct SinLlavero: Error { let estado: OSStatus }

    private static let lugar: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "mx.condomia.app.avisos", kSecAttrAccount: "claves"]

    /// Nil si nunca se crearon. Falla si están pero no se pueden leer: recién encendido el iPhone, hasta desbloquearlo la primera vez.
    static func guardadas() throws -> Claves? {
        var hallado: CFTypeRef?
        let estado = SecItemCopyMatching(lugar.merging([kSecReturnData: true]) { $1 } as CFDictionary, &hallado)
        if estado == errSecItemNotFound { return nil }
        guard estado == errSecSuccess, let d = hallado as? Data else { throw SinLlavero(estado: estado) }
        return try Claves(guardadas: d)
    }

    static func deEsteCelular() throws -> Claves {
        if let ya = try guardadas() { return ya }
        let nuevas = Claves()
        // Con la pantalla bloqueada también se tienen que poder leer: es cuando llega la llamada.
        let datos: [CFString: Any] = [kSecValueData: nuevas.paraGuardar, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        let estado = SecItemAdd(lugar.merging(datos) { $1 } as CFDictionary, nil)
        guard estado == errSecSuccess else { throw SinLlavero(estado: estado) }
        return nuevas
    }

    static func borrar() {
        SecItemDelete(lugar as CFDictionary)
    }
}
