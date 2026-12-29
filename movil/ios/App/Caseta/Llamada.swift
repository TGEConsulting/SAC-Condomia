import CryptoKit
import Foundation

/// Una llamada de la caseta, como llega en el aviso.
struct Llamada: Equatable {
    static let maxSegundos = 60

    let id: String
    let intento: String
    let titulo: String
    let cuerpo: String
    /// Reloj del propio iPhone (no la hora): la hora del celular puede estar mal.
    let vence: ContinuousClock.Instant
    /// Prueba del timbre: suena igual, pero no pregunta ni contesta nada a la caseta.
    let prueba: Bool

    private init(id: String, intento: String, titulo: String, cuerpo: String, segundos: Int, prueba: Bool) {
        self.id = id
        self.intento = intento
        self.titulo = titulo
        self.cuerpo = cuerpo
        self.prueba = prueba
        vence = .now + .seconds(min(segundos, Self.maxSegundos))
    }

    init(prueba segundos: Int) {
        self.init(id: "prueba", intento: UUID().uuidString, titulo: "Prueba de la caseta", cuerpo: "Así sonará cuando llamen de la caseta.", segundos: segundos, prueba: true)
    }

    /// Mismos datos que manda src/lib/push.ts. Nil si no es una llamada que deba sonar.
    init?(aviso d: [String: String]) {
        guard let segundos = Int(d["segundos"] ?? ""), segundos > 0 else { return nil }
        if d["prueba"] == "1" {
            self.init(prueba: segundos)
            return
        }
        guard let id = d["llamada"], Self.esId(id) else { return nil }
        self.init(id: id, intento: Self.o(d["intento"], "1"), titulo: Self.o(d["titulo"], "Llaman de la caseta"), cuerpo: d["cuerpo"] ?? "", segundos: segundos, prueba: false)
    }

    /// Cada intento de la caseta suena de nuevo, aunque sea la misma visita.
    var clave: String { "\(id)/\(intento)" }

    /// El iPhone identifica cada llamada con un UUID: sale de la clave, para que el mismo aviso repetido sea la misma llamada.
    var uuid: UUID {
        let b = Array(SHA256.hash(data: Data(clave.utf8)))
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }

    var ruta: String { prueba ? "/residente" : "/residente/interfon/\(id)" }
    var vencida: Bool { ContinuousClock.now >= vence }

    /// Lo que se lee en grande en la pantalla de llamadas: quién llega, sin la instrucción que lleva el aviso.
    var nombre: String {
        let quien = cuerpo.replacingOccurrences(of: "Toca para responder.", with: "").trimmingCharacters(in: CharacterSet(charactersIn: " ."))
        return prueba || quien.isEmpty ? titulo : "Caseta, \(quien.prefix(1).lowercased())\(quien.dropFirst())"
    }

    static func esId(_ t: String) -> Bool {
        t.range(of: "^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\\z", options: .regularExpression) != nil
    }

    private static func o(_ valor: String?, _ siFalta: String) -> String {
        guard let valor, !valor.isEmpty else { return siFalta }
        return valor
    }
}
