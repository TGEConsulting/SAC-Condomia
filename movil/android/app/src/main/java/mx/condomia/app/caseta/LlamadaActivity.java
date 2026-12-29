package mx.condomia.app.caseta;

import android.app.KeyguardManager;
import android.content.Intent;
import android.media.AudioManager;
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
import androidx.lifecycle.Lifecycle;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import mx.condomia.app.MainActivity;
import mx.condomia.app.R;

/** Pantalla de la llamada, también sobre la pantalla de bloqueo. */
public class LlamadaActivity extends AppCompatActivity implements TimbreService.Oyente, VozService.Oyente {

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
    private Button hablar;
    private View controles;
    private Button micro;
    /** Ya se pidió contestar y falta la respuesta del servidor. */
    private boolean contestando;
    /** La caseta puede hablar. Se apaga si al contestar el servidor dice que la voz no está activa. */
    private boolean hayVoz;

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
        si.setOnClickListener(v -> {
            if (llamada.deCasa()) atenderEnCondomia();
            else autorizar();
        });
        no.setOnClickListener(v -> {
            if (!llamada.deCasa()) responder(false);
            else if (TimbreService.activa(llamada)) TimbreService.rechazar(llamada);
            else finish();
        });
        hablar = findViewById(R.id.hablar);
        controles = findViewById(R.id.controles);
        micro = findViewById(R.id.micro);
        hablar.setOnClickListener(v -> contestar());
        micro.setOnClickListener(v -> VozService.silenciar());
        findViewById(R.id.colgar).setOnClickListener(v -> VozService.colgar());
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
            contestando = false;
            hayVoz = llamada.voz;
            controles.setVisibility(View.GONE);
            hablar.setText(R.string.contestar_y_hablar);
            ((TextView) findViewById(R.id.titulo)).setText(llamada.titulo);
            ((TextView) findViewById(R.id.cuerpo)).setText(llamada.cuerpo);
            // Una casa que llama a la caseta no pide permiso de nada: se contesta en Condomia, o solo se calla este celular.
            si.setText(llamada.deCasa() ? R.string.contestar : R.string.autorizar);
            no.setText(llamada.deCasa() ? R.string.callar : R.string.no_autorizar);
            Tono.Motivo motivo = Tono.motivo(this);
            estado.setText(motivo == null ? "" : getString(motivo.texto)); // si no suena, que se sepa por qué
            botones(false);
            reloj.postDelayed(() -> { if (!respondiendo) botones(true); }, ANTES_DE_TOCAR_MS);
        }
        TimbreService.escuchar(this);
        VozService.escuchar(this);
        if (VozService.activa(llamada)) return; // ya se está hablando: el oyente acaba de recibir en qué va
        if (!TimbreService.activa(llamada)) termino(llamada, llamada.vencida() ? TimbreService.Fin.PERDIDA : TimbreService.Fin.TERMINADA);
        else if (intent.getBooleanExtra(CONTESTAR, false)) contestar();
    }

    /** Contestar calla el timbre y, si la caseta tiene voz, abre la conversación. Nunca autoriza la entrada. */
    private void contestar() {
        if (llamada.deCasa()) {
            atenderEnCondomia();
            return;
        }
        TimbreService.callar(llamada);
        if (!hayVoz || contestando || respondiendo || VozService.activa(llamada)) return;
        contestando = true;
        hablar.setEnabled(false);
        estado.setText(R.string.conectando_voz);
        Llamada esta = llamada;
        red.execute(() -> {
            Servidor.Pase p = null;
            try {
                p = Servidor.contestar(esta.id);
            } catch (IOException e) {
                // Se queda en null: no se pudo conectar.
            }
            Servidor.Pase pase = p;
            reloj.post(() -> { if (esta == llamada && !respondiendo) alContestar(esta, pase); });
        });
    }

    private void alContestar(Llamada esta, Servidor.Pase p) {
        contestando = false;
        if (p != null && p.listo()) {
            TimbreService.contestada(esta);
            VozService.hablar(this, esta, p);
            return;
        }
        hablar.setEnabled(true);
        switch (p == null ? "" : p.resultado) {
            case "sin_sesion" -> abrirCondomia(esta);
            case "ya_contestada", "ya_respondida", "cancelada" -> {
                TimbreService.respondida(esta);
                respondiendo = true;
                cerrarCon(getString(p.resultado.equals("ya_contestada") ? R.string.ya_contestaron : R.string.ya_termino));
            }
            case "sin_voz" -> {
                hayVoz = false;
                hablar.setVisibility(View.GONE);
                estado.setText(R.string.solo_botones);
            }
            default -> estado.setText(R.string.voz_fallo);
        }
    }

    /** Cómo va la conversación. Si termina sin haber decidido, los botones de autorizar siguen ahí: colgar no decide nada. */
    @Override
    public void conversacion(Llamada l, VozService.Fase fase, boolean seOye, boolean mudo, boolean sinPermiso) {
        if (llamada == null || !l.clave().equals(llamada.clave())) return;
        boolean autorizada = VozService.autorizada(l);
        if (respondiendo && !autorizada) return;
        boolean viva = fase != VozService.Fase.TERMINO && fase != VozService.Fase.FALLO;
        if (autorizada && !viva) {
            terminarCon(llamada, R.string.autorizada);
            return;
        }
        controles.setVisibility(viva ? View.VISIBLE : View.GONE);
        hablar.setVisibility(viva ? View.GONE : View.VISIBLE);
        hablar.setEnabled(true);
        hablar.setText(R.string.volver_a_hablar);
        micro.setText(mudo ? R.string.activar_micro : R.string.silenciar_micro);
        micro.setEnabled(!sinPermiso);
        if (autorizada) {
            respondiendo = true; // también al volver desde el aviso de llamada en curso
            si.setVisibility(View.GONE);
            no.setVisibility(View.GONE);
            estado.setText(sinPermiso ? getString(R.string.autorizada) + "\n" + getString(R.string.sin_micro) : getString(R.string.autorizada_siguen));
            return;
        }
        setVolumeControlStream(viva ? AudioManager.STREAM_VOICE_CALL : AudioManager.USE_DEFAULT_STREAM_TYPE);
        estado.setText(switch (fase) {
            case CONECTANDO -> R.string.conectando_voz;
            case ESPERANDO -> R.string.esperando_caseta;
            case HABLANDO -> sinPermiso ? R.string.sin_micro : seOye ? R.string.habla_caseta : R.string.ya_puedes_hablar;
            case TERMINO -> R.string.voz_termino;
            case FALLO -> R.string.voz_fallo;
        });
    }

    /** La voz con la casa vive en la página de la caseta. Con el celular bloqueado, antes hay que desbloquearlo. */
    private void atenderEnCondomia() {
        Llamada esta = llamada;
        TimbreService.callar(esta);
        KeyguardManager candado = getSystemService(KeyguardManager.class);
        if (!candado.isKeyguardLocked()) {
            entrar(esta);
            return;
        }
        candado.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
            @Override
            public void onDismissSucceeded() {
                if (esta == llamada) entrar(esta);
            }
        });
    }

    private void entrar(Llamada esta) {
        respondiendo = true;
        TimbreService.respondida(esta);
        abrirCondomia(esta);
    }

    private void abrirCondomia(Llamada esta) {
        startActivity(new Intent(this, MainActivity.class).putExtra(MainActivity.RUTA, esta.ruta()));
        finish();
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
        if (r == Servidor.Respuesta.AUTORIZADA && VozService.activa(esta)) {
            VozService.autorizar(esta); // siguen hablando hasta que alguien cuelgue: lo pinta conversacion()
            return;
        }
        VozService.colgar();
        switch (r) {
            case AUTORIZADA -> terminarCon(esta, R.string.autorizada);
            case NO_AUTORIZADA -> terminarCon(esta, R.string.no_autorizada);
            case YA_TERMINO -> cerrarCon(getString(R.string.ya_termino));
            case SIN_SESION -> abrirCondomia(esta);
        }
    }

    @Override
    public boolean seVe() {
        return getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED);
    }

    @Override
    public void termino(Llamada l, TimbreService.Fin fin) {
        if (llamada == null || !l.clave().equals(llamada.clave()) || respondiendo || contestando) return;
        switch (fin) {
            case RECHAZADA -> finish();
            case CONTESTADA -> { } // sigue la conversación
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

    /** Ya se respondió: muestra en qué quedó y sigue en Condomia, en esa llamada. Si la persona ya está en otra cosa o con el celular bloqueado, solo se quita. */
    private void terminarCon(Llamada esta, int texto) {
        mostrarFinal(getString(texto));
        reloj.postDelayed(() -> {
            if (!seVe() || getSystemService(KeyguardManager.class).isKeyguardLocked()) finish();
            else abrirCondomia(esta);
        }, PARA_LEER_MS);
    }

    private void cerrarCon(String texto) {
        mostrarFinal(texto);
        reloj.postDelayed(this::finish, PARA_LEER_MS);
    }

    private void mostrarFinal(String texto) {
        estado.setText(texto);
        si.setVisibility(View.GONE);
        no.setVisibility(View.GONE);
        hablar.setVisibility(View.GONE);
        controles.setVisibility(View.GONE);
    }

    private void botones(boolean activos) {
        si.setVisibility(View.VISIBLE);
        no.setVisibility(View.VISIBLE);
        si.setEnabled(activos);
        no.setEnabled(activos);
        hablar.setVisibility(hayVoz && controles.getVisibility() != View.VISIBLE ? View.VISIBLE : View.GONE);
        hablar.setEnabled(activos && !contestando);
    }

    /** Como en una llamada: los botones de volumen callan el timbre sin responder. Ya hablando, cambian el volumen de la voz. */
    @Override
    public boolean onKeyDown(int tecla, KeyEvent e) {
        if ((tecla == KeyEvent.KEYCODE_VOLUME_DOWN || tecla == KeyEvent.KEYCODE_VOLUME_UP) && !VozService.activa(llamada)) {
            TimbreService.callar(llamada);
            return true;
        }
        return super.onKeyDown(tecla, e);
    }

    @Override
    protected void onDestroy() {
        TimbreService.dejarDeEscuchar(this);
        VozService.dejarDeEscuchar(this);
        reloj.removeCallbacksAndMessages(null);
        red.shutdown(); // una respuesta ya enviada termina de salir
        super.onDestroy();
    }
}
