package mx.condomia.app.caseta;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.security.GeneralSecurityException;

/** Lo que condomia.mx puede pedirle a la app (src/app/residente/app-celular.ts). Capacitor solo lo ofrece a las páginas de Condomia. */
@CapacitorPlugin(name = "Caseta", permissions = @Permission(alias = "avisos", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class CasetaPlugin extends Plugin {

    @PluginMethod
    public void estado(PluginCall p) {
        p.resolve(new JSObject().put("avisos", Permisos.avisos(getContext())).put("timbre", Permisos.todos(getContext())));
    }

    /**
     * El modelo va igual que lo dice Chrome: así Condomia reconoce que son el mismo celular y no lo hace sonar dos veces. Las
     * claves son para que cierre los avisos de este celular: sin ellas no manda ninguno.
     */
    @PluginMethod
    public void registrar(PluginCall p) {
        Claves claves;
        try {
            claves = Claves.de(getContext());
        } catch (GeneralSecurityException e) {
            p.reject("No se pudieron preparar los avisos");
            return;
        }
        Registro.pedir(
            getContext(),
            registro -> p.resolve(new JSObject().put("registro", registro).put("modelo", Build.MODEL).put("p256dh", claves.p256dh()).put("auth", claves.auth()))
        );
    }

    @PluginMethod
    public void pedirAvisos(PluginCall p) {
        if (Permisos.avisos(getContext())) estado(p);
        else if (Build.VERSION.SDK_INT >= 33) requestPermissionForAlias("avisos", p, "avisosPedidos");
        else abrirAjustesDeAvisos(p);
    }

    @PermissionCallback
    private void avisosPedidos(PluginCall p) {
        // Tras negarlo dos veces Android ya no pregunta: solo queda abrir los ajustes.
        if (Permisos.avisos(getContext()) || getActivity().shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) estado(p);
        else abrirAjustesDeAvisos(p);
    }

    private void abrirAjustesDeAvisos(PluginCall p) {
        getActivity().startActivity(Permisos.ajustesDeAvisos(getContext()));
        estado(p);
    }

    @PluginMethod
    public void ajustes(PluginCall p) {
        getActivity().startActivity(new Intent(getContext(), AjustesTimbreActivity.class));
        p.resolve();
    }

    /** Al cerrar la sesión. La página no espera: si no se puede ahora, Registro lo recuerda. */
    @PluginMethod
    public void olvidar(PluginCall p) {
        Registro.olvidar(getContext());
        p.resolve();
    }

    @PluginMethod
    public void callar(PluginCall p) {
        String llamada = p.getString("llamada");
        if (llamada != null) TimbreService.terminar(llamada);
        p.resolve();
    }
}
