package mx.condomia.app.caseta;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;

/** Lo que Android tiene que permitir para que la caseta suene como llamada y se pueda hablar. */
final class Permisos {

    private Permisos() {}

    static boolean avisos(Context c) {
        return c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    static boolean pantallaCompleta(Context c) {
        return Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }

    static boolean microfono(Context c) {
        return c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean todos(Context c) {
        return avisos(c) && pantallaCompleta(c) && microfono(c);
    }

    static Intent ajustesDeAvisos(Context c) {
        return new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
    }
}
