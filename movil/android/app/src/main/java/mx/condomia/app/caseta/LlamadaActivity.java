package mx.condomia.app.caseta;

import android.app.KeyguardManager;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import mx.condomia.app.MainActivity;
import mx.condomia.app.R;

/** Pantalla de la llamada, también sobre la pantalla de bloqueo. */
public class LlamadaActivity extends AppCompatActivity implements TimbreService.Oyente {

    static final String CONTESTAR = "contestar";
    /** La pantalla puede salir justo donde ya se iba a tocar otra cosa: los botones esperan un instante. */
    private static final long ANTES_DE_TOCAR_MS = 600;
    private static final long PARA_LEER_MS = 2500;

    private final Handler reloj = new Handler(Looper.getMainLooper());
    private final ExecutorService red = Executors.newSingleThreadExecutor();
    private Llamada llamada;
    private boolean respondiendo;
    private TextView estado;
    private Button si;
    private Button no;

    @Override
    protected void onCreate(Bundle guardado) {
        super.onCreate(guardado);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.llamada);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.raiz), (v, todo) -> {
            Insets i = todo.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int m = getResources().getDimensionPixelSize(R.dimen.margen);
            v.setPadding(i.left + m, i.top + m, i.right + m, i.bottom + m);
            return todo;
        });
        estado = findViewById(R.id.estado);
        si = findViewById(R.id.autorizar);
        no = findViewById(R.id.no_autorizar);
        si.setOnClickListener(v -> autorizar());
        no.setOnClickListener(v -> responder(false));
        mostrar(getIntent());
    }

    @Override
    protected void onNewIntent(@NonNull Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        mostrar(intent);
    }

    private void mostrar(Intent intent) {
        Llamada nueva = Llamada.de(intent);
        if (nueva == null) {
            finish();
            return;
        }
        boolean otra = llamada == null || !llamada.clave().equals(nueva.clave());
        llamada = nueva;
        if (otra) {
            reloj.removeCallbacksAndMessages(null);
            respondiendo = false;
            ((TextView) findViewById(R.id.titulo)).setText(llamada.titulo);
            ((TextView) findViewById(R.id.cuerpo)).setText(llamada.cuerpo);
            estado.setText("");
            botones(false);
            reloj.postDelayed(() -> botones(!respondiendo), ANTES_DE_TOCAR_MS);
        }
        TimbreService.escuchar(this);
        if (!TimbreService.activa(llamada)) termino(llamada, llamada.vencida() ? TimbreService.Fin.PERDIDA : TimbreService.Fin.TERMINADA);
        else if (intent.getBooleanExtra(CONTESTAR, false)) TimbreService.callar(llamada);
    }

    /** Autorizar deja entrar a alguien: con el celular bloqueado, primero hay que desbloquearlo. Negar no lo pide. */
    private void autorizar() {
        TimbreService.callar(llamada);
        KeyguardManager candado = getSystemService(KeyguardManager.class);
        if (!candado.isDeviceLocked()) {
            responder(true);
            return;
        }
        Llamada esta = llamada;
        candado.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
            @Override
            public void onDismissSucceeded() {
                if (esta == llamada) responder(true); // si mientras tanto llegó otra visita, no se autoriza a la que no era
            }
        });
    }

    private void responder(boolean autoriza) {
        if (respondiendo) return;
        respondiendo = true;
        botones(false);
        Llamada esta = llamada;
        TimbreService.callar(esta);
        if (esta.prueba) {
            TimbreService.respondida(esta);
            cerrarCon(getString(R.string.prueba_respondida));
            return;
        }
        estado.setText(R.string.enviando);
        red.execute(() -> {
            Servidor.Respuesta r = null;
            try {
                r = Servidor.responder(esta.id, autoriza);
            } catch (IOException e) {
                // Se queda en null: no se pudo mandar.
            }
            Servidor.Respuesta respuesta = r;
            reloj.post(() -> { if (esta == llamada) alResponder(esta, respuesta); });
        });
    }

    private void alResponder(Llamada esta, Servidor.Respuesta r) {
        if (r == null) {
            respondiendo = false;
            estado.setText(R.string.no_se_envio);
            botones(true);
            return;
        }
        TimbreService.respondida(esta);
        switch (r) {
            case AUTORIZADA -> cerrarCon(getString(R.string.autorizada));
            case NO_AUTORIZADA -> cerrarCon(getString(R.string.no_autorizada));
            case YA_TERMINO -> cerrarCon(getString(R.string.ya_termino));
            case SIN_SESION -> {
                startActivity(new Intent(this, MainActivity.class).putExtra(MainActivity.RUTA, esta.ruta()));
                finish();
            }
        }
    }

    @Override
    public void termino(Llamada l, TimbreService.Fin fin) {
        if (llamada == null || !l.clave().equals(llamada.clave()) || respondiendo) return;
        switch (fin) {
            case RECHAZADA -> finish();
            case PERDIDA -> {
                if (l.prueba) finish();
                else estado.setText(R.string.fuera_de_tiempo); // el servidor todavía acepta la respuesta unos minutos
            }
            default -> {
                respondiendo = true;
                botones(false);
                cerrarCon(getString(R.string.ya_termino));
            }
        }
    }

    private void cerrarCon(String texto) {
        estado.setText(texto);
        si.setVisibility(View.GONE);
        no.setVisibility(View.GONE);
        reloj.postDelayed(this::finish, PARA_LEER_MS);
    }

    private void botones(boolean activos) {
        si.setVisibility(View.VISIBLE);
        no.setVisibility(View.VISIBLE);
        si.setEnabled(activos);
        no.setEnabled(activos);
    }

    /** Como en una llamada: los botones de volumen callan el timbre sin responder. */
    @Override
    public boolean onKeyDown(int tecla, KeyEvent e) {
        if (tecla == KeyEvent.KEYCODE_VOLUME_DOWN || tecla == KeyEvent.KEYCODE_VOLUME_UP) {
            TimbreService.callar(llamada);
            return true;
        }
        return super.onKeyDown(tecla, e);
    }

    @Override
    protected void onDestroy() {
        TimbreService.dejarDeEscuchar(this);
        reloj.removeCallbacksAndMessages(null);
        red.shutdown(); // una respuesta ya enviada termina de salir
        super.onDestroy();
    }
}
