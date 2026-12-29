import AVFoundation
import SwiftUI

/// Revisa los permisos y deja probar el timbre, sin caseta ni internet.
struct Ajustes: View {
    @Environment(\.scenePhase) private var fase
    @State private var avisos = false
    @State private var microfono = false
    @State private var probando = false
    let cerrar: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            ScrollView {
                VStack(spacing: 12) {
                    Text("Timbre de la caseta").font(.title.weight(.bold)).accessibilityAddTraits(.isHeader).padding(.top, 24)
                    Text(avisos && microfono ? "Este iPhone tiene los permisos para sonar como una llamada y hablar." : "Faltan permisos para recibir los avisos y para que puedas hablar.")
                    if probando { Text("Bloquea tu iPhone. En 10 segundos va a sonar.").font(.headline).padding(.top, 8) }
                }
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
            }
            if !avisos {
                Button("Permitir avisos") { Task { await Permisos.avisos(); await revisar() } }.buttonStyle(BotonGrande(fondo: Colores.azul))
            }
            if !microfono {
                Button("Permitir micrófono") { Task { await Permisos.microfono(); await revisar() } }.buttonStyle(BotonGrande(fondo: Colores.azul))
            }
            Button("Probar en 10 segundos", action: probar).buttonStyle(BotonGrande(fondo: Colores.verde)).disabled(probando)
            Button("Cerrar", action: cerrar).buttonStyle(BotonGrande(fondo: .white, letra: Colores.azul))
        }
        .padding(20)
        .foregroundStyle(Colores.noche)
        .background(Colores.papel.ignoresSafeArea())
        .environment(\.colorScheme, .light)
        .task { await revisar() }
        .onChange(of: fase) { _ in Task { await revisar() } } // al volver de los ajustes del iPhone
    }

    private func revisar() async {
        microfono = AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
        avisos = await Avisador.permitidos() // esta respuesta puede tardar
    }

    private func probar() {
        probando = true
        // Sin pedirlo, iOS detiene la app en cuanto se bloquea el iPhone y la prueba nunca sonaría.
        let tiempo = UIApplication.shared.beginBackgroundTask()
        Task {
            try? await Task.sleep(for: .seconds(10))
            probando = false
            Timbre.unico.sonar(Llamada(prueba: 20)) { UIApplication.shared.endBackgroundTask(tiempo) }
        }
    }
}
