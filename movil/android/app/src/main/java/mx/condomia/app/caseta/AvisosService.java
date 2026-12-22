package mx.condomia.app.caseta;

import android.content.Context;
import androidx.annotation.NonNull;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Recibe los avisos de la caseta aunque la app esté cerrada. Sin google-services.json no llega ninguno: falta el proyecto de
 * Firebase y que condomia.mx guarde el registro de cada celular (ver README).
 */
public class AvisosService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage mensaje) {
        atender(this, mensaje.getData());
    }

    /** Falta mandarlo a condomia.mx (ver README): sin eso, la caseta no sabe a qué celular llamar. */
    @Override
    public void onNewToken(@NonNull String registro) {}

    static void atender(Context c, Map<String, String> datos) {
        if ("fin".equals(datos.get("tipo"))) {
            String id = datos.get("llamada");
            if (id != null) TimbreService.terminar(id);
            return;
        }
        Llamada l = Llamada.deAviso(datos);
        if (l != null) TimbreService.sonar(c.getApplicationContext(), l);
    }
}
