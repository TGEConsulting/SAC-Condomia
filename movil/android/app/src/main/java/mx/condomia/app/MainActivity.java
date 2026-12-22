package mx.condomia.app;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import mx.condomia.app.caseta.CasetaPlugin;
import mx.condomia.app.caseta.Servidor;

/** Condomia tal como está en condomia.mx. Lo propio del celular (la llamada de la caseta) vive en el paquete «caseta». */
public class MainActivity extends BridgeActivity {

    /** Pantalla de Condomia que se debe abrir, por ejemplo la de una llamada. */
    public static final String RUTA = "ruta";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CasetaPlugin.class);
        config = Servidor.configuracion(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (savedInstanceState == null) abrirRuta(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        abrirRuta(intent);
    }

    /** Esta pantalla la puede abrir cualquier app del celular: solo se aceptan pantallas de Condomia, nunca una dirección completa. */
    private void abrirRuta(Intent intent) {
        String ruta = intent.getStringExtra(RUTA);
        if (ruta != null && ruta.matches("/(residente|admin|vigilante|proveedor)(/[a-z0-9-]+)*(#[a-z0-9-]+)?") && getBridge() != null) {
            getBridge().getWebView().loadUrl(Servidor.base() + ruta);
        }
    }
}
