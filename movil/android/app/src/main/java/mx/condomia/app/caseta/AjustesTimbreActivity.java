package mx.condomia.app.caseta;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.TextView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import mx.condomia.app.R;

/** Revisa los permisos que necesita la llamada y deja oírla con la app cerrada, sin que nadie llame de la caseta. */
public class AjustesTimbreActivity extends AppCompatActivity {

    private static final int ESPERA_SEG = 10;
    private static final int DURACION_SEG = 40;

    private final ActivityResultLauncher<String> permiso = registerForActivityResult(new ActivityResultContracts.RequestPermission(), dado -> {
        // Tras negarlo dos veces Android ya no pregunta: solo queda abrir los ajustes.
        if (!dado && Build.VERSION.SDK_INT >= 33 && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) abrirAjustesDeAvisos();
    });

    // Se pide aquí y no al contestar: con el celular bloqueado Android no puede mostrar la pregunta.
    private final ActivityResultLauncher<String> microfono = registerForActivityResult(new ActivityResultContracts.RequestPermission(), dado -> {
        if (!dado && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        }
    });

    @Override
    protected void onCreate(Bundle guardado) {
        super.onCreate(guardado);
        setContentView(R.layout.ajustes_timbre);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.raiz), (v, todo) -> {
            Insets i = todo.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int m = getResources().getDimensionPixelSize(R.dimen.margen);
            v.setPadding(i.left + m, i.top + m, i.right + m, i.bottom + m);
            return todo;
        });
        findViewById(R.id.activar_avisos).setOnClickListener(v -> pedirAvisos());
        findViewById(R.id.activar_micro).setOnClickListener(v -> microfono.launch(Manifest.permission.RECORD_AUDIO));
        findViewById(R.id.activar_pantalla).setOnClickListener(v -> abrirAjustesDePantalla());
        findViewById(R.id.probar).setOnClickListener(v -> {
            TimbreService.probar(getApplicationContext(), ESPERA_SEG, DURACION_SEG);
            ((TextView) findViewById(R.id.resultado)).setText(R.string.prueba_iniciada);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        NotificationManager nm = getSystemService(NotificationManager.class);
        boolean avisos = nm.areNotificationsEnabled();
        boolean pantalla = Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent();
        boolean micro = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        findViewById(R.id.activar_micro).setVisibility(micro ? View.GONE : View.VISIBLE);
        findViewById(R.id.activar_avisos).setVisibility(avisos ? View.GONE : View.VISIBLE);
        findViewById(R.id.activar_pantalla).setVisibility(pantalla ? View.GONE : View.VISIBLE);
        findViewById(R.id.probar).setEnabled(avisos);
        ((TextView) findViewById(R.id.permisos)).setText(avisos && pantalla && micro ? R.string.permisos_listos : R.string.permisos_faltan);
    }

    private void pedirAvisos() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) permiso.launch(Manifest.permission.POST_NOTIFICATIONS);
        else abrirAjustesDeAvisos();
    }

    private void abrirAjustesDeAvisos() {
        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    private void abrirAjustesDePantalla() {
        if (Build.VERSION.SDK_INT >= 34) startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
    }
}
