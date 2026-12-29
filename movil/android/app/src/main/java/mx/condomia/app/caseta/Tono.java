package mx.condomia.app.caseta;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.util.Log;
import androidx.annotation.Nullable;
import java.util.Date;
import mx.condomia.app.R;

/**
 * El tono de la llamada. Lo pone la app; desde Android 17 lo pone Android con el aviso, y la app solo si Android lo calló. Hasta la 0.6.0
 * lo ponía siempre Android, y en un Samsung no se oyó aunque el celular sí tenía sonido. También comprueba si se oye y dice por qué no. Nunca suena por encima de silencio, vibrar o No molestar.
 */
final class Tono {

    /** Por qué un celular no sonaría aunque todo lo demás esté bien. */
    enum Motivo {
        NO_MOLESTAR(R.string.motivo_no_molestar),
        SILENCIO(R.string.motivo_silencio),
        VIBRAR(R.string.motivo_vibrar),
        VOLUMEN(R.string.motivo_volumen),
        AVISO_CALLADO(R.string.motivo_aviso_callado),
        OTRA_LLAMADA(R.string.motivo_otra_llamada);

        final int texto;

        Motivo(int texto) {
            this.texto = texto;
        }
    }

    private static final String TAG = "Caseta";
    /** Suena con el volumen del timbre, y se calla en silencio y en No molestar. */
    static final AudioAttributes ATRIBUTOS = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    @Nullable private MediaPlayer propio;

    /**
     * El tono de Condomia, el mismo de la página: así no depende de cuál eligió la persona ni de si el celular deja leerlo. Por su
     * nombre, porque Android la guarda en el canal y el número cambia de una versión a otra.
     */
    static Uri uri(Context c) {
        return Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + c.getPackageName() + "/raw/timbre");
    }

    /** Null si el celular debería sonar. */
    @Nullable
    static Motivo motivo(Context c) {
        AudioManager audio = c.getSystemService(AudioManager.class);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel canal = nm.getNotificationChannel(Avisos.CANAL_LLAMADA);
        if (nm.getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL) return Motivo.NO_MOLESTAR;
        if (audio.getRingerMode() == AudioManager.RINGER_MODE_SILENT) return Motivo.SILENCIO;
        if (audio.getRingerMode() == AudioManager.RINGER_MODE_VIBRATE) return Motivo.VIBRAR;
        if (audio.getStreamVolume(AudioManager.STREAM_RING) <= 0) return Motivo.VOLUMEN;
        if (canal != null && (canal.getImportance() < NotificationManager.IMPORTANCE_DEFAULT || (!loPoneLaApp() && canal.getSound() == null))) return Motivo.AVISO_CALLADO;
        return hablandoPorOtroLado(audio) ? Motivo.OTRA_LLAMADA : null; // Android solo da un aviso corto
    }

    /** Una app puede dejar el celular «en llamada» sin que nadie hable: si nadie usa el micrófono, el timbre sí suena. */
    private static boolean hablandoPorOtroLado(AudioManager audio) {
        int modo = audio.getMode();
        return modo != AudioManager.MODE_NORMAL && (modo != AudioManager.MODE_IN_COMMUNICATION || !audio.getActiveRecordingConfigurations().isEmpty());
    }

    /**
     * Al hablar, la librería de voz pone el celular «en llamada» y al colgar lo regresa. Si se queda así, Android calla los timbres que
     * siguen y solo da un aviso corto. Esto quita nada más lo que puso Condomia, nunca una llamada de otra app, y no toca nada mientras
     * alguien usa el micrófono.
     */
    static void soltarLlamada(Context c) {
        AudioManager audio = c.getSystemService(AudioManager.class);
        if (VozService.hablando() || audio.getMode() != AudioManager.MODE_IN_COMMUNICATION || !audio.getActiveRecordingConfigurations().isEmpty()) return;
        Log.w(TAG, "El celular seguía en llamada después de hablar");
        audio.setMode(AudioManager.MODE_NORMAL);
    }

    static int volumen(Context c) {
        AudioManager audio = c.getSystemService(AudioManager.class);
        return Math.round(100f * audio.getStreamVolume(AudioManager.STREAM_RING) / Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_RING)));
    }

    static boolean seOye(Context c) {
        return c.getSystemService(AudioManager.class).getActivePlaybackConfigurations().stream()
            .anyMatch((p) -> p.getAudioAttributes().getUsage() == AudioAttributes.USAGE_NOTIFICATION_RINGTONE);
    }

    /** Dónde se arregla: el sonido de este aviso, o el del celular. */
    static Intent ajustes(Context c, Motivo m) {
        if (m != Motivo.AVISO_CALLADO) return new Intent(Settings.ACTION_SOUND_SETTINGS);
        return new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID, Avisos.CANAL_LLAMADA);
    }

    /** Desde Android 17 una app solo se oye con su pantalla abierta: ahí el tono lo pone el aviso, y la app solo si Android lo calló. */
    static boolean loPoneLaApp() {
        return Build.VERSION.SDK_INT < 37;
    }

    /** Con el volumen del timbre, una y otra vez hasta que alguien conteste. */
    void poner(Context c) {
        quitar();
        try {
            propio = MediaPlayer.create(c.getApplicationContext(), R.raw.timbre, ATRIBUTOS, c.getSystemService(AudioManager.class).generateAudioSessionId());
            if (propio == null) return;
            propio.setLooping(true);
            propio.start();
        } catch (RuntimeException e) {
            Log.w(TAG, "La app no pudo poner el tono", e);
        }
    }

    /** El aparato por el que sale el tono de la app, si no es el propio celular: unos audífonos o el coche. */
    @Nullable
    private String otroAparato() {
        if (propio == null || Build.VERSION.SDK_INT < 28) return null;
        AudioDeviceInfo d = propio.getRoutedDevice();
        if (d == null || d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER || d.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) return null;
        return Build.MODEL.contentEquals(d.getProductName()) ? null : d.getProductName().toString();
    }

    /** Lo que se guarda cuando sí sonó, con lo necesario para saber por qué alguien no lo oyó. */
    void anotarQueSono(Context c) {
        String otro = otroAparato();
        String texto = c.getString(!loPoneLaApp() && puesto() ? R.string.sono_por_la_app : R.string.sono, volumen(c));
        anotar(c, otro == null ? texto : texto + " " + c.getString(R.string.sono_en_otro, otro));
    }

    boolean puesto() {
        return propio != null;
    }

    void quitar() {
        if (propio != null) propio.release();
        propio = null;
    }

    /** Se guarda solo en el celular, para que «Timbre de la caseta» diga qué pasó la última vez. */
    static void anotar(Context c, String texto) {
        datos(c).edit().putString("texto", texto).putLong("hora", System.currentTimeMillis()).apply();
        Log.i(TAG, "Timbre: " + texto);
    }

    @Nullable
    static String ultima(Context c) {
        String texto = datos(c).getString("texto", null);
        if (texto == null) return null;
        Date cuando = new Date(datos(c).getLong("hora", 0));
        return c.getString(R.string.ultima_vez, DateFormat.getMediumDateFormat(c).format(cuando) + ", " + DateFormat.getTimeFormat(c).format(cuando), texto);
    }

    private static SharedPreferences datos(Context c) {
        return c.getSharedPreferences("timbre", Context.MODE_PRIVATE);
    }
}
