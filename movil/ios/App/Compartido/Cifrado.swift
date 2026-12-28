import CryptoKit
import Foundation

/**
 Abre los avisos que Condomia cierra para este iPhone. Apple los entrega, pero no puede leerlos. Es el mismo cifrado de los avisos del
 navegador y de la app de Android (RFC 8291 y RFC 8188, aes128gcm): el servidor lo hace en src/lib/firebase.ts.
 */
enum Cifrado {
    struct Ilegible: Error {} // sin la causa: podría citar el texto

    private static let punto = 65 // 0x04, x, y
    private static let encabezado = 16 + 4 + 1 + punto // sal, tamaño, largo de la clave y clave del servidor
    private static let sello = 16

    /// Falla si el aviso no se cerró con las claves de este iPhone o si alguien lo cambió en el camino.
    static func abrir(_ aviso: Data, con privada: P256.KeyAgreement.PrivateKey, auth: Data) throws -> String {
        let b = [UInt8](aviso)
        guard b.count > encabezado + sello, Int(b[20]) == punto else { throw Ilegible() }
        let sal = Data(b[0..<16]), servidor = Data(b[21..<encabezado]), cerrado = Data(b[encabezado...])
        // Condomia manda todo en una sola parte. Si no cabe en la que anuncia, no es de Condomia.
        let parte = b[16..<20].reduce(0) { $0 << 8 | Int($1) }
        guard cerrado.count <= parte else { throw Ilegible() }

        do {
            let secreto = try privada.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: servidor))
            let comun = secreto.hkdfDerivedSymmetricKey(
                using: SHA256.self,
                salt: auth,
                sharedInfo: Data("WebPush: info\0".utf8) + privada.publicKey.x963Representation + servidor,
                outputByteCount: 32
            )
            let clave = HKDF<SHA256>.deriveKey(inputKeyMaterial: comun, salt: sal, info: Data("Content-Encoding: aes128gcm\0".utf8), outputByteCount: 16)
            let vez = HKDF<SHA256>.deriveKey(inputKeyMaterial: comun, salt: sal, info: Data("Content-Encoding: nonce\0".utf8), outputByteCount: 12)
            let caja = try AES.GCM.SealedBox(
                nonce: AES.GCM.Nonce(data: vez.withUnsafeBytes { Data($0) }),
                ciphertext: cerrado.dropLast(sello),
                tag: cerrado.suffix(sello)
            )
            var abierto = try AES.GCM.open(caja, using: clave)
            while abierto.last == 0 { abierto.removeLast() } // relleno
            guard abierto.popLast() == 2, let texto = String(data: abierto, encoding: .utf8) else { throw Ilegible() } // 2: última parte
            return texto
        } catch {
            throw Ilegible()
        }
    }
}

extension Data {
    /// Como viajan las claves y los avisos: base64 para direcciones, sin relleno.
    init?(deWeb t: String) {
        let base = t.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        self.init(base64Encoded: base + String(repeating: "=", count: (4 - base.count % 4) % 4))
    }

    var paraWeb: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
