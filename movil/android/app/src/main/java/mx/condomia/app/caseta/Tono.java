package mx.condomia.app.caseta;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.util.Log;
import androidx.annotation.Nullable;
import java.util.Date;
import mx.condomia.app.R;

/**
 * El tono de la llamada. Lo pone Android con el aviso; esta clase comprueba si se oye, dice por qué no y, si Android lo calló sin
 * motivo, lo pone ella. Nunca suena por encima de silencio, vibrar o No molestar.
 */
final class Tono {

    /** Por qué un celular no sonaría aunque todo lo demás esté bien. */
    enum Motivo {
        NO_MOLESTAR(R.string.motivo_no_molestar),
        SILENCIO(R.string.motivo_silencio),
        VIBRAR(R.string.motivo_vibrar),
        VOLUMEN(R.string.motivo_volumen),
        SIN_TONO(R.string.motivo_sin_tono),
        AVISO_CALLADO(R.string.motivo_aviso_callado),
        OTRA_LLAMADA(R.string.motivo_otra_llamada);

        final int texto;

        Motivo(int texto) {
            this.texto = texto;
        }
    }

    private static final String TAG = "Caseta";
    @Nullable private Ringtone propio;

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
        if (RingtoneManager.getActualDefaultRingtoneUri(c, RingtoneManager.TYPE_RINGTONE) == null) return Motivo.SIN_TONO;
        if (canal != null && (canal.getImportance() < NotificationManager.IMPORTANCE_DEFAULT || canal.getSound() == null)) return Motivo.AVISO_CALLADO;
        if (audio.getMode() != AudioManager.MODE_NORMAL) return Motivo.OTRA_LLAMADA; // hablando por otro lado, Android solo da un aviso corto
        return null;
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

    /** El mismo tono del celular, con el volumen del timbre. Desde Android 17 solo se oye con la pantalla de la llamada abierta. */
    void poner(Context c) {
        if (propio == null) {
            propio = RingtoneManager.getRingtone(c.getApplicationContext(), RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
            if (propio == null) return;
            propio.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            if (Build.VERSION.SDK_INT >= 28) propio.setLooping(true);
        }
        try {
            propio.play();
        } catch (RuntimeException e) {
            Log.w(TAG, "La app no pudo poner el tono", e);
        }
    }

    boolean puesto() {
        return propio != null;
    }

    void quitar() {
        if (propio != null) propio.stop();
        propio = null;
    }

    /** Se guarda solo en el celular, para que «Timbre de la caseta» diga qué pasó la última vez. */
    static void anotar(Context c, int texto) {
        datos(c).edit().putString("texto", c.getString(texto)).putLong("hora", System.currentTimeMillis()).apply();
        Log.i(TAG, "Timbre: " + c.getString(texto));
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
