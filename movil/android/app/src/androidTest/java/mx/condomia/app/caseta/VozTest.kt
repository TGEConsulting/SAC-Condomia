package mx.condomia.app.caseta

import android.Manifest
import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.livekit.android.LiveKit
import io.livekit.android.audio.AudioBufferCallback
import io.livekit.android.room.Room
import io.livekit.android.room.track.LocalAudioTrack
import io.livekit.android.room.track.RemoteAudioTrack
import io.livekit.android.room.track.Track
import java.net.HttpURLConnection
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import java.util.regex.Pattern
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.sin
import kotlinx.coroutines.runBlocking
import livekit.org.webrtc.AudioTrackSink
import mx.condomia.app.MainActivity
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Contestar y hablar, contra un LiveKit de prueba en 127.0.0.1:7880 (`livekit-server --dev`). La caseta es otra conexión real. */
@RunWith(AndroidJUnit4::class)
class VozTest {

    private val ins = InstrumentationRegistry.getInstrumentation()
    private val c: Context = ins.targetContext
    private val cel = UiDevice.getInstance(ins)
    private val nm = c.getSystemService(NotificationManager::class.java)
    private val caseta = CasetaSimulada()
    private val id = UUID.randomUUID().toString()
    private var sala: Room? = null
    /** Los hilos de micrófono de la caseta simulada, que vive en la misma app que la casa. */
    private var suyos = emptySet<Thread>()

    /** Si algo falla, qué se veía en ese momento: corre antes de limpiar. */
    private fun <T> viendo(que: String, prueba: () -> T): T = try {
        prueba()
    } catch (e: Throwable) {
        val textos = runCatching { cel.findObjects(By.text(Pattern.compile("(?s).+"))).mapNotNull { o -> runCatching { o.text }.getOrNull() } }.getOrDefault(emptyList())
        Log.i("Pantalla", "$que: ${textos.joinToString(" | ")}")
        Log.i("Pantalla", cel.executeShellCommand("dumpsys activity activities").lines().filter { "Resumed" in it || "* Task" in it || "Hist " in it }.joinToString("\n"))
        throw e
    }

    @Before
    fun preparar() {
        Servidor.usar(caseta.base())
        ins.uiAutomation.grantRuntimePermission(c.packageName, Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33) ins.uiAutomation.grantRuntimePermission(c.packageName, Manifest.permission.POST_NOTIFICATIONS)
        cel.wakeUp()
        cel.executeShellCommand("wm dismiss-keyguard")
        cel.pressHome()
        SystemClock.sleep(500)
    }

    @After
    fun limpiar() {
        ins.runOnMainSync { VozService.colgar() }
        TimbreService.terminar(id)
        sala?.let { s -> runBlocking { VozService.cerrar(s, VozService.hilosDeMicrofono() - suyos) } }
        caseta.close()
        SystemClock.sleep(1000)
    }

    @Test
    fun autorizaYSiguenHablandoHastaQueLaCasaCuelga() {
        daPase()
        entraLaCaseta()
        contesta()
        conVoz()
        assertNull("deja de sonar", aviso(Avisos.SONANDO))
        assertNotNull("sigue como llamada en curso", aviso(Avisos.HABLANDO))
        assertTrue("no autoriza al contestar", caseta.respuestas.isEmpty())
        val peticion = caseta.contestadas.single()
        assertTrue(peticion, peticion.contains("\"llamada\":\"$id\"") && peticion.contains("\"contestar\":true") && peticion.contains("Origin: ${caseta.base()}"))

        assertNotNull("se oye a la caseta", texto("Habla la caseta", 15000))
        val recibido = oirALaCasa()
        espera("que a la caseta le llegue el audio de la casa", 15000) { recibido.get() > 50 }

        cel.findObject(By.text("Silenciarme")).click()
        assertNotNull(cel.wait(Until.findObject(By.text("Activar micrófono")), 5000))
        espera("que el micrófono quede en silencio", 5000) { sala!!.remoteParticipants.values.first().getTrackPublication(Track.Source.MICROPHONE)!!.muted }

        cel.findObject(By.text("Autorizar")).click()
        assertNotNull(texto("Entrada autorizada", 5000))
        assertEquals(1, caseta.respuestas.size)
        assertNotNull(texto("Entrada autorizada.*Pueden seguir hablando", 3000))
        assertNull("ya no ofrece decidir", cel.findObject(By.text("Autorizar")))
        assertNull(cel.findObject(By.text("No autorizar")))
        cel.findObject(By.text("Activar micrófono")).click()
        val antes = recibido.get()
        SystemClock.sleep(6000) // más de lo que tardaba en quitarse la pantalla
        espera("que la caseta siga oyendo a la casa", 10000) { recibido.get() > antes + 50 }
        assertNotNull("sigue como llamada en curso", aviso(Avisos.HABLANDO))

        // Se sale a otra app y vuelve desde el aviso de llamada en curso.
        Log.i("Pantalla", "sale a Inicio")
        cel.pressHome()
        SystemClock.sleep(1000)
        assertFalse("fuera de la pantalla sigue hablando", sala!!.remoteParticipants.isEmpty())
        cel.openNotification()
        val enCurso = By.textStartsWith("En llamada con la caseta")
        assertNotNull("el aviso de llamada en curso", cel.wait(Until.findObject(enCurso), 8000))
        SystemClock.sleep(1500) // que termine de bajar
        Log.i("Pantalla", "toca el aviso de llamada en curso")
        cel.findObject(enCurso).click()
        viendo("al volver") { assertNotNull("al volver sigue autorizada", texto("Entrada autorizada.*Pueden seguir hablando", 8000)) }
        SystemClock.sleep(1000)
        assertNull("y sin los botones", cel.findObject(By.text("Autorizar")))

        cel.findObject(By.text("Colgar")).click()
        espera("que la casa salga de la conversación", 8000) { sala!!.remoteParticipants.isEmpty() }
        espera("que se quite el aviso de llamada en curso", 3000) { aviso(Avisos.HABLANDO) == null }
        assertNotNull("al colgar sigue en Condomia", condomia(10000))
        assertEquals("colgar no responde otra vez", 1, caseta.respuestas.size)
    }

    @Test
    fun autorizaYLaCasetaCuelga() {
        autorizaHablando()
        sala!!.disconnect()
        espera("que suelte el micrófono", 10000) { aviso(Avisos.HABLANDO) == null }
        assertNotNull("sigue en Condomia", condomia(10000))
    }

    @Test
    fun autorizaYSeAcabaElTiempo() {
        autorizaHablando(segundos = 14)
        espera("que la casa salga al acabarse el tiempo", 20000) { sala!!.remoteParticipants.isEmpty() }
        espera("que suelte el micrófono", 3000) { aviso(Avisos.HABLANDO) == null }
    }

    /** Condomia sigue en las apps recientes durante la llamada, y quien la quita de ahí cuelga: la caseta no se queda hablando sola. */
    @Test
    fun siCierraCondomiaCuelga() {
        abreCondomia()
        autorizaHablando()
        val tarea = c.getSystemService(ActivityManager::class.java).appTasks.firstOrNull { it.taskInfo?.baseIntent?.component?.className == MainActivity::class.java.name }
        viendo("apps recientes") { assertNotNull("Condomia sigue en las apps recientes", tarea) }
        tarea!!.finishAndRemoveTask()
        espera("que la casa salga", 10000) { sala!!.remoteParticipants.isEmpty() }
        espera("que suelte el micrófono", 3000) { aviso(Avisos.HABLANDO) == null }
    }

    /** La caseta nunca entró: tras autorizar no se queda esperándola. */
    @Test
    fun autorizaSinQueLaCasetaEntre() {
        daPase()
        contesta()
        assertNotNull(texto("Esperando a la caseta", 20000))
        cel.findObject(By.text("Autorizar")).click()
        assertNotNull(texto("Entrada autorizada", 5000))
        espera("que suelte el micrófono", 12000) { aviso(Avisos.HABLANDO) == null }
        assertNotNull("sigue en Condomia", condomia(10000))
    }

    private fun autorizaHablando(segundos: Int = 120) {
        daPase(segundos)
        entraLaCaseta()
        contesta()
        conVoz()
        cel.findObject(By.text("Autorizar")).click()
        assertNotNull(texto("Entrada autorizada.*Pueden seguir hablando", 5000))
        SystemClock.sleep(4000)
        assertFalse("siguen hablando", sala!!.remoteParticipants.isEmpty())
        assertNotNull(aviso(Avisos.HABLANDO))
    }

    /**
     * Con la versión anterior de Condomia, al autorizar el servidor cierra la conversación en el servicio de voz mientras la app
     * también la usa (terminarVoz en src/lib/voz.ts). Al no autorizar sigue siendo así. Si chocan, Android cierra la app entera y
     * esta prueba se corta.
     */
    @Test
    fun autorizaRapidoConLaAppCerrada() {
        autorizaALosCincoSegundos(0)
        assertNotNull("sigue en Condomia", condomia(10000))
    }

    @Test
    fun autorizaRapidoConLaAppAbierta() {
        abreCondomia()
        autorizaALosCincoSegundos(60)
        assertNotNull("sigue en Condomia", condomia(10000))
    }

    @Test
    fun autorizaRapidoConLaAppAtras() {
        abreCondomia()
        cel.pressHome()
        autorizaALosCincoSegundos(250)
        assertNotNull("sigue en Condomia", condomia(10000))
    }

    @Test
    fun autorizaRapidoConElCelularBloqueado() {
        cel.sleep()
        SystemClock.sleep(1500)
        autorizaALosCincoSegundos(20)
        assertNull("la pantalla de la llamada se quita", texto("Entrada autorizada", 0))
    }

    private fun conVoz(ms: Long = 20000) = viendo("sin voz") { assertNotNull("se puede hablar", texto("Ya puedes hablar|Habla la caseta", ms)) }

    private fun abreCondomia() {
        caseta.pagina = "<!doctype html><html><head><title>Condomia</title></head><p>Panel de prueba</p>"
        c.startActivity(Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
        assertNotNull("abre Condomia", condomia(15000))
        SystemClock.sleep(1000)
    }

    private fun condomia(ms: Long) = cel.wait(Until.findObject(By.pkg(c.packageName).clazz("android.webkit.WebView")), ms)

    private fun autorizaALosCincoSegundos(cuelgaA: Long) {
        val bloqueado = !cel.isScreenOn
        daPase()
        entraLaCaseta()
        caseta.alResponder = Runnable {
            SystemClock.sleep(cuelgaA)
            cierraLaSala()
        }
        if (bloqueado) contestaEnLaPantalla() else contesta()
        conVoz()
        SystemClock.sleep(4000)
        cel.findObject(By.text("Autorizar")).click()
        assertNotNull(texto("Entrada autorizada", 5000))
        assertEquals(1, caseta.respuestas.size)
        espera("que el servicio de voz cierre la conversación", 8000) { sala!!.state == Room.State.DISCONNECTED }
        SystemClock.sleep(4000) // si algo quedó a medias, Android cierra la app en este rato
    }

    /** Lo mismo que terminarVoz: borra la sala, y el servicio saca a los dos lados. */
    private fun cierraLaSala() {
        val c = URL("${SERVIDOR.replace("ws", "http")}/twirp/livekit.RoomService/DeleteRoom").openConnection() as HttpURLConnection
        c.requestMethod = "POST"
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json")
        c.setRequestProperty("Authorization", "Bearer ${firmado("\"video\":{\"roomCreate\":true}")}")
        c.outputStream.use { it.write("{\"room\":\"interfon-$id\"}".toByteArray()) }
        Log.i("Caseta", "Condomia cerró la conversación: ${c.responseCode}")
    }

    @Test
    fun sigueHablandoConLaPantallaApagadaYPuedeColgar() {
        daPase()
        entraLaCaseta()
        contesta()
        conVoz()
        cel.sleep()
        SystemClock.sleep(6000)
        assertFalse("la casa sigue en la conversación", sala!!.remoteParticipants.isEmpty())
        val recibido = oirALaCasa()
        espera("que siga llegando audio con la pantalla apagada", 10000) { recibido.get() > 50 }
        cel.wakeUp()
        cel.executeShellCommand("wm dismiss-keyguard")
        cel.wait(Until.findObject(By.text("Colgar")), 8000).click()
        assertNotNull("colgar no decide nada", texto("La conversación terminó", 5000))
        assertNotNull(cel.findObject(By.text("Autorizar").enabled(true)))
        assertTrue(caseta.respuestas.isEmpty())
        espera("que la casa salga", 8000) { sala!!.remoteParticipants.isEmpty() }
    }

    @Test
    fun siLaCasetaCuelgaLoDice() {
        daPase()
        entraLaCaseta()
        contesta()
        conVoz()
        sala!!.disconnect()
        assertNotNull(texto("La conversación terminó", 10000))
        espera("que suelte el micrófono", 3000) { aviso(Avisos.HABLANDO) == null }
    }

    /** Recién terminada una conversación, la siguiente visita también suena, con el celular bloqueado. */
    @Test
    fun despuesDeHablarLaSiguienteLlamadaSuena() {
        autorizaHablando()
        runBlocking { VozService.cerrar(sala!!, VozService.hilosDeMicrofono() - suyos) }
        sala = null
        espera("que suelte el micrófono", 10000) { aviso(Avisos.HABLANDO) == null }
        val audio = c.getSystemService(AudioManager::class.java)
        // La caseta de la prueba vive en la misma app: al salir primero, la casa regresaba el sonido a «en llamada» y ahí se quedaba.
        espera("que Android deje de estar en llamada", 15000) { audio.mode == AudioManager.MODE_NORMAL }
        cel.sleep()
        SystemClock.sleep(3000)
        val otra = UUID.randomUUID().toString()
        AvisosService.atender(c, mapOf("llamada" to otra, "intento" to "1", "segundos" to "40", "titulo" to "Llaman de la caseta", "cuerpo" to "Otra visita", "voz" to "1"))
        try {
            espera("el tono de la segunda llamada", 10000) { Tono.seOye(c) }
            SystemClock.sleep(6000)
            assertTrue("sigue sonando", Tono.seOye(c))
        } finally {
            TimbreService.terminar(otra)
        }
    }

    @Test
    fun seAcabaElTiempoParaHablar() {
        daPase(segundos = 8)
        entraLaCaseta()
        contesta()
        assertNotNull(texto("La conversación terminó", 20000))
    }

    @Test
    fun siOtraPersonaContestoNoEntra() {
        caseta.codigoVoz = "409 Conflict"
        caseta.cuerpoVoz = "{\"resultado\":\"ya_contestada\"}"
        contesta()
        assertNotNull(texto("Otra persona de tu casa", 8000))
        assertNull(aviso(Avisos.HABLANDO))
    }

    @Test
    fun siLaVozNoEstaActivaQuedanLosBotones() {
        contesta()
        assertNotNull(texto("Autoriza o no con los botones", 8000))
        assertNotNull(cel.findObject(By.text("Autorizar").enabled(true)))
        assertNull(cel.findObject(By.text("Contestar y hablar")))
    }

    @Test
    fun siLaVozFallaQuedanLosBotones() {
        caseta.codigoVoz = "200 OK"
        caseta.cuerpoVoz = "{\"resultado\":\"ok\",\"url\":\"ws://127.0.0.1:9\",\"pase\":\"x\",\"segundos\":60}"
        contesta()
        assertNotNull(texto("No se pudo conectar la voz", 40000))
        assertNotNull(cel.wait(Until.findObject(By.text("Autorizar").enabled(true)), 3000))
    }

    /** Una red que corta el primer intento: la voz entra en el segundo, sin que la persona haga nada. */
    @Test
    fun siLaPrimeraConexionFallaLoIntentaOtraVez() {
        daPase()
        entraLaCaseta()
        ServerSocket(0).use { puerta ->
            thread {
                runCatching {
                    while (true) {
                        val app = puerta.accept()
                        if (VozService.intentos < 2) app.close() else thread { runCatching { llevarALiveKit(app) } }
                    }
                }
            }
            caseta.cuerpoVoz = caseta.cuerpoVoz.replace(SERVIDOR, "ws://127.0.0.1:${puerta.localPort}")
            contesta()
            assertNotNull("entra en el segundo intento", texto("Ya puedes hablar|Habla la caseta", 40000))
            assertEquals(2, VozService.intentos)
        }
    }

    /** Conectada, pero la voz de la casa no sale: entra otra vez y entonces la caseta sí la oye. */
    @Test
    fun siLaVozDeLaCasaNoSaleEntraOtraVez() {
        daPase()
        entraLaCaseta()
        VozService.vozSale = { VozService.esperarVoz(it) && VozService.intentos > 1 }
        try {
            contesta()
            espera("el segundo intento", 20000) { VozService.intentos == 2 }
            conVoz(40000) // esta entrada también puede quedarse esperando 10 segundos, y entonces entra a la tercera
            val recibido = oirALaCasa()
            espera("que la caseta oiga a la casa", 15000) { recibido.get() > 50 }
        } finally {
            VozService.vozSale = VozService::esperarVoz
        }
    }

    /** Conectada y con la caseta adentro, pero la voz de la caseta no llega: entra otra vez en lugar de quedarse esperándola. */
    @Test
    fun siLaVozDeLaCasetaNoLlegaEntraOtraVez() {
        daPase()
        entraLaCaseta()
        VozService.vozLlega = { VozService.llegaVoz(it) && VozService.intentos > 1 }
        try {
            contesta()
            assertNotNull("sin su voz, la espera", texto("Esperando a la caseta.*", 20000))
            espera("el segundo intento", 25000) { VozService.intentos >= 2 }
            conVoz(40000)
            val recibido = oirALaCasa()
            espera("que la caseta oiga a la casa", 15000) { recibido.get() > 50 }
        } finally {
            VozService.vozLlega = VozService::llegaVoz
        }
    }

    /** La voz no salió y, al volver a entrar, falla la conexión: todavía queda un intento. */
    @Test
    fun siAlVolverAEntrarFallaLaConexionLoIntentaOtraVez() {
        daPase()
        entraLaCaseta()
        VozService.vozSale = { false }
        try {
            ServerSocket(0).use { puerta ->
                thread {
                    runCatching {
                        while (true) {
                            val app = puerta.accept()
                            if (VozService.intentos == 2) app.close() else thread { runCatching { llevarALiveKit(app) } }
                        }
                    }
                }
                caseta.cuerpoVoz = caseta.cuerpoVoz.replace(SERVIDOR, "ws://127.0.0.1:${puerta.localPort}")
                contesta()
                espera("el tercer intento", 40000) { VozService.intentos == 3 }
                conVoz(40000)
                val recibido = oirALaCasa()
                espera("que la caseta oiga a la casa", 15000) { recibido.get() > 50 }
            }
        } finally {
            VozService.vozSale = VozService::esperarVoz
        }
    }

    private fun llevarALiveKit(app: Socket) {
        val livekit = Socket("127.0.0.1", 7880)
        thread {
            runCatching { app.getInputStream().copyTo(livekit.getOutputStream()) }
            livekit.close()
        }
        runCatching { livekit.getInputStream().copyTo(app.getOutputStream()) }
        app.close()
    }

    private fun llega() =
        AvisosService.atender(c, mapOf("llamada" to id, "intento" to "1", "segundos" to "40", "titulo" to "Llaman de la caseta", "cuerpo" to "Visita: Persona de Prueba", "voz" to "1"))

    /** Con el celular bloqueado, la llamada sale en toda la pantalla y se contesta ahí. */
    private fun contestaEnLaPantalla() {
        llega()
        val boton = cel.wait(Until.findObject(By.text("Contestar y hablar").enabled(true)), 15000)
        assertNotNull("la llamada sobre el bloqueo", boton)
        boton.click()
    }

    /** Llega la llamada y se toca «Contestar» en el aviso, como con cualquier llamada. */
    private fun contesta() {
        llega()
        val contestar = By.text(Pattern.compile("(?s).*(Answer|Contestar|Responder).*", Pattern.CASE_INSENSITIVE))
        assertNotNull("el aviso con Contestar", cel.wait(Until.findObject(contestar), 10000))
        SystemClock.sleep(1500) // que termine de bajar: a media animación el toque cae donde ya no está
        cel.findObject(contestar).click()
    }

    private fun daPase(segundos: Int = 120) {
        caseta.codigoVoz = "200 OK"
        caseta.cuerpoVoz = "{\"resultado\":\"ok\",\"url\":\"$SERVIDOR\",\"pase\":\"${pase("casa")}\",\"segundos\":$segundos}"
    }

    private suspend fun casetaConectada(): Room {
        val s = LiveKit.create(c)
        s.enableMetrics = false
        sala = s
        s.connect(SERVIDOR, pase("caseta"))
        return s
    }

    /** El vigilante: entra a la misma conversación y su micrófono emite algo parecido a una voz. */
    private fun entraLaCaseta() = runBlocking {
        val antes = VozService.hilosDeMicrofono()
        // La caseta de verdad es un navegador. Esta usa la librería de la app, así que se cuida de sus dos fallas igual que VozService:
        // sin estadísticas, y otro intento si la conexión se queda esperando (6 de unas 9,900 en las repeticiones del 28 dic 2026) o si se
        // conecta pero su voz no sale (una vez en Android 17: la casa se quedó en «Esperando a la caseta», como debe ser).
        var intento = 1
        while (true) {
            try {
                casetaConectada().localParticipant.setMicrophoneEnabled(true)
                check(VozService.esperarVoz(sala!!)) { "La voz de la caseta de la prueba no salió" }
                break
            } catch (e: Exception) {
                if (intento++ == 3) throw e
                Log.w("Caseta", "La caseta de la prueba entra otra vez", e)
                VozService.cerrar(sala!!, antes)
            }
        }
        val s = sala!!
        espera("el micrófono de la caseta", 10000) { (VozService.hilosDeMicrofono() - antes).isNotEmpty() }
        suyos = VozService.hilosDeMicrofono() - antes
        val pista = s.localParticipant.getTrackPublication(Track.Source.MICROPHONE)!!.track as LocalAudioTrack
        pista.setAudioBufferCallback(object : AudioBufferCallback {
            var n = 0L
            var fase = 0.0

            /** Sílabas graves, parecidas al habla: un tono fijo se trata como ruido y se quita. */
            fun muestra(hz: Int): Short {
                val t = n++.toDouble() / hz
                val silaba = (t * 4) % 1
                fase += 2 * PI * (130 + 40 * sin(t * 2.3) + 25 * sin(t * 7.1)) / hz
                val v = if (silaba < 0.77) (1..18).sumOf { sin(it * fase) / it } * sin(PI * silaba / 0.77) else 0.0
                return (v.coerceIn(-1.5, 1.5) * 14000).toInt().toShort()
            }

            override fun onBuffer(buffer: ByteBuffer, audioFormat: Int, channelCount: Int, sampleRate: Int, bytesRead: Int, captureTimeNs: Long): Long {
                val muestras = buffer.order(ByteOrder.nativeOrder()).asShortBuffer()
                for (cuadro in 0 until bytesRead / 2 / channelCount) {
                    val m = muestra(sampleRate)
                    for (canal in 0 until channelCount) muestras.put(cuadro * channelCount + canal, m)
                }
                return captureTimeNs
            }
        })
    }

    /** Cuenta los pedazos de audio que le van llegando a la caseta desde la app. */
    private fun oirALaCasa(): AtomicInteger {
        val cuantos = AtomicInteger()
        var pista: RemoteAudioTrack? = null
        espera("la pista de la casa", 10000) {
            pista = sala!!.remoteParticipants.values.firstOrNull()?.getTrackPublication(Track.Source.MICROPHONE)?.track as? RemoteAudioTrack
            pista != null
        }
        pista!!.addSink(AudioTrackSink { _, _, _, _, _, _ -> cuantos.incrementAndGet() })
        return cuantos
    }

    /** Un pase como el de src/lib/voz.ts, firmado con las llaves públicas de `livekit-server --dev`. */
    private fun pase(quien: String) =
        firmado("\"sub\":\"$quien\",\"video\":{\"roomJoin\":true,\"room\":\"interfon-$id\",\"canSubscribe\":true,\"canPublish\":true,\"canPublishSources\":[\"microphone\"],\"canPublishData\":false}")

    private fun firmado(permiso: String): String {
        fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        val ahora = System.currentTimeMillis() / 1000
        val datos = "{\"iss\":\"devkey\",\"nbf\":${ahora - 60},\"exp\":${ahora + 180},$permiso}"
        val texto = b64("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".toByteArray()) + "." + b64(datos.toByteArray())
        val firma = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec("secret".toByteArray(), "HmacSHA256")) }.doFinal(texto.toByteArray())
        return "$texto.${b64(firma)}"
    }

    private fun texto(empieza: String, ms: Long) = cel.wait(Until.findObject(By.text(Pattern.compile("(?s)($empieza).*"))), ms)

    private fun aviso(cual: Int): Notification? = nm.activeNotifications.firstOrNull { it.tag == null && it.id == cual }?.notification

    private fun espera(que: String, ms: Long, listo: () -> Boolean) {
        val fin = SystemClock.elapsedRealtime() + ms
        while (!listo()) {
            assertTrue("No pasó a tiempo: $que", SystemClock.elapsedRealtime() < fin)
            SystemClock.sleep(100)
        }
    }

    private companion object {
        const val SERVIDOR = "ws://127.0.0.1:7880"
    }
}
