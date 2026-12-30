package mx.condomia.app.caseta;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.security.GeneralSecurityException;
import mx.condomia.app.BuildConfig;
import mx.condomia.app.Huella;

/** Lo que condomia.mx puede pedirle a la app (src/app/residente/app-celular.ts). Capacitor solo lo ofrece a las páginas de Condomia. */
@CapacitorPlugin(name = "Caseta", permissions = @Permission(alias = "avisos", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class CasetaPlugin extends Plugin {

    @PluginMethod
    public void estado(PluginCall p) {
        JSObject r = new JSObject().put("avisos", Permisos.avisos(getContext())).put("timbre", Permisos.todos(getContext()))
            .put("casa", true); // esta versión también suena cuando una casa llama a la caseta
        // Para avisarlo antes de que llamen, no cuando la llamada ya se perdió. Hablar por otro lado es pasajero: no se avisa.
        Tono.Motivo motivo = Tono.motivo(getContext());
        if (motivo != null && motivo != Tono.Motivo.OTRA_LLAMADA) r.put("callado", getContext().getString(motivo.texto));
        // Para que la página sepa si hay una versión más nueva. No lo dicen la de prueba, que se instala aparte, ni la de Google Play,
        // que se actualiza sola: así Condomia no les ofrece descargar nada.
        if (!BuildConfig.TIENDA && !getContext().getPackageName().endsWith(".prueba")) r.put("version", version());
        // Los ajustes de la página solo se leen en el hilo de la pantalla; lo demás ya está listo.
        getActivity().runOnUiThread(() -> p.resolve(r.put("huella", Huella.lista(getBridge().getWebView()))));
    }

    private long version() {
        try {
            return PackageInfoCompat.getLongVersionCode(getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0));
        } catch (PackageManager.NameNotFoundException e) {
            return 0;
        }
    }

    /** La versión nueva se descarga en el navegador del celular: instalarla desde aquí pediría un permiso que Google Play no acepta. */
    @PluginMethod
    public void actualizar(PluginCall p) {
        // Constante al compilar: la versión de Google Play ni siquiera lleva la dirección (movil/tienda.sh lo revisa).
        if (BuildConfig.TIENDA) {
            p.reject("La actualiza Google Play");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Servidor.base() + "/app/condomia.apk")));
            p.resolve();
        } catch (ActivityNotFoundException e) {
            p.reject("Este celular no tiene navegador");
        }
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
