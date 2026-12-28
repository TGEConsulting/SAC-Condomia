package mx.condomia.app.caseta;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.NonNull;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * El identificador que Firebase le da a este celular para mandarle avisos. Es al azar: no lleva teléfono, cuenta ni modelo.
 * Se pide hasta que alguien inicia sesión, y Firebase lo entrega aparte, en AvisosService.
 */
final class Registro {

    private static final long ESPERA_MS = 15_000;
    /** Si Firebase no lo repite es que sigue siendo el mismo que ya se guardó. */
    private static final long REPETIDO_MS = 3_000;

    private static final Handler reloj = new Handler(Looper.getMainLooper());
    /** Solo se toca desde el hilo principal. */
    private static final List<Consumer<String>> esperan = new ArrayList<>();

    private Registro() {}

    /** Entrega el registro, o vacío si no hay conexión o si a esta versión de la app le falta google-services.json. */
    static void pedir(Context contexto, Consumer<String> listo) {
        Context c = contexto.getApplicationContext();
        reloj.post(() -> {
            if (FirebaseApp.getApps(c).isEmpty()) {
                listo.accept("");
                return;
            }
            esperan.add(listo);
            if (esperan.size() > 1) return; // ya se está pidiendo
            Runnable elGuardado = () -> entregar(guardado(c));
            reloj.postDelayed(elGuardado, ESPERA_MS);
            FirebaseMessaging.getInstance().register().addOnCompleteListener(r -> {
                if (!r.isSuccessful()) Log.w("Caseta", "Firebase no dio el registro", r.getException());
                reloj.postDelayed(elGuardado, r.isSuccessful() && !guardado(c).isEmpty() ? REPETIDO_MS : r.isSuccessful() ? ESPERA_MS : 0);
            });
        });
    }

    static void llego(Context c, @NonNull String registro) {
        datos(c).edit().putString("registro", registro).apply();
        Log.i("Caseta", "Firebase ya registró este celular"); // sin escribir cuál es
        reloj.post(() -> entregar(registro));
    }

    static void olvidar(Context c) {
        datos(c).edit().remove("registro").apply();
    }

    private static void entregar(String registro) {
        reloj.removeCallbacksAndMessages(null);
        List<Consumer<String>> todos = new ArrayList<>(esperan);
        esperan.clear();
        for (Consumer<String> uno : todos) uno.accept(registro);
    }

    private static String guardado(Context c) {
        return datos(c).getString("registro", "");
    }

    private static SharedPreferences datos(Context c) {
        return c.getSharedPreferences("avisos", Context.MODE_PRIVATE);
    }
}
