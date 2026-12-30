package mx.condomia.app;

import android.webkit.WebView;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

/**
 * Entrar con huella (docs/ENTRAR_CON_HUELLA.md). La página pide la llave y Android la da: enseña su propia ventana, lee la huella y firma.
 * Ni la página ni la app ven la huella. Solo funciona con condomia.mx, porque ahí dice que esta app es suya (/.well-known/assetlinks.json).
 */
public final class Huella {

    private Huella() {}

    /** Se llama una vez al abrir la página. Un motor viejo de Android no puede, y entonces se entra con contraseña. */
    static void permitir(WebView pagina) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_AUTHENTICATION)) return;
        WebSettingsCompat.setWebAuthenticationSupport(pagina.getSettings(), WebSettingsCompat.WEB_AUTHENTICATION_SUPPORT_FOR_APP);
    }

    /** ¿Quedó encendida? Android la puede apagar aunque se pida. */
    public static boolean lista(WebView pagina) {
        return WebViewFeature.isFeatureSupported(WebViewFeature.WEB_AUTHENTICATION)
            && WebSettingsCompat.getWebAuthenticationSupport(pagina.getSettings()) == WebSettingsCompat.WEB_AUTHENTICATION_SUPPORT_FOR_APP;
    }
}
