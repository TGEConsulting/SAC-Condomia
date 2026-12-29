package mx.condomia.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.annotation.VisibleForTesting;
import androidx.core.content.FileProvider;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import mx.condomia.app.caseta.Servidor;

/**
 * Los Excel y PDF de Condomia. Un navegador los descarga solo; dentro de una app hay que hacerlo aquí. Se bajan con la sesión abierta, solo
 * de Condomia, quedan en las descargas del celular y se abren.
 */
final class Descargas {

    private static final ExecutorService red = Executors.newSingleThreadExecutor();
    private static final Pattern NOMBRE = Pattern.compile("filename\\*=UTF-8''([^;]+)", Pattern.CASE_INSENSITIVE);
    /** Dónde quedó la última. Para las pruebas. */
    @VisibleForTesting
    static volatile Uri ultima;

    private Descargas() {}

    static void atender(Activity a, WebView pagina) {
        pagina.setDownloadListener((url, agente, disposicion, tipo, bytes) -> {
            if (!url.startsWith(Servidor.base() + "/")) return; // lo de fuera lo abre el navegador del celular
            Log.i("Caseta", "Descarga un archivo de Condomia");
            avisar(a, R.string.descargando);
            red.execute(() -> {
                try {
                    Uri donde = bajar(a, url, agente);
                    ultima = donde;
                    Log.i("Caseta", "Descargado");
                    new Handler(Looper.getMainLooper()).post(() -> abrir(a, donde));
                } catch (IOException | RuntimeException e) {
                    Log.w("Caseta", "No se pudo descargar", e);
                    avisar(a, R.string.descarga_fallo);
                }
            });
        });
    }

    /**
     * En un motor de páginas viejo (el de fábrica de Android 11) Capacitor pide él cada página para meterle lo de la app, y entrega también
     * los archivos como si fueran texto. Aquí se le devuelven al motor, que los trata como descarga. En los nuevos no hace nada.
     */
    static BridgeWebViewClient cliente(Bridge puente) {
        return new BridgeWebViewClient(puente) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView pagina, WebResourceRequest pide) {
                WebResourceResponse r = super.shouldInterceptRequest(pagina, pide);
                String url = pide.getUrl().toString();
                if (r == null || !pide.isForMainFrame() || !url.startsWith(Servidor.base() + "/")) return r;
                try {
                    HttpURLConnection c = conectar(url, pide.getRequestHeaders().get("User-Agent"));
                    c.setRequestMethod("HEAD");
                    boolean archivo = c.getResponseCode() == 200 && (String.valueOf(c.getHeaderField("Content-Disposition")).startsWith("attachment") || "application/pdf".equals(c.getContentType()));
                    c.disconnect();
                    if (!archivo) return r;
                    if (r.getData() != null) r.getData().close();
                    return null;
                } catch (IOException e) {
                    return r;
                }
            }
        };
    }

    private static HttpURLConnection conectar(String url, String agente) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false); // una redirección sería iniciar sesión: no es el archivo
        c.setConnectTimeout(15_000);
        c.setReadTimeout(60_000);
        if (agente != null) c.setRequestProperty("User-Agent", agente);
        String sesion = CookieManager.getInstance().getCookie(Servidor.base());
        if (sesion != null) c.setRequestProperty("Cookie", sesion);
        return c;
    }

    private static Uri bajar(Activity a, String url, String agente) throws IOException {
        HttpURLConnection c = conectar(url, agente);
        try {
            if (c.getResponseCode() != 200) throw new IOException("Respuesta " + c.getResponseCode());
            String disposicion = c.getHeaderField("Content-Disposition");
            String tipo = c.getContentType() == null ? "application/octet-stream" : c.getContentType().split(";")[0].trim();
            try (InputStream in = c.getInputStream()) {
                return guardar(a, nombre(url, disposicion, tipo), tipo, in);
            }
        } finally {
            c.disconnect();
        }
    }

    @VisibleForTesting
    static String nombre(String url, String disposicion, String tipo) throws IOException {
        Matcher m = NOMBRE.matcher(disposicion == null ? "" : disposicion);
        String n = m.find() ? URLDecoder.decode(m.group(1).replace("+", "%2B"), "UTF-8") : URLUtil.guessFileName(url, disposicion, tipo);
        n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim().replaceAll("^\\.+", ""); // nunca una carpeta
        return n.isEmpty() ? "Condomia" : n;
    }

    private static Uri guardar(Activity a, String nombre, String tipo, InputStream in) throws IOException {
        if (Build.VERSION.SDK_INT < 29) {
            // Antes de Android 10, la carpeta de descargas pide otro permiso: queda dentro de la app y desde el lector se guarda donde se quiera.
            File carpeta = new File(a.getCacheDir(), "descargas");
            if (!carpeta.isDirectory() && !carpeta.mkdirs()) throw new IOException("Sin espacio");
            File f = new File(carpeta, nombre);
            try (OutputStream out = new FileOutputStream(f)) {
                copiar(in, out);
            }
            return FileProvider.getUriForFile(a, a.getPackageName() + ".fileprovider", f);
        }
        ContentResolver r = a.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre);
        v.put(MediaStore.MediaColumns.MIME_TYPE, tipo);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Condomia");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("Android no dio dónde guardarlo");
        try {
            try (OutputStream out = r.openOutputStream(u)) {
                if (out == null) throw new IOException("Android no abrió el archivo");
                copiar(in, out);
            }
            ContentValues listo = new ContentValues();
            listo.put(MediaStore.MediaColumns.IS_PENDING, 0);
            r.update(u, listo, null, null);
            return u;
        } catch (IOException | RuntimeException e) {
            r.delete(u, null, null); // no dejar uno a medias
            throw e;
        }
    }

    private static void copiar(InputStream in, OutputStream out) throws IOException {
        byte[] parte = new byte[16384];
        for (int n; (n = in.read(parte)) > 0; ) out.write(parte, 0, n);
    }

    private static void abrir(Activity a, Uri u) {
        avisar(a, R.string.descarga_lista);
        if (a.isFinishing()) return;
        try {
            a.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, a.getContentResolver().getType(u)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (ActivityNotFoundException e) {
            // Sin app para abrirlo, igual quedó guardado.
            if (Build.VERSION.SDK_INT < 29) a.startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("*/*").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null));
        }
    }

    private static void avisar(Activity a, int texto) {
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(a.getApplicationContext(), texto, Toast.LENGTH_LONG).show());
    }
}
