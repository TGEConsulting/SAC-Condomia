import AVFoundation
import CallKit
import UIKit

/**
 Hace sonar una llamada con la pantalla de llamadas del iPhone y la calla cuando debe: al contestar o rechazar en este iPhone, cuando
 responde otra persona de la casa, cuando la caseta cancela o cuando se acaba el tiempo. El tono, silencio y No molestar los pone el iPhone.
 */
@MainActor
final class Timbre: NSObject, ObservableObject {
    static let unico = Timbre()

    /// Lo que se ve al contestar. La pantalla de llamadas del iPhone no deja poner los botones de autorizar.
    @Published private(set) var pantalla: Pantalla?

    private final class Curso {
        let llamada: Llamada
        var contestada = false
        var vigila: Task<Void, Never>?
        var voz: Conversacion?
        init(_ l: Llamada) { llamada = l }
    }

    private static let cada: Duration = .seconds(2)

    private var cursos: [UUID: Curso] = [:]
    /// Intentos que ya terminaron en este iPhone: el servidor repite el aviso y no deben volver a sonar.
    private var atendidas: [UUID] = []
    private let proveedor: CXProvider
    private let control = CXCallController()

    #if DEBUG
    /// Qué fue pasando con las llamadas, para entender una prueba que falla.
    private(set) var rastro: [String] = []
    #endif

    private func anotar(_ que: String) {
        #if DEBUG
        rastro.append(que)
        #endif
    }

    override private init() {
        let c = CXProviderConfiguration()
        c.supportsVideo = false
        c.maximumCallGroups = 1
        c.maximumCallsPerCallGroup = 1
        c.supportedHandleTypes = [.generic]
        // Quién visita la casa no se guarda en Recientes, que además se copia a los otros equipos de la persona.
        c.includesCallsInRecents = false
        proveedor = CXProvider(configuration: c)
        super.init()
        proveedor.setDelegate(self, queue: .main)
    }

    // MARK: - Llega una llamada

    /**
     Un aviso de llamada. Si `obliga`, iOS cierra la app que no le muestre una llamada, aunque ya no haga falta: entonces se muestra y
     se termina en el momento.
     */
    func llego(_ aviso: [AnyHashable: Any], obliga: Bool, listo: @escaping () -> Void) {
        let datos = try? Claves.guardadas()?.abrir(aviso)
        if let l = datos.flatMap(Llamada.init(aviso:)), !l.vencida, !atendidas.contains(l.uuid) {
            if cursos[l.uuid] == nil {
                sonar(l, listo: listo)
                return
            }
            // El mismo aviso repetido: con el mismo UUID, el iPhone no vuelve a sonar.
            if obliga {
                proveedor.reportNewIncomingCall(with: l.uuid, update: Self.datos(l.nombre)) { _ in listo() }
                return
            }
        } else if obliga {
            mostrarYTerminar(listo)
            return
        }
        listo()
    }

    func sonar(_ l: Llamada, listo: @escaping () -> Void = {}) {
        let c = Curso(l)
        cursos[l.uuid] = c
        Galletas.preparar()
        proveedor.reportNewIncomingCall(with: l.uuid, update: Self.datos(l.nombre)) { [weak self] error in
            listo()
            Task { @MainActor in
                self?.anotar("CallKit: \(error.map(String.init(describing:)) ?? "suena")")
                if let error { self?.noSono(c, error) }
            }
        }
        vigilar(c)
    }

    /// No molestar, o la persona bloqueó a Condomia: ahí callar es lo correcto.
    private func noSono(_ c: Curso, _ error: Error) {
        guard cursos[c.llamada.uuid] === c else { return }
        NSLog("Caseta: el iPhone no dejó sonar (%ld)", (error as NSError).code)
        quitar(c.llamada.uuid)
        avisarPerdida(c.llamada)
    }

    private static func datos(_ nombre: String) -> CXCallUpdate {
        let u = CXCallUpdate()
        u.remoteHandle = CXHandle(type: .generic, value: "Caseta")
        u.localizedCallerName = nombre
        u.hasVideo = false
        u.supportsDTMF = false
        u.supportsHolding = false
        u.supportsGrouping = false
        u.supportsUngrouping = false
        return u
    }

    private func mostrarYTerminar(_ listo: @escaping () -> Void) {
        let uuid = UUID()
        proveedor.reportNewIncomingCall(with: uuid, update: Self.datos("Llamada terminada")) { [proveedor] _ in
            proveedor.reportCall(with: uuid, endedAt: nil, reason: .remoteEnded)
            listo()
        }
    }

    /// Cada 2 segundos comprueba que la llamada siga en espera. Sin red sigue sonando: su tiempo la termina de todos modos.
    private func vigilar(_ c: Curso) {
        let l = c.llamada
        c.vigila = Task { [weak self] in
            while !Task.isCancelled {
                if l.vencida {
                    self?.dejoDeSonar(c, perdida: true)
                    return
                }
                if !l.prueba, let e = try? await Servidor.preguntar(l.id), e != .suena, !Task.isCancelled {
                    self?.dejoDeSonar(c, perdida: e == .perdida)
                    return
                }
                try? await Task.sleep(for: min(Self.cada, max(.milliseconds(50), ContinuousClock.now.duration(to: l.vence))))
            }
        }
    }

    private func dejoDeSonar(_ c: Curso, perdida: Bool) {
        let l = c.llamada
        guard cursos[l.uuid] === c, !c.contestada else { return }
        terminar(l.uuid, perdida ? .unanswered : .remoteEnded)
        if perdida { avisarPerdida(l) }
    }

    /// La persona ya la está atendiendo en la página de Condomia, o la página supo que alguien más respondió.
    func callar(_ llamada: String) {
        for (uuid, c) in cursos where c.llamada.id == llamada && !c.contestada { terminar(uuid, .answeredElsewhere) }
    }

    private func avisarPerdida(_ l: Llamada) {
        guard !l.prueba else { return }
        Avisador.local("Llamada perdida de la caseta", l.cuerpo, ruta: l.ruta) // el servidor todavía acepta la respuesta unos minutos
    }

    private func quitar(_ uuid: UUID) {
        cursos.removeValue(forKey: uuid)?.vigila?.cancel()
        atendidas = atendidas.suffix(49) + [uuid]
    }

    private func terminar(_ uuid: UUID, _ razon: CXCallEndedReason) {
        guard cursos[uuid] != nil else { return }
        anotar("terminar \(razon.rawValue)")
        quitar(uuid)
        proveedor.reportCall(with: uuid, endedAt: nil, reason: razon)
    }

    // MARK: - Se contestó

    private func contestar(_ uuid: UUID, _ accion: CXAnswerCallAction) {
        guard let c = cursos[uuid] else { return accion.fail() }
        c.contestada = true
        c.vigila?.cancel()
        let l = c.llamada
        let p = Pantalla(l, uuid: uuid)
        pantalla = p
        Conversacion.pedirSonido()
        if l.prueba {
            accion.fulfill()
            p.acabar("El timbre funciona. Era una prueba, no se avisó a la caseta.")
            despues(.seconds(2)) { $0.terminar(uuid, .remoteEnded) }
            return cerrar(p, abrir: false)
        }
        let voz = Conversacion()
        c.voz = voz
        p.voz = voz
        voz.alTerminar = { [weak self] _ in self?.colgaron(uuid, p) }
        Task {
            let pase = try? await Servidor.contestar(l.id)
            guard cursos[uuid] === c else { return accion.fail() } // colgaron antes de conectar
            guard let pase, pase.listo else {
                accion.fail()
                terminar(uuid, pase?.resultado == "ya_contestada" ? .answeredElsewhere : .failed)
                return noSePudo(p, pase?.resultado)
            }
            let conecto = await voz.conectar(url: pase.url!, pase: pase.pase!, segundos: pase.segundos ?? 180)
            guard cursos[uuid] === c else { return accion.fail() }
            if conecto { return accion.fulfill() } // ahora el iPhone enciende el sonido
            accion.fail()
            terminar(uuid, .failed)
            noSePudo(p, nil)
        }
    }

    private func noSePudo(_ p: Pantalla, _ resultado: String?) {
        p.voz = nil
        switch resultado {
        case "sin_sesion":
            if pantalla === p { pantalla = nil }
            Navegacion.abrir(p.llamada.ruta)
            recordar(p, "Inicia sesión en Condomia para responder.")
        case "ya_contestada":
            p.acabar("Otra persona de tu casa ya está hablando con la caseta.")
            cerrar(p, abrir: false)
        case "ya_respondida", "cancelada":
            p.acabar("Esta llamada ya terminó. No hace falta responder.")
            cerrar(p, abrir: false)
        case "sin_voz":
            p.aviso = "Autoriza o no con los botones."
            recordar(p, "Toca aquí para autorizar o no la entrada.")
        default:
            p.aviso = "No se pudo conectar la voz. Autoriza o no con los botones."
            recordar(p, "No se pudo conectar la voz. Toca aquí para autorizar o no la entrada.")
        }
    }

    /// La conversación terminó sola: la caseta colgó o se acabó el tiempo.
    private func colgaron(_ uuid: UUID, _ p: Pantalla) {
        terminar(uuid, .remoteEnded)
        sinVoz(p)
    }

    /// Colgar no decide nada: si falta autorizar, los botones siguen ahí.
    private func sinVoz(_ p: Pantalla) {
        if p.decidida, !p.termino {
            p.acabar("Entrada autorizada. La caseta ya lo sabe.")
            cerrar(p, abrir: true)
        } else if !p.termino {
            p.aviso = "La conversación terminó. Falta autorizar o no."
            recordar(p, "La conversación terminó. Toca aquí para autorizar o no la entrada.")
        }
        p.voz = nil
    }

    /// Con el iPhone bloqueado no se ve la pantalla de Condomia: que quede un aviso para llegar a ella.
    private func recordar(_ p: Pantalla, _ texto: String) {
        guard UIApplication.shared.applicationState != .active else { return }
        Avisador.local("Llamada de la caseta", texto, ruta: p.llamada.ruta)
    }

    // MARK: - Botones de la pantalla

    func colgar(_ p: Pantalla) {
        guard cursos[p.uuid] != nil else { return }
        // Se le pide al iPhone, para que su pantalla de llamadas quede igual.
        control.request(CXTransaction(action: CXEndCallAction(call: p.uuid))) { [weak self] error in
            guard error != nil else { return }
            Task { @MainActor in self?.seColgo(p.uuid) }
        }
    }

    func silenciar(_ p: Pantalla, _ callado: Bool) {
        control.request(CXTransaction(action: CXSetMutedCallAction(call: p.uuid, muted: callado))) { error in
            guard error != nil else { return }
            Task { @MainActor in p.voz?.silenciar(callado) }
        }
    }

    func responder(_ p: Pantalla, autoriza: Bool) {
        guard !p.enviando, !p.termino, !p.decidida else { return }
        p.enviando = true
        p.aviso = "Enviando…"
        Task {
            let r = try? await Servidor.responder(p.llamada.id, autoriza: autoriza)
            p.enviando = false
            switch r {
            case nil:
                p.aviso = "No se pudo enviar tu respuesta. Revisa tu conexión e intenta de nuevo."
                p.fallo = true
            case .autorizada:
                p.decidida = true
                if let voz = p.voz, voz.viva {
                    voz.autorizar()
                    p.aviso = "Entrada autorizada. La caseta ya lo sabe.\nPueden seguir hablando hasta que alguien cuelgue."
                } else {
                    p.acabar("Entrada autorizada. La caseta ya lo sabe.")
                    cerrar(p, abrir: true)
                }
            case .noAutorizada:
                p.acabar("Entrada no autorizada. La caseta ya lo sabe.")
                colgar(p)
                cerrar(p, abrir: true)
            case .yaTermino:
                p.acabar("Esta llamada ya terminó. No hace falta responder.")
                colgar(p)
                cerrar(p, abrir: false)
            case .sinSesion:
                p.acabar("Inicia sesión en Condomia para responder.")
                colgar(p)
                salir(p)
            }
        }
    }

    /// Dejarlo para después: la llamada sigue en Condomia, donde también se puede responder y volver a hablar.
    func salir(_ p: Pantalla) {
        if pantalla === p { pantalla = nil }
        Navegacion.abrir(p.llamada.ruta)
    }

    private func seColgo(_ uuid: UUID) {
        guard let c = cursos[uuid] else { return }
        anotar("se colgó")
        quitar(uuid)
        c.voz?.colgar()
        // Rechazar solo calla este iPhone: no le responde a la caseta.
        if c.contestada, let p = pantalla, p.uuid == uuid { sinVoz(p) }
    }

    /// Deja leer en qué quedó y se quita.
    private func cerrar(_ p: Pantalla, abrir: Bool) {
        despues(.milliseconds(2500)) { t in
            guard t.pantalla === p else { return }
            t.pantalla = nil
            if abrir { Navegacion.abrir(p.llamada.ruta) }
        }
    }

    private func despues(_ d: Duration, _ f: @escaping @MainActor (Timbre) -> Void) {
        Task { [weak self] in
            try? await Task.sleep(for: d)
            if let self { f(self) }
        }
    }

    #if DEBUG
    // Las pruebas no pueden tocar la pantalla de llamadas del iPhone.
    var suenan: [Llamada] { cursos.values.filter { !$0.contestada }.map(\.llamada) }
    var enCurso: Int { cursos.count }
    func contestarEnPrueba(_ uuid: UUID) { contestar(uuid, CXAnswerCallAction(call: uuid)) }
    func rechazarEnPrueba(_ uuid: UUID) { seColgo(uuid) }
    func sonidoEnPrueba() { cursos.values.first { $0.contestada }?.voz?.sonidoListo() }
    func limpiarEnPrueba() {
        for (uuid, c) in cursos {
            c.voz?.colgar()
            terminar(uuid, .remoteEnded)
        }
        pantalla = nil
        rastro = []
    }
    #endif
}

// MARK: - Lo que la persona hace en la pantalla de llamadas del iPhone

/// CallKit avisa en el hilo principal: así se le pidió en `setDelegate`.
extension Timbre: CXProviderDelegate {
    nonisolated func providerDidReset(_: CXProvider) {
        MainActor.assumeIsolated {
            anotar("CallKit empezó de nuevo")
            for uuid in Array(cursos.keys) { seColgo(uuid) }
        }
    }

    nonisolated func provider(_: CXProvider, perform a: CXAnswerCallAction) {
        MainActor.assumeIsolated {
            anotar("CallKit contesta")
            contestar(a.callUUID, a)
        }
    }

    nonisolated func provider(_: CXProvider, perform a: CXEndCallAction) {
        a.fulfill()
        #if targetEnvironment(simulator)
        // El iPhone simulado no tiene pantalla de llamadas: cuelga cada una apenas la acepta, sin que nadie toque nada.
        MainActor.assumeIsolated { anotar("el simulador colgó") }
        #else
        MainActor.assumeIsolated { seColgo(a.callUUID) }
        #endif
    }

    nonisolated func provider(_: CXProvider, perform a: CXSetMutedCallAction) {
        MainActor.assumeIsolated { cursos[a.callUUID]?.voz?.silenciar(a.isMuted) }
        a.fulfill()
    }

    nonisolated func provider(_: CXProvider, timedOutPerforming a: CXAction) {
        guard let a = a as? CXAnswerCallAction else { return }
        MainActor.assumeIsolated {
            guard let c = cursos[a.callUUID] else { return }
            anotar("CallKit no esperó")
            c.voz?.colgar()
            terminar(a.callUUID, .failed)
            if let p = pantalla, p.uuid == a.callUUID { noSePudo(p, nil) }
        }
    }

    nonisolated func provider(_: CXProvider, didActivate _: AVAudioSession) {
        MainActor.assumeIsolated {
            anotar("CallKit enciende el sonido")
            cursos.values.first { $0.contestada }?.voz?.sonidoListo()
        }
    }

    nonisolated func provider(_: CXProvider, didDeactivate _: AVAudioSession) {
        MainActor.assumeIsolated { Conversacion.sonidoApagado() }
    }
}
