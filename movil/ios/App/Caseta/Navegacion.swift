import Capacitor
import SwiftUI
import WebKit

/// Qué se ve encima de la página, y a qué pantalla de Condomia hay que ir.
@MainActor
final class Navegacion: ObservableObject {
    static let unica = Navegacion()

    @Published var ajustes = false
    /// Tapa la pantalla mientras llega la página.
    @Published fileprivate(set) var abriendo = true
    @Published fileprivate(set) var tarda = false

    fileprivate(set) weak var pagina: Pagina?
    /// La app se está abriendo: se va ahí en cuanto haya página.
    private var pendiente: String?

    static func abrir(_ ruta: String) {
        guard let ruta = Rutas.deCondomia(ruta) else { return }
        guard let p = unica.pagina else {
            unica.pendiente = ruta
            return
        }
        p.ir(ruta)
    }

    fileprivate func primera(_ p: Pagina) -> String {
        pagina = p
        defer { pendiente = nil }
        return pendiente ?? "/panel"
    }

    func otraVez() {
        tarda = false
        pagina?.ir("/panel")
    }
}

/// Condomia tal como está en condomia.mx. Lo propio del iPhone (la llamada de la caseta) se le agrega con `CasetaPlugin`.
final class Pagina: CAPBridgeViewController {
    private static let paciencia: Duration = .seconds(12)
    private var carga: NSKeyValueObservation?
    private var espera: Task<Void, Never>?

    override func instanceDescriptor() -> InstanceDescriptor {
        let d = super.instanceDescriptor()
        d.serverURL = Servidor.base.absoluteString + Navegacion.unica.primera(self)
        // Capacitor compara el principio de la ruta: sin esto, todo lo que no sea /panel se abriría en Safari.
        d.allowedNavigationHostnames = [Servidor.base.host ?? ""]
        d.handleApplicationNotifications = false // las atiende Avisador
        return d
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(CasetaPlugin())
        webView?.allowsBackForwardNavigationGestures = true
        carga = webView?.observe(\.isLoading) { [weak self] pagina, _ in
            MainActor.assumeIsolated { self?.cambio(cargando: pagina.isLoading) }
        }
    }

    private func cambio(cargando: Bool) {
        let n = Navegacion.unica
        espera?.cancel()
        guard cargando else {
            n.abriendo = false
            return
        }
        guard n.abriendo else { return }
        espera = Task {
            try? await Task.sleep(for: Self.paciencia)
            if !Task.isCancelled { n.tarda = true }
        }
    }

    func ir(_ ruta: String) {
        guard let u = URL(string: Servidor.base.absoluteString + ruta) else { return }
        webView?.load(URLRequest(url: u))
    }
}

struct Raiz: View {
    @ObservedObject private var n = Navegacion.unica
    @ObservedObject private var timbre = Timbre.unico

    var body: some View {
        ZStack {
            CapacitorView().ignoresSafeArea()
            if n.abriendo { Abriendo(n: n) }
            if let p = timbre.pantalla { PantallaLlamada(p: p) }
        }
        .sheet(isPresented: $n.ajustes) { Ajustes { n.ajustes = false } }
    }
}

private struct Abriendo: View {
    @ObservedObject var n: Navegacion

    var body: some View {
        VStack(spacing: 20) {
            if n.tarda {
                Text("Está tardando más de lo normal. Revisa tu internet.")
                Button("Volver a intentar", action: n.otraVez).buttonStyle(BotonGrande(fondo: Colores.azul))
            } else {
                ProgressView()
                Text("Abriendo Condomia…")
            }
        }
        .multilineTextAlignment(.center)
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .foregroundStyle(Colores.noche)
        .background(Colores.papel.ignoresSafeArea())
        .environment(\.colorScheme, .light)
    }
}
