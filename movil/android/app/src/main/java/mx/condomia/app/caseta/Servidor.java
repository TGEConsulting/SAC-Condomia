package mx.condomia.app.caseta;

import android.webkit.CookieManager;
import androidx.annotation.VisibleForTesting;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Lo que la llamada le pregunta y le contesta a condomia.mx. Usa las mismas rutas que los avisos web (public/sw.js) y la
 * sesión que la persona ya inició dentro de la app: aquí no se guarda ninguna contraseña ni llave.
 */
public final class Servidor {

    private static String base = "https://condomia.mx";

    private Servidor() {}

    public static String base() {
        return base;
    }

    @VisibleForTesting
    static void usar(String otra) {
        base = otra;
    }

    enum Estado { SUENA, PERDIDA, TERMINADA }

    enum Respuesta { AUTORIZADA, NO_AUTORIZADA, YA_TERMINO, SIN_SESION }

    /** ¿La llamada sigue sonando? No pide sesión: el celular tiene que callarse aunque la suya haya vencido. */
    static Estado preguntar(String llamada) throws IOException {
        HttpURLConnection c = abrir("/api/interfon/suena?id=" + llamada, 2000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("Sin respuesta: " + c.getResponseCode());
            JSONObject d = new JSONObject(leer(c));
            if (d.getBoolean("suena")) return Estado.SUENA;
            return d.optBoolean("perdida") ? Estado.PERDIDA : Estado.TERMINADA;
        } catch (JSONException e) {
            throw new IOException(e);
        } finally {
            c.disconnect();
        }
    }

    /** Manda la respuesta de la casa con la sesión de la app. La base comprueba que la persona viva en esa casa. */
    static Respuesta responder(String llamada, boolean autoriza) throws IOException {
        CookieManager galletas = CookieManager.getInstance();
        HttpURLConnection c = abrir("/api/interfon/responder", 8000);
        try {
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Origin", base); // la ruta solo acepta respuestas de la propia Condomia
            String sesion = galletas.getCookie(base);
            if (sesion != null) c.setRequestProperty("Cookie", sesion);
            c.getOutputStream().write(new JSONObject().put("llamada", llamada).put("autoriza", autoriza).toString().getBytes(StandardCharsets.UTF_8));
            int codigo = c.getResponseCode();
            // El servidor pudo renovar la sesión: si no se guarda la nueva, la app quedaría con una que ya no sirve.
            for (Map.Entry<String, List<String>> h : c.getHeaderFields().entrySet()) {
                if ("Set-Cookie".equalsIgnoreCase(h.getKey())) for (String g : h.getValue()) galletas.setCookie(base, g);
            }
            galletas.flush();
            if (codigo == 401 || (codigo >= 300 && codigo < 400)) return Respuesta.SIN_SESION; // proxy.ts manda a iniciar sesión
            if (codigo != 200) throw new IOException("Respuesta no aceptada: " + codigo);
            String estado = new JSONObject(leer(c)).optString("estado");
            if (estado.equals("autorizada")) return Respuesta.AUTORIZADA;
            if (estado.equals("no_autorizada")) return Respuesta.NO_AUTORIZADA;
            return Respuesta.YA_TERMINO;
        } catch (JSONException e) {
            throw new IOException(e);
        } finally {
            c.disconnect();
        }
    }

    private static HttpURLConnection abrir(String ruta, int ms) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(base + ruta).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        c.setConnectTimeout(ms);
        c.setReadTimeout(ms);
        return c;
    }

    private static String leer(HttpURLConnection c) throws IOException {
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream todo = new ByteArrayOutputStream();
            byte[] parte = new byte[4096];
            for (int n; (n = in.read(parte)) > 0; ) todo.write(parte, 0, n);
            return todo.toString("UTF-8");
        }
    }
}
