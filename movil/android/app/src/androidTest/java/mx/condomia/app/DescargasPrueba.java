package mx.condomia.app;

import android.net.Uri;

/** Deja que las pruebas del paquete «caseta» vean la última descarga. */
public final class DescargasPrueba {

    private DescargasPrueba() {}

    public static Uri ultima() {
        return Descargas.ultima;
    }
}
