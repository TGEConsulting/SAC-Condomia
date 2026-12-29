package mx.condomia.app.caseta;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.TextView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import mx.condomia.app.BuildConfig;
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

    /** Para oír un tono al elegirlo. */
    private final Tono muestra = new Tono();

    @Override
    protected void onCreate(Bundle guardado) {
        super.onCreate(guardado);
        setContentView(R.layout.ajustes_timbre);
        Avisos.crearCanales(this); // para que su sonido ya aparezca en los ajustes de Android
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.raiz), (v, todo) -> {
            Insets i = todo.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int m = getResources().getDimensionPixelSize(R.dimen.margen);
            v.setPadding(i.left + m, i.top + m, i.right + m, i.bottom + m);
            return todo;
        });
        findViewById(R.id.activar_avisos).setOnClickListener(v -> pedirAvisos());
        findViewById(R.id.activar_micro).setOnClickListener(v -> microfono.launch(Manifest.permission.RECORD_AUDIO));
        findViewById(R.id.activar_pantalla).setOnClickListener(v -> abrirAjustesDePantalla());
        tonos();
        findViewById(R.id.probar).setOnClickListener(v -> {
            muestra.quitar();
            TimbreService.probar(getApplicationContext(), ESPERA_SEG, DURACION_SEG);
            ((TextView) findViewById(R.id.resultado)).setText(R.string.prueba_iniciada);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        boolean avisos = Permisos.avisos(this);
        findViewById(R.id.activar_micro).setVisibility(Permisos.microfono(this) ? View.GONE : View.VISIBLE);
        findViewById(R.id.activar_avisos).setVisibility(avisos ? View.GONE : View.VISIBLE);
        findViewById(R.id.activar_pantalla).setVisibility(Permisos.pantallaCompleta(this) ? View.GONE : View.VISIBLE);
        findViewById(R.id.probar).setEnabled(avisos);
        ((TextView) findViewById(R.id.permisos)).setText(Permisos.todos(this) ? R.string.permisos_listos : R.string.permisos_faltan);
        sonido();
    }

    /** Al tocar uno se oye y queda elegido. Con el celular en silencio queda elegido, sin sonar: arriba dice por qué. */
    private void tonos() {
        RadioGroup lista = findViewById(R.id.tonos);
        for (Tono.Cual t : Tono.Cual.values()) {
            RadioButton b = (RadioButton) getLayoutInflater().inflate(R.layout.tono, lista, false);
            b.setId(View.generateViewId());
            b.setText(t.nombre);
            lista.addView(b);
            b.setChecked(t == Tono.elegido(this));
            // En cada toque, no solo al cambiar: así se puede volver a oír el que ya está elegido.
            b.setOnClickListener(v -> {
                Tono.elegir(this, t);
                sonido();
                if (Tono.motivo(this) == null) muestra.poner(this, t, false);
            });
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        muestra.quitar();
    }

    /** Qué tan fuerte sonaría ahora, o por qué no. Y qué pasó la última vez. */
    private void sonido() {
        Tono.Motivo motivo = Tono.motivo(this);
        ((TextView) findViewById(R.id.sonido)).setText(motivo == null ? getString(R.string.volumen_del_timbre, Tono.volumen(this)) : getString(motivo.texto));
        View revisar = findViewById(R.id.revisar_sonido);
        revisar.setVisibility(motivo == null || motivo == Tono.Motivo.OTRA_LLAMADA ? View.GONE : View.VISIBLE);
        if (motivo != null) revisar.setOnClickListener(v -> startActivity(Tono.ajustes(this, motivo)));
        String ultima = Tono.ultima(this);
        ((TextView) findViewById(R.id.ultima)).setText(ultima == null ? "" : ultima);
        ((TextView) findViewById(R.id.version)).setText(getString(R.string.version, BuildConfig.VERSION_NAME, Build.MODEL, Build.VERSION.RELEASE));
    }

    private void pedirAvisos() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) permiso.launch(Manifest.permission.POST_NOTIFICATIONS);
        else abrirAjustesDeAvisos();
    }

    private void abrirAjustesDeAvisos() {
        startActivity(Permisos.ajustesDeAvisos(this));
    }

    private void abrirAjustesDePantalla() {
        if (Build.VERSION.SDK_INT >= 34) startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
    }
}
