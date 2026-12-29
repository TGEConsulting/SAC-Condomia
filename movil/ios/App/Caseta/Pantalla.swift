import SwiftUI

/// Una llamada contestada, mientras se ve en Condomia.
@MainActor
final class Pantalla: ObservableObject {
    let llamada: Llamada
    let uuid: UUID
    @Published var voz: Conversacion?
    @Published var aviso = ""
    @Published var enviando = false { didSet { if enviando { fallo = false } } }
    /// La respuesta no salió: eso importa más que cómo va la voz.
    @Published var fallo = false
    /// Ya se autorizó: no se vuelven a ofrecer los botones.
    @Published var decidida = false
    @Published private(set) var termino = false

    init(_ l: Llamada, uuid: UUID) {
        llamada = l
        self.uuid = uuid
    }

    func acabar(_ texto: String) {
        aviso = texto
        termino = true
    }
}

enum Colores {
    static let azul = Color(red: 0, green: 0x3A / 255, blue: 0x71 / 255)
    static let noche = Color(red: 0x13 / 255, green: 0x2C / 255, blue: 0x4B / 255)
    static let papel = Color(red: 0xF3 / 255, green: 0xF2 / 255, blue: 0xF2 / 255)
    static let verde = Color(red: 0x08 / 255, green: 0x7A / 255, blue: 0x37 / 255)
    static let rojo = Color(red: 0xB3 / 255, green: 0x26 / 255, blue: 0x1E / 255)
}

struct BotonGrande: ButtonStyle {
    var fondo: Color
    var letra: Color = .white
    @Environment(\.isEnabled) private var activo

    func makeBody(configuration c: Configuration) -> some View {
        c.label
            .font(.body.weight(.bold))
            .multilineTextAlignment(.center)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(fondo, in: RoundedRectangle(cornerRadius: 14))
            .foregroundStyle(letra)
            .opacity(!activo ? 0.5 : c.isPressed ? 0.8 : 1)
    }
}

struct PantallaLlamada: View {
    @ObservedObject var p: Pantalla

    var body: some View {
        VStack(spacing: 16) {
            ScrollView {
                VStack(spacing: 12) {
                    Image(systemName: "bell.fill").font(.largeTitle).foregroundStyle(Colores.azul).accessibilityHidden(true).padding(.top, 32)
                    Text(p.llamada.titulo).font(.title.weight(.bold)).accessibilityAddTraits(.isHeader)
                    Text(p.llamada.cuerpo.replacingOccurrences(of: " Toca para responder.", with: "")).font(.title3)
                    if let voz = p.voz { EstadoDeVoz(p: p, voz: voz) } else { Estado(texto: p.aviso) }
                }
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
            }
            if !p.termino {
                if let voz = p.voz { Controles(p: p, voz: voz) }
                if !p.decidida {
                    Button("Autorizar") { Timbre.unico.responder(p, autoriza: true) }.buttonStyle(BotonGrande(fondo: Colores.verde))
                    Button("No autorizar") { Timbre.unico.responder(p, autoriza: false) }.buttonStyle(BotonGrande(fondo: Colores.rojo))
                }
                if p.voz == nil {
                    Button("Seguir en Condomia") { Timbre.unico.salir(p) }.buttonStyle(BotonGrande(fondo: .white, letra: Colores.azul))
                }
            }
        }
        .disabled(p.enviando)
        .padding(20)
        .foregroundStyle(Colores.noche)
        .background(Colores.papel.ignoresSafeArea())
        .environment(\.colorScheme, .light)
    }
}

private struct Estado: View {
    var texto: String
    var body: some View {
        Text(texto).font(.headline).padding(.top, 8).accessibilityAddTraits(.updatesFrequently)
    }
}

private struct EstadoDeVoz: View {
    @ObservedObject var p: Pantalla
    @ObservedObject var voz: Conversacion

    var body: some View {
        Estado(texto: p.enviando || p.fallo || p.decidida || p.termino ? p.aviso : enQueVa)
        if voz.sinPermiso {
            Text("Escuchas a la caseta, pero no te oyen: falta el permiso del micrófono.").font(.subheadline)
        } else if voz.sinMicrofono {
            Text("Escuchas a la caseta, pero no te oyen: no se pudo abrir el micrófono.").font(.subheadline)
        }
    }

    private var enQueVa: String {
        switch voz.fase {
        case .conectando: return "Conectando la voz…"
        case .esperando: return "Esperando a la caseta…"
        case .hablando: return voz.seOye ? "Habla la caseta" : "Ya puedes hablar con la caseta"
        case .termino, .fallo: return p.aviso
        }
    }
}

private struct Controles: View {
    @ObservedObject var p: Pantalla
    @ObservedObject var voz: Conversacion

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            control(voz.mudo ? "Activar micrófono" : "Silenciarme", voz.mudo ? "mic.slash.fill" : "mic.fill", puesto: voz.mudo) { Timbre.unico.silenciar(p, !voz.mudo) }
                .disabled(voz.sinPermiso)
            control(voz.bocina ? "Quitar bocina" : "Bocina", "speaker.wave.2.fill", puesto: voz.bocina) { voz.usarBocina(!voz.bocina) }
            control("Colgar", "phone.down.fill", fondo: Colores.rojo) { Timbre.unico.colgar(p) }
        }
    }

    private func control(_ texto: String, _ icono: String, puesto: Bool = false, fondo: Color? = nil, _ hacer: @escaping () -> Void) -> some View {
        Button(action: hacer) {
            VStack(spacing: 6) {
                Image(systemName: icono)
                    .font(.title2)
                    .frame(width: 60, height: 60)
                    .background(fondo ?? (puesto ? Colores.azul : Color.white), in: Circle())
                    .foregroundStyle(fondo != nil || puesto ? Color.white : Colores.azul)
                Text(texto).font(.footnote.weight(.semibold)).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.plain)
    }
}
