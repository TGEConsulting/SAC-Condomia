package mx.condomia.app.caseta;

import android.content.Context;
import android.content.SharedPreferences;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Las claves de este celular para abrir sus avisos. Se crean aquí la primera vez y se guardan en el espacio privado de la app, sin
 * copia de seguridad (AndroidManifest.xml). La privada nunca sale; las otras dos se le dan a Condomia para que cierre los avisos.
 */
final class Claves {

    /** El único dato que viaja por Google. */
    static final String CIFRADO = "cifrado";

    private final KeyPair par;
    private final byte[] auth;

    private Claves(KeyPair par, byte[] auth) {
        this.par = par;
        this.auth = auth;
    }

    static synchronized Claves de(Context c) throws GeneralSecurityException {
        SharedPreferences datos = c.getSharedPreferences("claves", Context.MODE_PRIVATE);
        String privada = datos.getString("privada", null), publica = datos.getString("publica", null), auth = datos.getString("auth", null);
        if (privada != null && publica != null && auth != null) {
            KeyFactory f = KeyFactory.getInstance("EC");
            KeyPair par = new KeyPair(f.generatePublic(new X509EncodedKeySpec(leer(publica))), f.generatePrivate(new PKCS8EncodedKeySpec(leer(privada))));
            return new Claves(par, leer(auth));
        }
        Claves nuevas = new Claves(Cifrado.crearClaves(), new byte[16]);
        new SecureRandom().nextBytes(nuevas.auth);
        // Se espera a que queden guardadas: si no, Condomia cerraría avisos que este celular ya no podría abrir.
        boolean guardadas = datos.edit()
            .putString("privada", escribir(nuevas.par.getPrivate().getEncoded()))
            .putString("publica", escribir(nuevas.par.getPublic().getEncoded()))
            .putString("auth", escribir(nuevas.auth))
            .commit();
        if (!guardadas) throw new GeneralSecurityException("No se pudieron guardar las claves");
        return nuevas;
    }

    String p256dh() {
        return escribir(Cifrado.punto(par.getPublic()));
    }

    String auth() {
        return escribir(auth);
    }

    /** Los datos del aviso. Falla si viene sin cifrar: Condomia nunca los manda así. */
    Map<String, String> abrir(Map<String, String> aviso) throws GeneralSecurityException {
        String cifrado = aviso.get(CIFRADO);
        if (cifrado == null) throw new GeneralSecurityException("Aviso sin cifrar");
        try {
            JSONObject o = new JSONObject(Cifrado.abrir(leer(cifrado), par, auth));
            Map<String, String> datos = new HashMap<>();
            for (Iterator<String> i = o.keys(); i.hasNext(); ) {
                String clave = i.next();
                datos.put(clave, o.getString(clave));
            }
            return datos;
        } catch (JSONException | IllegalArgumentException e) {
            throw new GeneralSecurityException("Aviso ilegible"); // sin la causa: podría citar el texto
        }
    }

    private static byte[] leer(String t) {
        return Base64.getUrlDecoder().decode(t);
    }

    private static String escribir(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }
}
