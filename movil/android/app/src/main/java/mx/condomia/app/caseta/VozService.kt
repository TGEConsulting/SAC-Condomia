package mx.condomia.app.caseta

import android.Manifest
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import androidx.annotation.VisibleForTesting
import androidx.core.app.ServiceCompat
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import io.livekit.android.room.participant.RemoteParticipant
import io.livekit.android.room.track.Track
import java.io.IOException
import kotlin.coroutines.resume
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import mx.condomia.app.MainActivity

/**
 * La conversación con la caseta. Empieza solo al contestar y termina al colgar, al no autorizar, si la caseta se va, al cerrar
 * Condomia o al acabarse el tiempo que dio el servidor. Autorizar no la corta. Sigue con la pantalla apagada. No graba nada y no
 * puede autorizar una entrada.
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
    /** Lo que se oye de la entrada de ahora: al salir para volver a entrar se deja de atender. */
    private var eventos: Job? = null
    /** Los hilos de micrófono que ya había antes de esta conversación: no son suyos. */
    private var ajenos = emptySet<Thread>()
    private var llamada: Llamada? = null
    private var fase = Fase.CONECTANDO
    private var seOye = false
    private var mudo = false
    private var sinPermiso = false
    /** La casa se conectó, pero su voz no salió, y por eso entra otra vez. */
    private var sinVoz = false
    /** La casa ya autorizó: siguen hablando, y la pantalla ya no ofrece los botones. */
    private var autorizada = false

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

    /**
     * A veces una conexión se queda esperando sin motivo a la vista: se intenta otra vez desde cero antes de darla por perdida. Volver a
     * entrar porque la voz no salió, o porque no llegó la de la caseta, no gasta ese segundo intento: esa entrada también puede quedarse
     * esperando.
     */
    private suspend fun conversar(url: String, pase: String) {
        intentos = 0
        sinVoz = false
        var sinOir = false
        var fallas = 0
        while (fallas < INTENTOS) {
            intentos++
            val yaSinVoz = sinVoz
            val s = conectar(url, pase, intentos, fallas == 0 && !yaSinVoz)
            if (llamada == null) return // si colgaron mientras tanto, ya no se intenta
            if (s != null) {
                if (sinOir || !seQuedaSinOir(s)) return
                sinOir = true
                fallas = 0
                fase = Fase.CONECTANDO
                avisar()
                soltarSala(s)
            } else if (sinVoz == yaSinVoz) fallas++
        }
        terminar(Fase.FALLO)
    }

    /**
     * La casa entró y la caseta ya está ahí con su micrófono, pero su voz no llega: la casa se quedaría en «Esperando a la caseta» hasta
     * colgar. Mientras la caseta no entra solo se espera. Ya autorizada no se vuelve a entrar: la caseta colgaría.
     */
    private suspend fun seQuedaSinOir(s: Room): Boolean {
        var desde = 0L
        while (llamada != null && fase == Fase.ESPERANDO && !autorizada) {
            val ahora = SystemClock.elapsedRealtime()
            when {
                vozLlega(s) -> pasarA(Fase.HABLANDO)
                microfonos(s).isEmpty() -> desde = 0L
                desde == 0L -> desde = ahora
                ahora - desde > LLEGA_MS -> {
                    Log.w(TAG, "No llega la voz de la caseta (intento $intentos): ${microfonos(s).map { "${it.sid} silenciada=${it.muted}" }}")
                    return true
                }
            }
            delay(250)
        }
        return false
    }

    private suspend fun conectar(url: String, pase: String, intento: Int, revisarVoz: Boolean): Room? {
        ajenos = hilosDeMicrofono()
        val s = LiveKit.create(applicationContext)
        // Las estadísticas que la librería manda a cada segundo pueden cancelar el envío del micrófono justo cuando empieza, y entonces la
        // caseta nunca oye a la casa (github.com/livekit/client-sdk-android/issues/1088). Nadie las usa.
        s.enableMetrics = false
        sala = s
        eventos = tareas.launch {
            s.events.collect { e ->
                when (e) {
                    is RoomEvent.TrackSubscribed -> if (vozLlega(s)) pasarA(Fase.HABLANDO)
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
            // Conectada no quiere decir que la voz de la casa salga. Si no sale, se entra otra vez: la caseta espera. Ya autorizada, la
            // caseta colgaría; y si ya se entró otra vez es mejor oír sin ser oído que nada.
            if (!sinPermiso && revisarVoz && !vozSale(s) && !autorizada) {
                sinVoz = true
                fase = Fase.CONECTANDO
                avisar()
                throw IOException("La voz de la casa no salió")
            }
            return s
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "No se pudo conectar la voz (intento $intento)", e)
            soltarSala(s)
            return null
        }
    }

    /** Sale para volver a entrar. */
    private fun soltarSala(s: Room) {
        eventos?.cancel()
        if (sala !== s) return
        sala = null
        val deOtros = ajenos
        // Primero sale y luego entra otra vez: si las dos entradas se cruzan, la casa puede quedarse en «Esperando a la caseta» con la
        // caseta adentro. Liberar la librería sí va aparte, para que el siguiente intento no espere.
        salir(s)
        CoroutineScope(Dispatchers.Main).launch { liberar(s, deOtros) }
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
        // Si todavía se estaba conectando, se espera a que pare antes de cerrar.
        val pendiente = conexion
        val deOtros = ajenos
        val c = applicationContext
        CoroutineScope(Dispatchers.Main.immediate).launch {
            soltarMicrofono(s) // de inmediato
            pendiente?.cancelAndJoin()
            salir(s)
            delay(1000) // la librería regresa el sonido a lo normal en otro hilo
            Tono.soltarLlamada(c)
            liberar(s, deOtros)
            Tono.soltarLlamada(c)
        }
    }

    /** Quien quita Condomia de las apps recientes cierra la app: también cuelga. La pantalla de la llamada no sale en esa lista. */
    override fun onTaskRemoved(quitada: Intent?) {
        if (quitada?.component?.className == MainActivity::class.java.name) terminar(Fase.TERMINO)
        super.onTaskRemoved(quitada)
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
        private const val ENTRA_MS = 8000L
        /** Lo que se espera a que empiece a salir la voz de la casa. Lo normal es menos de 2 segundos. */
        private const val SALE_MS = 6000L
        /** Lo que se espera a que llegue la voz de la caseta, desde que está adentro con su micrófono. Lo normal es menos de 2 segundos. */
        private const val LLEGA_MS = 6000L
        private const val URL = "url"
        private const val PASE = "pase"
        private const val SEGUNDOS = "segundos"
        private const val TAG = "Caseta"

        /** Cuántas veces ha intentado conectar la conversación de ahora. */
        @Volatile internal var intentos = 0
            private set
        /** Si la voz de la casa ya puede llegar al servicio de voz. Las pruebas lo cambian para fingir que no. */
        @VisibleForTesting
        internal var vozSale: suspend (Room) -> Boolean = ::esperarVoz
        /** Si ya llega la voz de la caseta. Las pruebas lo cambian para fingir que no. */
        @VisibleForTesting
        internal var vozLlega: (Room) -> Boolean = ::llegaVoz
        private var servicio: VozService? = null
        private var oyente: Oyente? = null

        private fun microfonos(s: Room) = s.remoteParticipants.values.flatMap { it.trackPublications.values }.filter { it.kind == Track.Kind.AUDIO }

        internal fun llegaVoz(s: Room): Boolean = microfonos(s).any { it.track != null }

        internal suspend fun esperarVoz(s: Room): Boolean = withTimeoutOrNull(SALE_MS) {
            while (!suspendCancellableCoroutine { k -> s.getPublisherRTCStats { r -> k.resume(r.statsMap.values.any { it.members["dtlsState"] == "connected" }) } }) delay(250)
            true
        } ?: false

        /** Se llama con la pantalla de la llamada abierta: Android solo presta el micrófono si la persona está viendo la app. */
        @JvmStatic
        fun hablar(c: Context, l: Llamada, p: Servidor.Pase) {
            c.startService(l.en(Intent(c, VozService::class.java)).putExtra(URL, p.url).putExtra(PASE, p.pase).putExtra(SEGUNDOS, p.segundos))
        }

        /** Así empieza el nombre que la librería de voz (WebRTC) le pone. Si cambia, VozTest lo dice. */
        private const val HILO_DEL_MICROFONO = "AudioRecordJava"
        /** Lo que se le da a la librería para terminar de cerrarse por su cuenta. En las pruebas tarda menos de medio segundo. */
        private const val REPOSO_MS = 3000L
        private const val SUELTA_MS = 10_000L

        internal fun hilosDeMicrofono(): Set<Thread> = Thread.getAllStackTraces().keys.filterTo(HashSet()) { it.name.startsWith(HILO_DEL_MICROFONO) }

        private fun soltarMicrofono(s: Room) {
            runCatching { s.localParticipant.getTrackPublication(Track.Source.MICROPHONE)?.track?.let { s.localParticipant.unpublishTrack(it) } }
        }

        /**
         * Sale de la conversación sin cerrar la app. El micrófono se suelta y la conversación se corta de inmediato; la librería de voz
         * se libera después, sin prisa. Al no autorizar, Condomia también saca a la casa desde el servidor, y entonces la librería ya se está
         * cerrando en otro hilo y no avisa cuándo termina: liberarla a la mitad, o con el micrófono entregando audio, cierra la app entera.
         * Si algo no termina, se queda sin liberar: ocupa un poco de memoria hasta que Android cierre la app, y nadie lo nota.
         */
        internal suspend fun cerrar(s: Room, ajenos: Set<Thread>) {
            salir(s)
            liberar(s, ajenos)
        }

        private fun salir(s: Room) {
            soltarMicrofono(s)
            runCatching { s.disconnect() }.onFailure { Log.w(TAG, "No se pudo salir de la conversación", it) }
        }

        private suspend fun liberar(s: Room, ajenos: Set<Thread>) = withContext(NonCancellable) {
            delay(REPOSO_MS)
            val termino = withTimeoutOrNull(SUELTA_MS) { while ((hilosDeMicrofono() - ajenos).isNotEmpty()) delay(50) }
            if (termino == null) Log.w(TAG, "El micrófono no terminó a tiempo; la voz se queda sin liberar")
            else runCatching { s.release() }.onFailure { Log.w(TAG, "No se pudo liberar la voz", it) }
        }

        @JvmStatic
        fun activa(l: Llamada): Boolean = servicio?.llamada?.clave() == l.clave()

        @JvmStatic
        fun hablando(): Boolean = servicio != null

        /** Si la casa ya autorizó en esta conversación. */
        @JvmStatic
        fun autorizada(l: Llamada): Boolean = activa(l) && servicio?.autorizada == true

        /** La casa autorizó mientras hablaba. Si la caseta todavía no había entrado, se le espera solo un momento. */
        @JvmStatic
        fun autorizar(l: Llamada) {
            val s = servicio?.takeIf { activa(l) } ?: return
            s.autorizada = true
            s.avisar()
            if (s.fase != Fase.HABLANDO) s.tareas.launch {
                delay(ENTRA_MS)
                if (s.fase != Fase.HABLANDO) s.terminar(Fase.TERMINO)
            }
        }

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
