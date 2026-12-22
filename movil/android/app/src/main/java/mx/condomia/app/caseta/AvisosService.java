package mx.condomia.app.caseta;

import android.content.Context;
import androidx.annotation.NonNull;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Recibe los avisos de Condomia aunque la app esté cerrada: las llamadas de la caseta y todos los demás. Los manda
 * src/lib/push.ts. Sin google-services.json no llega ninguno (ver README).
 */
public class AvisosService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage mensaje) {
        atender(this, mensaje.getData());
    }

    @Override
    public void onRegistered(@NonNull String registro) {
        Registro.llego(this, registro);
    }

    @Override
    public void onUnregistered(@NonNull String registro) {
        Registro.olvidar(this);
    }

    static void atender(Context c, Map<String, String> datos) {
        if ("fin".equals(datos.get("tipo"))) {
            String id = datos.get("llamada");
            if (id != null) TimbreService.terminar(id);
            return;
        }
        boolean llamada = datos.containsKey("llamada") || datos.containsKey("prueba");
        Llamada l = Llamada.deAviso(datos);
        if (l != null) TimbreService.sonar(c.getApplicationContext(), l);
        else if (!llamada && datos.get("titulo") != null) Avisos.general(c, datos.get("titulo"), datos.get("cuerpo"), datos.get("url"));
    }
}
