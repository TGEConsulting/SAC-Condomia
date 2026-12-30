package mx.condomia.app;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.widget.TextView;
import androidx.activity.EdgeToEdge;
import androidx.annotation.VisibleForTesting;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import mx.condomia.app.caseta.CasetaPlugin;
import mx.condomia.app.caseta.Servidor;

/** Condomia tal como está en condomia.mx. Lo propio del celular (la llamada de la caseta) vive en el paquete «caseta». */
public class MainActivity extends BridgeActivity {

    /** Pantalla de Condomia que se debe abrir, por ejemplo la de una llamada. */
    public static final String RUTA = "ruta";

    /** Cuánto se espera la página antes de ofrecer que se intente de nuevo. */
    @VisibleForTesting
    public static long paciencia = 12_000;

    /** Tapa la pantalla mientras llega la página: sin esto, Android la deja en negro. Null en cuanto la página se ve. */
    private View abriendo;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CasetaPlugin.class);
        config = Servidor.configuracion(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (getBridge() != null) {
            getBridge().addWebViewListener(siSeCaeLaPagina);
            abrir();
            getBridge().setWebViewClient(Descargas.cliente(getBridge()));
            Descargas.atender(this, getBridge().getWebView());
            Huella.permitir(getBridge().getWebView());
        }
        if (savedInstanceState == null) abrirRuta(getIntent());
    }

    private void abrir() {
        View tapa = getLayoutInflater().inflate(R.layout.abriendo, null);
        abriendo = tapa;
        addContentView(tapa, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        TextView texto = tapa.findViewById(R.id.abriendo_texto);
        View otraVez = tapa.findViewById(R.id.abriendo_otra_vez);
        Runnable tarda = () -> {
            texto.setText(R.string.abriendo_tarda);
            otraVez.setVisibility(View.VISIBLE);
        };
        tapa.postDelayed(tarda, paciencia);
        otraVez.setOnClickListener(v -> {
            texto.setText(R.string.abriendo);
            otraVez.setVisibility(View.GONE);
            WebView pagina = getBridge().getWebView();
            pagina.stopLoading();
            pagina.loadUrl(Servidor.base() + "/panel");
            tapa.postDelayed(tarda, paciencia);
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView pagina, String url) {
                if (abriendo == null) return;
                abriendo = null;
                tapa.removeCallbacks(tarda);
                ((ViewGroup) tapa.getParent()).removeView(tapa);
            }
        });
    }

    /**
     * Android puede cerrar el motor que dibuja la página, sobre todo con la app atrás y poca memoria. Si nadie lo atiende, cierra
     * también la app entera y se corta la llamada que esté sonando. Aquí solo se quita la página, y se abre otra si se estaba viendo.
     */
    private final WebViewListener siSeCaeLaPagina = new WebViewListener() {
        @Override
        public boolean onRenderProcessGone(WebView pagina, RenderProcessGoneDetail detalle) {
            Log.w("Caseta", "Se cerró el motor de la página; falló: " + detalle.didCrash());
            boolean seVeia = getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED);
            finish();
            if (seVeia) startActivity(new Intent(MainActivity.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
            return true;
        }
    };

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        abrirRuta(intent);
    }

    /** Esta pantalla la puede abrir cualquier app del celular: solo se aceptan pantallas de Condomia, nunca una dirección completa. */
    private void abrirRuta(Intent intent) {
        String ruta = intent.getStringExtra(RUTA);
        if (ruta != null && ruta.matches("/(residente|admin|vigilante|proveedor|contador)(/[a-z0-9-]+)*(\\?casa=[0-9a-f-]{36})?(#[a-z0-9-]+)?") && getBridge() != null) {
            getBridge().getWebView().loadUrl(Servidor.base() + ruta);
        }
    }
}
