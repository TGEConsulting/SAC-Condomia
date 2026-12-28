import Foundation
import WebKit

/**
 Lo que la llamada le pregunta y le contesta a condomia.mx. Usa las mismas rutas que la app de Android y la sesión que la persona ya
 inició dentro de la app: aquí no se guarda ninguna contraseña ni llave.
 */
enum Servidor {
    /// Solo cambia en las pruebas, que nunca abren condomia.mx.
    static let base: URL = {
        #if DEBUG
        if let otra = ProcessInfo.processInfo.environment["CONDOMIA_BASE"].flatMap(URL.init(string:)) { return otra }
        #endif
        return URL(string: "https://condomia.mx")!
    }()

    enum Estado { case suena, perdida, terminada }
    enum Respuesta { case autorizada, noAutorizada, yaTermino, sinSesion }

    /// El permiso para entrar a una conversación, o por qué no se pudo contestar.
    struct Pase: Decodable {
        /// ok, ya_contestada, ya_respondida, cancelada, tarde, terminada, sin_voz o sin_sesion.
        var resultado: String
        var url: String?
        var pase: String?
        var segundos: Int?

        var listo: Bool { resultado == "ok" && url?.isEmpty == false && pase?.isEmpty == false }
    }

    struct SinRespuesta: Error {}

    /// ¿La llamada sigue sonando? No pide sesión: el celular tiene que callarse aunque la suya haya vencido.
    static func preguntar(_ llamada: String) async throws -> Estado {
        struct Contesta: Decodable { var suena: Bool; var perdida: Bool? }
        var c = URLComponents(url: base.appendingPathComponent("api/interfon/suena"), resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "id", value: llamada)]
        let (d, r) = try await red.data(for: URLRequest(url: c.url!, timeoutInterval: 2))
        guard (r as? HTTPURLResponse)?.statusCode == 200 else { throw SinRespuesta() }
        let e = try JSONDecoder().decode(Contesta.self, from: d)
        return e.suena ? .suena : e.perdida == true ? .perdida : .terminada
    }

    /// Manda la respuesta de la casa con la sesión de la app. La base comprueba que la persona viva en esa casa.
    static func responder(_ llamada: String, autoriza: Bool) async throws -> Respuesta {
        struct Contesta: Decodable { var estado: String? }
        let (codigo, d) = try await mandar("api/interfon/responder", ["llamada": llamada, "autoriza": autoriza])
        if sinSesion(codigo) { return .sinSesion }
        guard codigo == 200 else { throw SinRespuesta() }
        switch try JSONDecoder().decode(Contesta.self, from: d).estado {
        case "autorizada": return .autorizada
        case "no_autorizada": return .noAutorizada
        default: return .yaTermino
        }
    }

    /// Contesta para hablar. No autoriza nada: el servidor avisa a la caseta y da un pase que solo sirve para esta llamada.
    static func contestar(_ llamada: String) async throws -> Pase {
        let (codigo, d) = try await mandar("api/interfon/voz", ["llamada": llamada, "contestar": true])
        if sinSesion(codigo) { return Pase(resultado: "sin_sesion") }
        if codigo == 404 { return Pase(resultado: "sin_voz") }
        guard codigo == 200 || codigo == 409 else { throw SinRespuesta() }
        return (try? JSONDecoder().decode(Pase.self, from: d)) ?? Pase(resultado: "terminada")
    }

    /// proxy.ts manda a iniciar sesión con una redirección.
    private static func sinSesion(_ codigo: Int) -> Bool { codigo == 401 || (300..<400).contains(codigo) }

    private static func mandar(_ ruta: String, _ cuerpo: [String: Any]) async throws -> (Int, Data) {
        var p = URLRequest(url: base.appendingPathComponent(ruta), timeoutInterval: 8)
        p.httpMethod = "POST"
        p.httpBody = try JSONSerialization.data(withJSONObject: cuerpo)
        p.setValue("application/json", forHTTPHeaderField: "Content-Type")
        p.setValue(origen, forHTTPHeaderField: "Origin") // las rutas solo aceptan a la propia Condomia
        for (campo, valor) in HTTPCookie.requestHeaderFields(with: await Galletas.leer()) { p.setValue(valor, forHTTPHeaderField: campo) }
        let (d, r) = try await red.data(for: p)
        guard let r = r as? HTTPURLResponse else { throw SinRespuesta() }
        // El servidor pudo renovar la sesión: si no se guarda la nueva, la app quedaría con una que ya no sirve.
        await Galletas.guardar(r)
        return (r.statusCode, d)
    }

    private static var origen: String {
        let puerto = base.port.map { ":\($0)" } ?? ""
        return "\(base.scheme ?? "https")://\(base.host ?? "")\(puerto)"
    }

    private static let red: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage = nil
        c.httpShouldSetCookies = false
        c.urlCache = nil
        return URLSession(configuration: c, delegate: SinRedirigir(), delegateQueue: nil)
    }()

    private final class SinRedirigir: NSObject, URLSessionTaskDelegate {
        func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { nil }
    }
}

/// La sesión de Condomia vive en la página de la app. Aquí se lee y se pone al día, sin hacer una copia.
@MainActor
enum Galletas {
    /// Con la app cerrada, la llamada llega sin que haya una página: iOS solo entrega las galletas si hay una abierta.
    private static var pagina: WKWebView?

    static func preparar() {
        guard pagina == nil else { return }
        let p = WKWebView(frame: .zero)
        p.loadHTMLString("", baseURL: nil)
        pagina = p
    }

    private static var almacen: WKHTTPCookieStore { WKWebsiteDataStore.default().httpCookieStore }

    static func leer() async -> [HTTPCookie] {
        preparar()
        let host = Servidor.base.host ?? ""
        for _ in 0..<2 {
            // iOS a veces no contesta: no se puede quedar esperando, hay alguien en la entrada.
            if let todas = await conLimite(segundos: 3, { await almacen.allCookies() }) {
                return todas.filter { g in
                    let dominio = g.domain.hasPrefix(".") ? String(g.domain.dropFirst()) : g.domain
                    return (host == dominio || host.hasSuffix(".\(dominio)")) && (g.expiresDate ?? .distantFuture) > Date()
                }
            }
        }
        return []
    }

    static func guardar(_ r: HTTPURLResponse) async {
        guard let campos = r.allHeaderFields as? [String: String], let url = r.url else { return }
        for g in HTTPCookie.cookies(withResponseHeaderFields: campos, for: url) {
            if let vence = g.expiresDate, vence <= Date() { await almacen.deleteCookie(g) } else { await almacen.setCookie(g) }
        }
    }

    private static func conLimite<T: Sendable>(segundos: Double, _ f: @escaping @MainActor () async -> T) async -> T? {
        await withCheckedContinuation { listo in
            var entregado = false
            let entregar: @MainActor (T?) -> Void = { v in
                guard !entregado else { return }
                entregado = true
                listo.resume(returning: v)
            }
            Task { @MainActor in entregar(await f()) }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(segundos))
                entregar(nil)
            }
        }
    }
}
