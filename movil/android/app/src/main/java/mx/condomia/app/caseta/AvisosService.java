package mx.condomia.app.caseta;

import android.content.Context;
import android.util.Log;
import androidx.annotation.NonNull;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.security.GeneralSecurityException;
import java.util.Map;
import mx.condomia.app.R;

/**
 * Recibe los avisos de Condomia aunque la app esté cerrada: las llamadas de la caseta y todos los demás. Los manda
 * src/lib/push.ts, cifrados para este celular: Google los entrega sin poder leerlos. Sin google-services.json no llega ninguno (ver README).
 */
public class AvisosService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage mensaje) {
        recibir(this, mensaje.getData());
    }

    @Override
    public void onRegistered(@NonNull String registro) {
        Registro.llego(this, registro);
    }

    @Override
    public void onUnregistered(@NonNull String registro) {
        Registro.yaNoEs(this, registro);
    }

    static void recibir(Context c, Map<String, String> aviso) {
        Map<String, String> datos;
        try {
            datos = Claves.de(c).abrir(aviso);
        } catch (GeneralSecurityException e) {
            // Nunca se muestra lo que trae. Tampoco se calla: algo llegó, y al abrir la app el celular se registra de nuevo.
            Log.w("Caseta", "No se pudo abrir un aviso: " + e.getClass().getSimpleName());
            Avisos.general(c, c.getString(R.string.aviso_general), c.getString(R.string.aviso_sin_abrir), "/residente/notificaciones");
            return;
        }
        atender(c, datos);
    }

    static void atender(Context c, Map<String, String> datos) {
        if ("fin".equals(datos.get("tipo"))) {
            String id = datos.get("llamada");
            if (id != null) TimbreService.terminar(id);
            return;
        }
        boolean llamada = datos.containsKey("llamada") || datos.containsKey("casa") || datos.containsKey("prueba");
        Llamada l = Llamada.deAviso(datos);
        if (l != null) TimbreService.sonar(c.getApplicationContext(), l);
        else if (!llamada && datos.get("titulo") != null) Avisos.general(c, datos.get("titulo"), datos.get("cuerpo"), datos.get("url"));
    }
}
