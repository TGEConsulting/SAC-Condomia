package mx.condomia.app.caseta

import android.Manifest
import android.content.Context
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import io.livekit.android.LiveKit
import io.livekit.android.room.Room
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.coroutines.resume
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.junit.Test
import org.junit.runner.RunWith

/** TEMPORAL: entra a muchas conversaciones y cuenta en cuántas el audio propio nunca sale. */
@RunWith(AndroidJUnit4::class)
class EstresVozTest {
    private val ins = InstrumentationRegistry.getInstrumentation()
    private val c: Context = ins.targetContext

    @Test
    fun cuantasVecesNoSaleElAudio(): Unit = runBlocking {
        val a = InstrumentationRegistry.getArguments()
        val metricas = a.getString("metricas") == "si"
        val fin = SystemClock.elapsedRealtime() + a.getString("segundos", "240").toLong() * 1000
        ins.uiAutomation.grantRuntimePermission(c.packageName, Manifest.permission.RECORD_AUDIO)
        var van = 0
        var mudas = 0
        var fallidas = 0
        var lentas = 0
        while (SystemClock.elapsedRealtime() < fin) {
            val cual = "interfon-${UUID.randomUUID()}"
            val antes = VozService.hilosDeMicrofono()
            val salas = List(4) { LiveKit.create(c).apply { enableMetrics = metricas } }
            val r = salas.mapIndexed { i, s -> async { entra(s, pase(cual, "lado$i")) } }.awaitAll()
            for (ms in r) {
                van++
                if (ms == null) fallidas++ else if (ms < 0) mudas++ else if (ms > 4000) lentas++
            }
            if (r.any { it == null || it < 0 }) Log.w("Caseta", "ESTRES $cual: $r")
            salas.map { s -> async { VozService.cerrar(s, antes) } }.awaitAll()
        }
        Log.w("Caseta", "ESTRES métricas $metricas: van $van, sin audio $mudas, sin conexión $fallidas, lentas $lentas")
        Unit
    }

    /** Milisegundos hasta que el audio propio puede salir; -1 si no salió en 10 segundos; null si no conectó. */
    private suspend fun entra(s: Room, pase: String): Long? {
        val desde = SystemClock.elapsedRealtime()
        try {
            s.connect("ws://127.0.0.1:7880", pase)
            s.localParticipant.setMicrophoneEnabled(true)
        } catch (e: Exception) {
            return null
        }
        val sale = withTimeoutOrNull(10000) {
            while (!sale(s)) delay(200)
            true
        }
        return if (sale == null) -1 else SystemClock.elapsedRealtime() - desde
    }

    private suspend fun sale(s: Room): Boolean = suspendCancellableCoroutine { k ->
        s.getPublisherRTCStats { r -> k.resume(r.statsMap.values.any { it.type == "transport" && it.members["dtlsState"] == "connected" }) }
    }

    private fun pase(sala: String, quien: String): String {
        fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        val ahora = System.currentTimeMillis() / 1000
        val datos = "{\"iss\":\"devkey\",\"nbf\":${ahora - 60},\"exp\":${ahora + 180},\"sub\":\"$quien\",\"video\":{\"roomJoin\":true,\"room\":\"$sala\",\"canSubscribe\":true,\"canPublish\":true}}"
        val texto = b64("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".toByteArray()) + "." + b64(datos.toByteArray())
        val firma = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec("secret".toByteArray(), "HmacSHA256")) }.doFinal(texto.toByteArray())
        return "$texto.${b64(firma)}"
    }
}
