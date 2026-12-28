package mx.condomia.app.caseta;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.NonNull;
import com.google.firebase.FirebaseApp;
import com.google.firebase.installations.FirebaseInstallations;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * El identificador que Firebase le da a este celular para mandarle avisos. Es al azar: no lleva teléfono, cuenta ni modelo.
 * Se pide hasta que alguien activa los avisos en la página, y Firebase lo entrega aparte, en AvisosService. Al cerrar la sesión se borra
 * allá; si en ese momento no se puede, queda apuntado y se borra antes de volver a pedir uno.
 */
final class Registro {

    private static final long ESPERA_MS = 15_000;
    /** Si Firebase no lo repite es que sigue siendo el mismo que ya se guardó. */
    private static final long REPETIDO_MS = 3_000;

    private static final Handler reloj = new Handler(Looper.getMainLooper());
    /** Solo se toca desde el hilo principal. */
    private static final List<Consumer<String>> esperan = new ArrayList<>();
    /** El que entrega lo que haya si Firebase tarda. */
    private static Runnable limite = () -> {};
    /** Quién espera a que se termine de borrar, o null si no se está borrando. Solo se toca desde el hilo principal. */
    private static List<Consumer<Boolean>> trasBorrar = null;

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
            if (!datos(c).getBoolean("olvidar", false)) registrar(c);
            else borrar(c, borrado -> { // el de quien cerró su sesión: no se reutiliza
                if (borrado) registrar(c);
                else entregar("");
            });
        });
    }

    private static void registrar(Context c) {
        datos(c).edit().putBoolean("pedido", true).apply();
        Runnable elGuardado = () -> entregar(guardado(c));
        limite = elGuardado;
        reloj.postDelayed(elGuardado, ESPERA_MS);
        FirebaseMessaging.getInstance().register().addOnCompleteListener(r -> {
            if (limite != elGuardado) return; // ya se entregó, o se cerró la sesión mientras tanto
            if (!r.isSuccessful()) Log.w("Caseta", "Firebase no dio el registro", r.getException());
            reloj.postDelayed(elGuardado, r.isSuccessful() && !guardado(c).isEmpty() ? REPETIDO_MS : r.isSuccessful() ? ESPERA_MS : 0);
        });
    }

    /** Se cerró la sesión: borra en Firebase el identificador y lo que Google guarda con él. */
    static void olvidar(Context contexto) {
        Context c = contexto.getApplicationContext();
        SharedPreferences d = datos(c);
        if (!d.getBoolean("pedido", false) && guardado(c).isEmpty()) return; // Firebase nunca supo de este celular
        d.edit().putBoolean("olvidar", true).remove("registro").apply();
        reloj.post(() -> {
            entregar(""); // lo que se estuviera pidiendo era para la sesión que se cerró
            borrar(c, borrado -> {});
        });
    }

    private static void borrar(Context c, Consumer<Boolean> listo) {
        if (trasBorrar != null) {
            trasBorrar.add(listo);
            return;
        }
        if (FirebaseApp.getApps(c).isEmpty()) {
            listo.accept(false);
            return;
        }
        trasBorrar = new ArrayList<>(List.of(listo));
        // Primero deja de recibir avisos. Aunque eso falle, borrar el identificador también los corta.
        FirebaseMessaging.getInstance().unregister().continueWithTask(r -> FirebaseInstallations.getInstance().delete()).addOnCompleteListener(r -> {
            if (r.isSuccessful()) datos(c).edit().remove("olvidar").remove("pedido").remove("registro").apply();
            Log.i("Caseta", r.isSuccessful() ? "Firebase ya borró este celular" : "Firebase no pudo borrar este celular; se intentará después");
            List<Consumer<Boolean>> todos = trasBorrar;
            trasBorrar = null;
            for (Consumer<Boolean> uno : todos) uno.accept(r.isSuccessful());
        });
    }

    static void llego(Context c, @NonNull String registro) {
        if (datos(c).getBoolean("olvidar", false)) return; // llegó tarde: es el que se está borrando
        datos(c).edit().putString("registro", registro).apply();
        Log.i("Caseta", "Firebase ya registró este celular"); // sin escribir cuál es
        reloj.post(() -> entregar(registro));
    }

    /** Firebase avisa que ese identificador ya no sirve. Puede llegar cuando ya hay otro. */
    static void yaNoEs(Context c, String registro) {
        if (guardado(c).equals(registro)) datos(c).edit().remove("registro").apply();
    }

    private static void entregar(String registro) {
        reloj.removeCallbacks(limite);
        limite = () -> {};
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
