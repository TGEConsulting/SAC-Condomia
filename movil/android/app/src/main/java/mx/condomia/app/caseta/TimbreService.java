package mx.condomia.app.caseta;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.ServiceCompat;
import java.io.IOException;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import mx.condomia.app.R;

/**
 * Hace sonar una llamada y la calla cuando debe: al contestar o rechazar en este celular, cuando responde otra persona de la
 * casa, cuando la caseta cancela o cuando se acaba el tiempo. Vive lo que dura la llamada, 60 segundos como mucho.
 */
public class TimbreService extends Service {

    static final String SONAR = "sonar";
    static final String RECHAZAR = "rechazar";
    private static final String ESPERA = "espera";

    enum Fin { RECHAZADA, RESPONDIDA, CONTESTADA, TERMINADA, PERDIDA }

    interface Oyente {
        void termino(Llamada llamada, Fin fin);
    }

    private static final long CADA_MS = 2000;
    /** Lo que tarda el tono en empezar, con margen: Android 16 lo retrasa 0.7 segundos a propósito. */
    private static final long REVISAR_TONO_MS = 3000;
    private static final String TAG = "Caseta";

    /** Solo se tocan desde el hilo principal. */
    @Nullable private static Llamada actual;
    @Nullable private static Oyente oyente;
    @Nullable private static TimbreService servicio;
    /** Intentos que ya terminaron en este celular: el servidor repite el aviso y no deben volver a sonar. */
    private static final Set<String> atendidas = new LinkedHashSet<>();

    private final Handler reloj = new Handler(Looper.getMainLooper());
    private ExecutorService red;
    private PowerManager.WakeLock despierto;
    /** La persona ya la está viendo: no hay que volver a poner el tono. */
    private boolean callada;

    /** Hace sonar una llamada recién llegada. Desde un aviso urgente, Android lo permite aunque la app esté cerrada. */
    static void sonar(Context c, Llamada l) {
        iniciar(c, l, 0);
    }

    static void probar(Context c, int esperaSeg, int duracionSeg) {
        iniciar(c, Llamada.dePrueba(esperaSeg + duracionSeg), esperaSeg);
    }

    private static void iniciar(Context c, Llamada l, int esperaSeg) {
        new Handler(Looper.getMainLooper()).post(() -> {
            if (l.vencida() || atendidas.contains(l.clave())) return;
            if (actual != null && actual.clave().equals(l.clave())) return; // aviso repetido de la que ya suena
            Intent i = l.en(new Intent(c, TimbreService.class).setAction(SONAR)).putExtra(ESPERA, esperaSeg);
            try {
                c.startForegroundService(i);
            } catch (IllegalStateException e) {
                // Android no dejó sonar seguido con la app cerrada (el aviso llegó sin prioridad): suena una vez.
                Log.w(TAG, "No se pudo iniciar el timbre", e);
                Avisos.sonarUnaVez(c, l);
            }
        });
    }

    /** La caseta canceló o alguien de la casa respondió: lo avisa el servidor. */
    static void terminar(String id) {
        new Handler(Looper.getMainLooper()).post(() -> {
            if (actual != null && actual.id.equals(id) && servicio != null) servicio.acabar(Fin.TERMINADA);
        });
    }

    static void escuchar(Oyente o) {
        oyente = o;
    }

    static void dejarDeEscuchar(Oyente o) {
        if (oyente == o) oyente = null;
    }

    static boolean activa(Llamada l) {
        return actual != null && actual.clave().equals(l.clave());
    }

    /** La persona ya está viendo la llamada: deja de sonar, pero se sigue vigilando si alguien más responde. */
    static void callar(Llamada l) {
        if (servicio == null || !activa(l)) return;
        servicio.callada = true;
        servicio.enPrimerPlano(false);
    }

    static void respondida(Llamada l) {
        atender(l);
        if (servicio != null && activa(l)) servicio.acabar(Fin.RESPONDIDA);
    }

    /** Se contestó en este celular y empieza la conversación: desde aquí la cuida VozService. */
    static void contestada(Llamada l) {
        atender(l);
        if (servicio != null && activa(l)) servicio.acabar(Fin.CONTESTADA);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        servicio = this;
        red = Executors.newSingleThreadExecutor();
        Avisos.crearCanales(this);
        despierto = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "condomia:caseta");
        despierto.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Llamada l = Llamada.de(intent);
        String accion = intent == null ? null : intent.getAction();
        if (l != null && RECHAZAR.equals(accion)) {
            atender(l);
            if (activa(l)) acabar(Fin.RECHAZADA);
            else if (actual == null) stopSelf();
            return START_NOT_STICKY;
        }
        if (l == null) {
            if (actual == null) stopSelf();
            return START_NOT_STICKY;
        }
        if (atendidas.contains(l.clave()) && !activa(l)) { // terminó justo mientras se iniciaba
            if (actual != null) return START_NOT_STICKY;
            actual = l;
            enPrimerPlano(false); // Android lo exige aunque ya no haga falta
            acabar(Fin.TERMINADA);
            return START_NOT_STICKY;
        }
        // Llega otra visita mientras suena una: suena la nueva y la anterior queda como aviso para abrirla.
        if (actual != null && !activa(l)) {
            Llamada anterior = actual;
            atender(anterior);
            if (!anterior.prueba) Avisos.avisarPerdida(this, anterior);
            avisar(anterior, Fin.PERDIDA);
        }
        actual = l;
        callada = false;
        reloj.removeCallbacksAndMessages(null);
        despierto.acquire(Math.max(1, l.venceEn - ahora()) + 5000);
        int espera = intent.getIntExtra(ESPERA, 0);
        if (espera == 0) timbrar(l, 3);
        else {
            enPrimerPlano(false);
            reloj.postDelayed(() -> timbrar(l, 3), espera * 1000L);
        }
        reloj.postDelayed(() -> acabar(Fin.PERDIDA), Math.max(0, l.venceEn - ahora()));
        if (!l.prueba) preguntar(l);
        return START_NOT_STICKY;
    }

    /**
     * Pone el tono y comprueba que de verdad se oiga. Desde Android 15, si una app avisó varias veces en poco tiempo, el sistema
     * calla la siguiente aunque sea una llamada (enfriamiento de notificaciones), y recién terminada otra llamada solo da un
     * pitido. Entonces se publica otra vez el mismo aviso, sin quitarlo, para que los botones no se muevan
     * cuando la persona va a tocarlos. Si el tono apenas venía en camino, publicarlo de nuevo no lo interrumpe.
     */
    private void timbrar(Llamada l, int reintentos) {
        if (!activa(l) || callada) return;
        enPrimerPlano(true);
        if (reintentos == 0) return;
        reloj.postDelayed(() -> {
            if (!activa(l) || callada || !debeOirse() || seOye()) return;
            Log.w(TAG, "El tono no empezó; se intenta otra vez");
            timbrar(l, reintentos - 1);
        }, REVISAR_TONO_MS);
    }

    /** No, si la persona tiene el celular en silencio o en No molestar, o quitó el tono: ahí callar es lo correcto. */
    private boolean debeOirse() {
        AudioManager audio = getSystemService(AudioManager.class);
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel canal = nm.getNotificationChannel(Avisos.CANAL_LLAMADA);
        return audio.getMode() == AudioManager.MODE_NORMAL // en una llamada telefónica Android solo da un aviso corto
            && audio.getRingerMode() == AudioManager.RINGER_MODE_NORMAL
            && audio.getStreamVolume(AudioManager.STREAM_RING) > 0
            && nm.getCurrentInterruptionFilter() == NotificationManager.INTERRUPTION_FILTER_ALL
            && canal != null && canal.getImportance() >= NotificationManager.IMPORTANCE_DEFAULT && canal.getSound() != null
            && RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_RINGTONE) != null;
    }

    private boolean seOye() {
        return getSystemService(AudioManager.class).getActivePlaybackConfigurations().stream()
            .anyMatch((p) -> p.getAudioAttributes().getUsage() == AudioAttributes.USAGE_NOTIFICATION_RINGTONE);
    }

    /** Cambia entre el aviso que suena y el que no. Android quita el anterior al cambiar de identificador. */
    private void enPrimerPlano(boolean suena) {
        if (actual == null) return;
        int tipo = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE : 0;
        ServiceCompat.startForeground(
            this,
            suena ? Avisos.SONANDO : Avisos.EN_SILENCIO,
            suena ? Avisos.sonando(this, actual) : Avisos.enSilencio(this, actual, actual.prueba ? getString(R.string.prueba_en_camino) : actual.cuerpo),
            tipo
        );
    }

    /** Cada 2 segundos comprueba que la llamada siga en espera. Sin red sigue sonando: su tiempo la termina de todos modos. */
    private void preguntar(Llamada l) {
        red.execute(() -> {
            Servidor.Estado estado = null;
            try {
                estado = Servidor.preguntar(l.id);
            } catch (IOException e) {
                Log.i(TAG, "No se pudo consultar la llamada");
            }
            Servidor.Estado e = estado;
            reloj.post(() -> {
                if (!activa(l)) return;
                if (e == Servidor.Estado.TERMINADA) acabar(Fin.TERMINADA);
                else if (e == Servidor.Estado.PERDIDA) acabar(Fin.PERDIDA);
                else reloj.postDelayed(() -> { if (activa(l)) preguntar(l); }, CADA_MS);
            });
        });
    }

    private void acabar(Fin fin) {
        Llamada l = actual;
        if (l == null) return;
        actual = null;
        atender(l);
        reloj.removeCallbacksAndMessages(null);
        stopForeground(STOP_FOREGROUND_REMOVE);
        if (fin == Fin.PERDIDA && !l.prueba) Avisos.avisarPerdida(this, l);
        avisar(l, fin);
        stopSelf();
    }

    private static void avisar(Llamada l, Fin fin) {
        if (oyente != null) oyente.termino(l, fin);
    }

    private static void atender(Llamada l) {
        atendidas.add(l.clave());
        if (atendidas.size() > 50) atendidas.remove(atendidas.iterator().next());
    }

    private static long ahora() {
        return SystemClock.elapsedRealtime();
    }

    /** Android 14 en adelante: se acabó el tiempo que presta para esto. No debería pasar, la llamada dura menos. */
    @Override
    public void onTimeout(int startId) {
        acabar(Fin.PERDIDA);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        reloj.removeCallbacksAndMessages(null);
        red.shutdownNow();
        if (despierto.isHeld()) despierto.release();
        if (servicio == this) {
            servicio = null;
            actual = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
