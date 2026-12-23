package mx.condomia.app.caseta

import android.Manifest
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.ServiceCompat
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import io.livekit.android.room.participant.RemoteParticipant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * La conversación con la caseta. Empieza solo al contestar y termina al colgar, al responder, si la caseta se va o al acabarse
 * el tiempo que dio el servidor. Sigue con la pantalla apagada. No graba nada y no puede autorizar una entrada.
 */
class VozService : Service() {

    enum class Fase { CONECTANDO, ESPERANDO, HABLANDO, TERMINO, FALLO }

    interface Oyente {
        fun conversacion(llamada: Llamada, fase: Fase, seOye: Boolean, mudo: Boolean, sinPermiso: Boolean)
    }

    private val tareas = CoroutineScope(SupervisorJob() + Dispatchers.Main + CoroutineExceptionHandler { _, e ->
        Log.w(TAG, "Falló la voz", e)
        terminar(Fase.FALLO)
    })
    private var sala: Room? = null
    private var conexion: Job? = null
    private var llamada: Llamada? = null
    private var fase = Fase.CONECTANDO
    private var seOye = false
    private var mudo = false
    private var sinPermiso = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val nueva = Llamada.de(intent)
        if (intent == null || intent.action == COLGAR || nueva == null) {
            if (llamada != null) terminar(Fase.TERMINO) else stopSelf()
            return START_NOT_STICKY
        }
        if (llamada != null) return START_NOT_STICKY // ya hay una conversación: dos toques no abren dos
        servicio = this
        llamada = nueva
        sinPermiso = checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
        mudo = sinPermiso
        // Sin permiso de micrófono Android no deja usar este tipo de servicio: se escucha mientras la pantalla esté abierta.
        if (!sinPermiso) {
            val tipo = if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0
            ServiceCompat.startForeground(this, Avisos.HABLANDO, Avisos.hablando(this, nueva), tipo)
        }
        avisar()
        conexion = tareas.launch { conversar(intent.getStringExtra(URL).orEmpty(), intent.getStringExtra(PASE).orEmpty()) }
        tareas.launch {
            delay(intent.getIntExtra(SEGUNDOS, 0) * 1000L)
            terminar(Fase.TERMINO)
        }
        return START_NOT_STICKY
    }

    /** A veces la primera conexión se queda esperando sin motivo a la vista: se intenta otra vez desde cero antes de darla por perdida. */
    private suspend fun conversar(url: String, pase: String) {
        for (intento in 1..INTENTOS) {
            intentos = intento
            if (conectar(url, pase, intento) || llamada == null) return // si colgaron mientras tanto, ya no se intenta
        }
        terminar(Fase.FALLO)
    }

    private suspend fun conectar(url: String, pase: String, intento: Int): Boolean {
        val s = LiveKit.create(applicationContext)
        sala = s
        val eventos = tareas.launch {
            s.events.collect { e ->
                when (e) {
                    is RoomEvent.TrackSubscribed -> pasarA(Fase.HABLANDO)
                    is RoomEvent.ParticipantDisconnected, is RoomEvent.Disconnected -> terminar(Fase.TERMINO)
                    is RoomEvent.ActiveSpeakersChanged -> {
                        seOye = e.speakers.any { it is RemoteParticipant }
                        avisar()
                    }
                    else -> Unit
                }
            }
        }
        try {
            s.connect(url, pase)
            if (!sinPermiso) s.localParticipant.setMicrophoneEnabled(!mudo)
            pasarA(Fase.ESPERANDO) // pasa a hablar cuando llega el audio de la caseta
            return true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "No se pudo conectar la voz (intento $intento)", e)
            eventos.cancel()
            if (sala === s) {
                sala = null
                s.disconnect()
                s.release()
            }
            return false
        }
    }

    private fun pasarA(nueva: Fase) {
        if (llamada == null || (fase == Fase.HABLANDO && nueva == Fase.ESPERANDO)) return
        fase = nueva
        avisar()
    }

    private fun alternarMicrofono() {
        val s = sala ?: return
        if (sinPermiso) return
        tareas.launch {
            val quedaMudo = !mudo
            runCatching { s.localParticipant.setMicrophoneEnabled(!quedaMudo) }.onSuccess {
                mudo = quedaMudo
                avisar()
            }
        }
    }

    private fun avisar() {
        val l = llamada ?: return
        oyente?.conversacion(l, fase, seOye, mudo, sinPermiso)
    }

    private fun terminar(como: Fase) {
        if (llamada == null) return
        fase = como
        seOye = false
        avisar()
        llamada = null
        if (servicio === this) servicio = null
        cerrarSala()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun cerrarSala() {
        val s = sala ?: return
        sala = null
        s.disconnect() // suelta el micrófono de inmediato
        // Si todavía se estaba conectando, se espera a que pare antes de liberar la librería: hacerlo a la mitad cierra la app.
        val pendiente = conexion
        CoroutineScope(Dispatchers.Main).launch {
            pendiente?.cancelAndJoin()
            s.release()
        }
    }

    override fun onDestroy() {
        llamada = null
        if (servicio === this) servicio = null
        tareas.cancel()
        cerrarSala()
        super.onDestroy()
    }

    /** Solo se toca desde el hilo principal, igual que TimbreService. */
    companion object {
        const val COLGAR = "colgar"
        private const val INTENTOS = 2
        private const val URL = "url"
        private const val PASE = "pase"
        private const val SEGUNDOS = "segundos"
        private const val TAG = "Caseta"

        /** Cuántas veces ha intentado conectar la conversación de ahora. */
        @Volatile internal var intentos = 0
            private set
        private var servicio: VozService? = null
        private var oyente: Oyente? = null

        /** Se llama con la pantalla de la llamada abierta: Android solo presta el micrófono si la persona está viendo la app. */
        @JvmStatic
        fun hablar(c: Context, l: Llamada, p: Servidor.Pase) {
            c.startService(l.en(Intent(c, VozService::class.java)).putExtra(URL, p.url).putExtra(PASE, p.pase).putExtra(SEGUNDOS, p.segundos))
        }

        @JvmStatic
        fun activa(l: Llamada): Boolean = servicio?.llamada?.clave() == l.clave()

        @JvmStatic
        fun colgar() {
            servicio?.terminar(Fase.TERMINO)
        }

        @JvmStatic
        fun silenciar() {
            servicio?.alternarMicrofono()
        }

        @JvmStatic
        fun escuchar(o: Oyente) {
            oyente = o
            servicio?.avisar()
        }

        @JvmStatic
        fun dejarDeEscuchar(o: Oyente) {
            if (oyente === o) oyente = null
        }
    }
}
