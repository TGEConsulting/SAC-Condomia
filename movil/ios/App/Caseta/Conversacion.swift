import AVFoundation
import LiveKit

/**
 La conversación con la caseta. Empieza solo al contestar y termina al colgar, al no autorizar, si la caseta se va o al acabarse el tiempo
 que dio el servidor. Autorizar no la corta. No graba nada y no puede autorizar una entrada.

 El sonido lo enciende y lo apaga el iPhone (CallKit), no la librería de voz: se conecta primero y el micrófono se abre cuando el iPhone avisa.
 */
@MainActor
final class Conversacion: ObservableObject {
    enum Fase { case conectando, esperando, hablando, termino, fallo }

    @Published private(set) var fase = Fase.conectando
    @Published private(set) var seOye = false
    @Published private(set) var mudo = false
    @Published private(set) var sinPermiso = false
    /// El micrófono no abrió: oye a la caseta, pero no lo oyen.
    @Published private(set) var sinMicrofono = false
    @Published private(set) var bocina = false
    /// La casa ya autorizó: siguen hablando, y la pantalla ya no ofrece los botones.
    @Published private(set) var autorizada = false

    /// Terminó por su cuenta: la caseta colgó, se acabó el tiempo o falló.
    var alTerminar: (Fase) -> Void = { _ in }

    var viva: Bool { fase != .termino && fase != .fallo }

    private static let intentos = 2
    private static let entra: Duration = .seconds(8)
    private static let intentosDeMicrofono = 3

    private var sala: Room?
    private var oyente: Oyente?
    private var limite: Task<Void, Never>?
    private var conSonido = false
    private var publicado = false
    #if DEBUG
    private(set) var falloDelMicrofono: String?
    #endif
    private var cambioDeSalida: NSObjectProtocol?

    /// Al abrir la app, antes de cualquier llamada: la librería no toca el sonido del iPhone hasta que CallKit lo entregue.
    static func prepararSonido() {
        AudioManager.shared.audioSession.isAutomaticConfigurationEnabled = false
        try? AudioManager.shared.setEngineAvailability(.none)
    }

    /// Justo antes de aceptar la llamada: así la entrega el iPhone lista para hablar, por el auricular o por el manos libres.
    static func pedirSonido() {
        try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat)
    }

    /// Falso si no se pudo conectar. A veces la primera conexión se queda esperando: se intenta otra vez desde cero.
    func conectar(url: String, pase: String, segundos: Int) async -> Bool {
        sinPermiso = AVCaptureDevice.authorizationStatus(for: .audio) != .authorized
        mudo = sinPermiso
        limite = Task { [weak self] in
            try? await Task.sleep(for: .seconds(segundos))
            if !Task.isCancelled { self?.terminar(.termino) }
        }
        for _ in 0..<Self.intentos {
            let o = Oyente(self)
            let s = Room(delegate: o)
            sala = s
            oyente = o
            do {
                try await s.connect(url: url, token: pase)
                guard viva, sala === s else { return false } // colgaron mientras tanto
                if fase == .conectando { fase = .esperando } // pasa a hablar cuando llega el audio de la caseta
                vigilarSalida()
                await abrirMicrofono()
                return true
            } catch {
                if sala === s { sala = nil }
                // Primero sale y luego entra otra vez: si las dos entradas se cruzan, la casa se queda esperando con la caseta adentro.
                await s.disconnect()
                guard viva else { return false }
            }
        }
        limite?.cancel()
        fase = .fallo
        return false
    }

    /// CallKit encendió el sonido.
    func sonidoListo() {
        conSonido = true
        try? AudioManager.shared.setEngineAvailability(sinPermiso ? AudioEngineAvailability(isInputAvailable: false, isOutputAvailable: true) : .default)
        Task { await abrirMicrofono() }
    }

    static func sonidoApagado() {
        try? AudioManager.shared.setEngineAvailability(.none)
    }

    private func abrirMicrofono() async {
        guard conSonido, !sinPermiso, !publicado, let s = sala, s.connectionState == .connected else { return }
        publicado = true
        for _ in 0..<Self.intentosDeMicrofono {
            do {
                try await s.localParticipant.setMicrophone(enabled: !mudo)
                return
            } catch {
                NSLog("Caseta: no abrió el micrófono (%@)", String(describing: error))
                #if DEBUG
                falloDelMicrofono = String(describing: error)
                #endif
                try? await Task.sleep(for: .seconds(1))
                guard viva, sala === s else { return }
            }
        }
        publicado = false
        sinMicrofono = true
    }

    func silenciar(_ callado: Bool) {
        guard !sinPermiso, viva else { return }
        mudo = callado
        guard publicado, let s = sala else { return } // si todavía no se abre, se abrirá como quedó
        Task { try? await s.localParticipant.setMicrophone(enabled: !callado) }
    }

    func usarBocina(_ si: Bool) {
        try? AVAudioSession.sharedInstance().overrideOutputAudioPort(si ? .speaker : .none)
    }

    /// La casa autorizó mientras hablaba. Si la caseta todavía no había entrado, se le espera solo un momento.
    func autorizar() {
        autorizada = true
        guard fase != .hablando else { return }
        Task { [weak self] in
            try? await Task.sleep(for: Self.entra)
            if let self, self.fase != .hablando { self.terminar(.termino) }
        }
    }

    func colgar() {
        alTerminar = { _ in } // ya lo sabe quien cuelga
        terminar(.termino)
    }

    private func terminar(_ como: Fase) {
        guard viva else { return }
        fase = como
        seOye = false
        limite?.cancel()
        if let cambioDeSalida { NotificationCenter.default.removeObserver(cambioDeSalida) }
        cambioDeSalida = nil
        if let s = sala {
            sala = nil
            Task { await s.disconnect() }
        }
        alTerminar(como)
    }

    private func vigilarSalida() {
        guard cambioDeSalida == nil else { return }
        cambioDeSalida = NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.bocina = AVAudioSession.sharedInstance().currentRoute.outputs.contains { $0.portType == .builtInSpeaker }
            }
        }
    }

    fileprivate func paso(_ e: Evento, en s: Room) {
        guard sala === s else { return } // de un intento anterior
        switch e {
        case .entroAudio: if viva { fase = .hablando }
        case .seFue: terminar(.termino)
        case let .hablan(caseta): seOye = caseta
        }
    }

    fileprivate enum Evento { case entroAudio, seFue, hablan(Bool) }

    /// LiveKit avisa desde sus propios hilos.
    private final class Oyente: RoomDelegate, @unchecked Sendable {
        private weak var dueno: Conversacion?
        init(_ d: Conversacion) { dueno = d }

        private func pasar(_ e: Evento, _ s: Room) {
            Task { @MainActor [weak dueno] in dueno?.paso(e, en: s) }
        }

        func room(_ room: Room, participant _: RemoteParticipant, didSubscribeTrack _: RemoteTrackPublication) { pasar(.entroAudio, room) }
        func room(_ room: Room, participantDidDisconnect _: RemoteParticipant) { pasar(.seFue, room) }
        func room(_ room: Room, didDisconnectWithError _: LiveKitError?) { pasar(.seFue, room) }
        func room(_ room: Room, didUpdateSpeakingParticipants quienes: [Participant]) { pasar(.hablan(quienes.contains { $0 is RemoteParticipant }), room) }
    }
}
