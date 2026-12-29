package mx.condomia.app.caseta;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import java.util.UUID;
import mx.condomia.app.MainActivity;
import mx.condomia.app.R;

/** Cómo se ve y se oye la llamada. El sonido lo pone {@link Tono}. */
final class Avisos {

    /** Los ajustes de un canal no se pueden cambiar después de creado: para otro sonido, otro identificador. */
    static String canalLlamada(Context c) {
        if (Tono.loPoneLaApp()) return "caseta_llamada_2";
        Tono.Cual tono = Tono.elegido(c);
        return "caseta_llamada_3" + (tono == Tono.Cual.CONDOMIA ? "" : "_" + tono.clave);
    }

    static final String CANAL_SILENCIO = "caseta_silencio_1";
    static final String CANAL_GENERAL = "condomia_1";

    static final int SONANDO = 1;
    static final int EN_SILENCIO = 2;
    static final int PERDIDA = 3;
    static final int HABLANDO = 4;
    static final int GENERAL = 5;

    private static final int FIJO = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    private Avisos() {}

    static void crearCanales(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        String canal = canalLlamada(c);
        int importancia = NotificationManager.IMPORTANCE_HIGH;
        // El del tono anterior se quita. Si la persona lo tenía apagado o callado, el nuevo empieza igual.
        for (NotificationChannel otro : nm.getNotificationChannels()) {
            if (!otro.getId().startsWith("caseta_llamada_") || otro.getId().equals(canal)) continue;
            if (!otro.getId().equals("caseta_llamada_1")) importancia = Math.min(importancia, otro.getImportance());
            try {
                nm.deleteNotificationChannel(otro.getId());
            } catch (SecurityException e) {
                // Una llamada está sonando con ese tono y Android no deja quitarlo: se quita la próxima vez.
            }
        }
        NotificationChannel llamada = new NotificationChannel(canal, c.getString(R.string.canal_llamada), importancia);
        llamada.setDescription(c.getString(R.string.canal_llamada_detalle));
        llamada.setSound(Tono.loPoneLaApp() ? null : Tono.uri(c), Tono.ATRIBUTOS); // si lo pone la app, el aviso no lo repite
        llamada.enableVibration(true);
        llamada.setVibrationPattern(new long[] { 0, 1000, 1000 });
        nm.createNotificationChannel(llamada);
        NotificationChannel silencio = new NotificationChannel(CANAL_SILENCIO, c.getString(R.string.canal_silencio), NotificationManager.IMPORTANCE_LOW);
        nm.createNotificationChannel(silencio);
        nm.createNotificationChannel(new NotificationChannel(CANAL_GENERAL, c.getString(R.string.canal_general), NotificationManager.IMPORTANCE_DEFAULT));
    }

    /** Visitas, paquetes, comunicados y todo lo que no es una llamada: un aviso común, que abre su pantalla en Condomia. */
    static void general(Context c, String titulo, @Nullable String cuerpo, @Nullable String ruta) {
        crearCanales(c);
        String cual = "aviso-" + UUID.randomUUID();
        Intent i = new Intent(c, MainActivity.class).setAction(cual).putExtra(MainActivity.RUTA, ruta);
        Notification publica = new NotificationCompat.Builder(c, CANAL_GENERAL).setSmallIcon(R.drawable.ic_caseta).setContentTitle(c.getString(R.string.aviso_general)).build();
        Notification n = new NotificationCompat.Builder(c, CANAL_GENERAL)
            .setSmallIcon(R.drawable.ic_caseta)
            .setColor(c.getColor(R.color.azul))
            .setContentTitle(titulo)
            .setContentText(cuerpo)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(cuerpo))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publica)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, i, FIJO))
            .build();
        c.getSystemService(NotificationManager.class).notify(cual, GENERAL, n);
    }

    /** La llamada sonando. Con el celular bloqueado se abre sola a pantalla completa; en uso, sale arriba con Rechazar y Contestar. */
    static Notification sonando(Context c, Llamada l) {
        // «Contestar» solo abre la pantalla: la entrada se autoriza ahí, con un botón que lo dice. «Rechazar» solo calla este celular.
        PendingIntent contestar = pantalla(c, l, true);
        PendingIntent rechazar = PendingIntent.getService(c, 0, l.en(new Intent(c, TimbreService.class).setAction(TimbreService.RECHAZAR)), FIJO);
        Person caseta = new Person.Builder().setName(l.titulo).setImportant(true).build();
        // Hasta Android 11 el estilo de llamada cambia el texto por «Llamada entrante», salvo que venga también aquí.
        Bundle quien = new Bundle();
        quien.putCharSequence(Notification.EXTRA_TEXT, l.cuerpo);
        Notification n = basica(c, canalLlamada(c), l)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .addExtras(quien)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caseta, rechazar, contestar))
            .setFullScreenIntent(pantalla(c, l, false), true)
            .setContentIntent(contestar)
            .build();
        n.flags |= Notification.FLAG_INSISTENT; // repite el tono y la vibración hasta que se quite el aviso
        return n;
    }

    /** La misma llamada, ya sin sonido: mientras la persona decide, o en la cuenta regresiva de la prueba. */
    static Notification enSilencio(Context c, Llamada l, String cuerpo) {
        return basica(c, CANAL_SILENCIO, l).setContentText(cuerpo).setOngoing(true).setContentIntent(pantalla(c, l, true)).build();
    }

    /** Mientras se habla: deja volver a la pantalla o colgar desde cualquier lado. */
    static Notification hablando(Context c, Llamada l) {
        PendingIntent colgar = PendingIntent.getService(c, 1, new Intent(c, VozService.class).setAction(VozService.COLGAR), FIJO);
        Person caseta = new Person.Builder().setName(c.getString(R.string.en_llamada)).setImportant(true).build();
        return basica(c, CANAL_SILENCIO, l)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setStyle(NotificationCompat.CallStyle.forOngoingCall(caseta, colgar))
            // Con grupo propio: si hay varios avisos de Condomia, Android 14 los junta y al tocar este abría el inicio de la app.
            .setGroup("en-llamada")
            .setContentIntent(pantalla(c, l, false))
            .build();
    }

    static void avisarPerdida(Context c, Llamada l) {
        publicar(c, l, basica(c, CANAL_SILENCIO, l).setContentTitle(c.getString(l.deCasa() ? R.string.casa_perdida : R.string.llamada_perdida)));
    }

    /** Respaldo para cuando Android no deja mantener el timbre: un aviso con un solo tono, que se quita al vencer la llamada. */
    static void sonarUnaVez(Context c, Llamada l) {
        crearCanales(c);
        publicar(c, l, basica(c, canalLlamada(c), l).setPriority(NotificationCompat.PRIORITY_MAX).setTimeoutAfter(Math.max(1, l.venceEn - SystemClock.elapsedRealtime())));
    }

    private static void publicar(Context c, Llamada l, NotificationCompat.Builder b) {
        // El identificador de la llamada va también en el Intent: si no, dos avisos abrirían la misma.
        Intent i = new Intent(c, MainActivity.class).setAction(l.id).putExtra(MainActivity.RUTA, l.ruta());
        c.getSystemService(NotificationManager.class).notify(l.id, PERDIDA, b.setAutoCancel(true).setContentIntent(PendingIntent.getActivity(c, 0, i, FIJO)).build());
    }

    private static PendingIntent pantalla(Context c, Llamada l, boolean contestar) {
        Intent i = l.en(new Intent(c, LlamadaActivity.class)).putExtra(LlamadaActivity.CONTESTAR, contestar).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, contestar ? 1 : 0, i, FIJO);
    }

    private static NotificationCompat.Builder basica(Context c, String canal, Llamada l) {
        // Con «ocultar contenido» en la pantalla de bloqueo, el aviso no dice quién llega.
        Notification publica = new NotificationCompat.Builder(c, canal).setSmallIcon(R.drawable.ic_caseta).setContentTitle(c.getString(l.deCasa() ? R.string.llama_una_casa : R.string.llaman_de_caseta)).build();
        return new NotificationCompat.Builder(c, canal)
            .setSmallIcon(R.drawable.ic_caseta)
            .setColor(c.getColor(R.color.azul))
            .setContentTitle(l.titulo)
            .setContentText(l.cuerpo)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publica)
            .setShowWhen(true);
    }
}
