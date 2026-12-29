package mx.condomia.app.caseta;

import android.content.Context;
import android.webkit.CookieManager;
import androidx.annotation.Nullable;
import androidx.annotation.VisibleForTesting;
import com.getcapacitor.CapConfig;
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

    private static final String CONDOMIA = "https://condomia.mx";
    private static String base = CONDOMIA;

    private Servidor() {}

    public static String base() {
        return base;
    }

    @VisibleForTesting
    static void usar(String otra) {
        base = otra;
    }

    /** Null: la de capacitor.config.json. Solo cambia en las pruebas, que nunca abren condomia.mx. */
    @Nullable
    public static CapConfig configuracion(Context c) {
        return base.equals(CONDOMIA) ? null : new CapConfig.Builder(c).setServerUrl(base + "/panel").create();
    }

    enum Estado { SUENA, PERDIDA, TERMINADA }

    enum Respuesta { AUTORIZADA, NO_AUTORIZADA, YA_TERMINO, SIN_SESION }

    /** El permiso para entrar a una conversación, o por qué no se pudo contestar. */
    public static final class Pase {

        /** ok, ya_contestada, ya_respondida, cancelada, tarde, terminada, sin_voz o sin_sesion. */
        final String resultado;
        final String url;
        final String pase;
        final int segundos;

        Pase(String resultado, String url, String pase, int segundos) {
            this.resultado = resultado;
            this.url = url;
            this.pase = pase;
            this.segundos = segundos;
        }

        boolean listo() {
            return resultado.equals("ok") && !url.isEmpty() && !pase.isEmpty();
        }
    }

    /** ¿La llamada sigue sonando? No pide sesión: el celular tiene que callarse aunque la suya haya vencido. */
    static Estado preguntar(Llamada l) throws IOException {
        HttpURLConnection c = abrir("/api/interfon/suena?" + (l.deCasa() ? "casa=" : "id=") + l.id, 2000);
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
        try {
            HttpURLConnection c = mandar("/api/interfon/responder", new JSONObject().put("llamada", llamada).put("autoriza", autoriza));
            try {
                int codigo = c.getResponseCode();
                if (sinSesion(codigo)) return Respuesta.SIN_SESION;
                if (codigo != 200) throw new IOException("Respuesta no aceptada: " + codigo);
                String estado = new JSONObject(leer(c)).optString("estado");
                if (estado.equals("autorizada")) return Respuesta.AUTORIZADA;
                if (estado.equals("no_autorizada")) return Respuesta.NO_AUTORIZADA;
                return Respuesta.YA_TERMINO;
            } finally {
                c.disconnect();
            }
        } catch (JSONException e) {
            throw new IOException(e);
        }
    }

    /** Contesta para hablar. No autoriza nada: el servidor avisa a la caseta y da un pase que solo sirve para esta llamada. */
    static Pase contestar(String llamada) throws IOException {
        try {
            HttpURLConnection c = mandar("/api/interfon/voz", new JSONObject().put("llamada", llamada).put("contestar", true));
            try {
                int codigo = c.getResponseCode();
                if (sinSesion(codigo)) return new Pase("sin_sesion", "", "", 0);
                if (codigo == 404) return new Pase("sin_voz", "", "", 0);
                if (codigo != 200 && codigo != 409) throw new IOException("No se pudo contestar: " + codigo);
                JSONObject d = new JSONObject(leer(c));
                return new Pase(d.optString("resultado", "terminada"), d.optString("url"), d.optString("pase"), d.optInt("segundos"));
            } finally {
                c.disconnect();
            }
        } catch (JSONException e) {
            throw new IOException(e);
        }
    }

    /** proxy.ts manda a iniciar sesión con una redirección. */
    private static boolean sinSesion(int codigo) {
        return codigo == 401 || (codigo >= 300 && codigo < 400);
    }

    private static HttpURLConnection mandar(String ruta, JSONObject cuerpo) throws IOException {
        CookieManager galletas = CookieManager.getInstance();
        HttpURLConnection c = abrir(ruta, 8000);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Origin", base); // las rutas solo aceptan a la propia Condomia
        String sesion = galletas.getCookie(base);
        if (sesion != null) c.setRequestProperty("Cookie", sesion);
        c.getOutputStream().write(cuerpo.toString().getBytes(StandardCharsets.UTF_8));
        c.getResponseCode();
        // El servidor pudo renovar la sesión: si no se guarda la nueva, la app quedaría con una que ya no sirve.
        for (Map.Entry<String, List<String>> h : c.getHeaderFields().entrySet()) {
            if ("Set-Cookie".equalsIgnoreCase(h.getKey())) for (String g : h.getValue()) galletas.setCookie(base, g);
        }
        galletas.flush();
        return c;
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
        try (InputStream in = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream()) {
            ByteArrayOutputStream todo = new ByteArrayOutputStream();
            byte[] parte = new byte[4096];
            for (int n; (n = in.read(parte)) > 0; ) todo.write(parte, 0, n);
            return todo.toString("UTF-8");
        }
    }
}
