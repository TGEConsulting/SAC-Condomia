package mx.condomia.app.caseta;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.math.BigInteger;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Los avisos llegan cerrados y solo este celular los abre. Las claves y el primer texto son el ejemplo público del estándar (RFC 8291). */
@RunWith(AndroidJUnit4.class)
public class CifradoTest {

    private static final String PRIVADA = "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94";
    private static final String PUBLICA = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    private static final String AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
    private static final String DEL_ESTANDAR =
        "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
    /** Cerrados para esas claves con la librería que usa el servidor (web-push). */
    private static final String LLAMADA =
        "g5aP8_LAmGx65f4AKj1anQAAEABBBN7xQV-kBsu67EQ2Y8LpKsOK4-SEtgXC-rkBjeAqQhKuGhhjM65J8Iwubi_L3-CFx15Z_auP8oYQjkzvY12RX4Ec4nbfFzYZajLuwMgLWAF5tv3G1Haghu1Lz4MpiFw6MUOEEsOm9_m3mKvfhJ-4c0V37yqjLpZ2NVNH1CwSZw_fMEqzHeFf5Bo7bUPTBmO7Kp75THqxQZG_Xy4mtLWGFGquTbd9r1XnFZ9jn1OS39dVM0_fx4THD7WLRNFzfryPAc5jUnY_EK4R9LQsOKxyZWGYjdEjUptXbuFZDqhPuQbveKMlAlj7CR8nVrJEAX02kTwheuhlkySH8E4t4CUI-X-oIB9r8rM-ORKTGo2w81j7qsHOx5BHxOehRaTrftQsipdO120uDQKyQ3I6cbUQ7d0RDvY";
    private static final String PAQUETE =
        "jPhzzD2eutFF2wOGKplasgAAEABBBCTeIiUsG5uulprP3zX8-dPnW4OPA0pgwuqXiftOuth-CB8gWWUp41Uxr0jvrTVfS7f-mP2o44PzmxBDcEk2I8n68r3MudSacfrUqBvN7pcrK2ulEMJwN4ixrbh0w8R2ahb32zhW19Ds8zX0iPJi2u_7WNZbzIrRpT_3Webjlz3q0QDjTyZ9JOVi28o9fbDq0tKh4TWdkQFpuaYO2TqeknKyf9Eh0v3Ohc833g";
    private static final String ID = "11111111-1111-4111-8111-111111111111";

    private final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final NotificationManager nm = c.getSystemService(NotificationManager.class);
    private final SharedPreferences guardadas = c.getSharedPreferences("claves", Context.MODE_PRIVATE);

    @Before
    public void preparar() throws Exception {
        if (Build.VERSION.SDK_INT >= 33) InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(c.getPackageName(), "android.permission.POST_NOTIFICATIONS");
        Servidor.usar("http://127.0.0.1:9"); // nadie contesta ahí: las pruebas nunca abren condomia.mx
        nm.cancelAll();
        guardadas.edit().clear().commit();
    }

    @After
    public void limpiar() {
        TimbreService.terminar(ID);
        guardadas.edit().clear().commit();
        SystemClock.sleep(1000);
        nm.cancelAll();
    }

    @Test
    public void abreElEjemploDelEstandar() throws Exception {
        assertEquals("When I grow up, I want to be a watermelon", Cifrado.abrir(b(DEL_ESTANDAR), delEstandar(), b(AUTH)));
    }

    @Test
    public void noAbreLoAlteradoNiLoDeOtroCelular() throws Exception {
        byte[] aviso = b(DEL_ESTANDAR);
        aviso[aviso.length - 1] ^= 1;
        assertFalse("alterado", abre(aviso, delEstandar()));
        assertFalse("de otro celular", abre(b(DEL_ESTANDAR), Cifrado.crearClaves()));
        assertFalse("incompleto", abre(Arrays.copyOf(b(DEL_ESTANDAR), 90), delEstandar()));
        assertFalse("vacío", abre(new byte[0], delEstandar()));
    }

    @Test
    public void lasClavesSeCreanUnaVezYSeConservan() throws Exception {
        Claves una = Claves.de(c), otra = Claves.de(c);
        assertEquals(una.p256dh(), otra.p256dh());
        assertEquals(una.auth(), otra.auth());
        assertTrue(una.p256dh(), una.p256dh().matches("B[A-Za-z0-9_-]{86}")); // como las pide celulares_app_cifrado.sql
        assertTrue(una.auth(), una.auth().matches("[A-Za-z0-9_-]{22}"));
        guardadas.edit().clear().commit();
        assertNotEquals("cada instalación tiene las suyas", una.p256dh(), Claves.de(c).p256dh());
    }

    @Test
    public void unaLlamadaCifradaSuena() throws Exception {
        usarLasDelEstandar();
        AvisosService.recibir(c, Collections.singletonMap(Claves.CIFRADO, LLAMADA));
        StatusBarNotification s = espera(Avisos.SONANDO);
        assertNotNull("suena", s);
        assertEquals("Llaman de la caseta", s.getNotification().extras.getString(Notification.EXTRA_TITLE));
        assertEquals("Visita: Persona de Prueba", String.valueOf(s.getNotification().extras.getCharSequence(Notification.EXTRA_TEXT)));
    }

    @Test
    public void unAvisoCifradoSeLee() throws Exception {
        usarLasDelEstandar();
        AvisosService.recibir(c, Collections.singletonMap(Claves.CIFRADO, PAQUETE));
        StatusBarNotification s = espera(Avisos.GENERAL);
        assertNotNull(s);
        assertEquals("Llegó un paquete", s.getNotification().extras.getString(Notification.EXTRA_TITLE));
    }

    /** Sin cifrar no lo manda Condomia: no suena ni se muestra su texto, solo que hay algo que ver. */
    @Test
    public void loQueNoSePuedeAbrirNoSeMuestraNiSuena() {
        Map<String, String> suelto = new HashMap<>();
        suelto.put("llamada", ID);
        suelto.put("segundos", "30");
        suelto.put("titulo", "Texto sin cifrar");
        AvisosService.recibir(c, suelto);
        StatusBarNotification s = espera(Avisos.GENERAL);
        assertNotNull(s);
        assertFalse(String.valueOf(s.getNotification().extras.getString(Notification.EXTRA_TITLE)).contains("Texto sin cifrar"));
        SystemClock.sleep(1000);
        assertNull("no suena", aviso(Avisos.SONANDO));
        nm.cancelAll();
        SystemClock.sleep(500);
        AvisosService.recibir(c, Collections.singletonMap(Claves.CIFRADO, LLAMADA)); // cerrada para otro celular
        assertNotNull(espera(Avisos.GENERAL));
        SystemClock.sleep(1000);
        assertNull("no suena", aviso(Avisos.SONANDO));
    }

    private void usarLasDelEstandar() throws Exception {
        KeyPair par = delEstandar();
        Base64.Encoder e = Base64.getUrlEncoder().withoutPadding();
        guardadas.edit()
            .putString("privada", e.encodeToString(par.getPrivate().getEncoded()))
            .putString("publica", e.encodeToString(par.getPublic().getEncoded()))
            .putString("auth", AUTH)
            .commit();
        assertEquals(PUBLICA, Claves.de(c).p256dh());
    }

    private static KeyPair delEstandar() throws GeneralSecurityException {
        ECParameterSpec curva = ((ECPublicKey) Cifrado.crearClaves().getPublic()).getParams();
        byte[] p = b(PUBLICA);
        KeyFactory f = KeyFactory.getInstance("EC");
        ECPoint punto = new ECPoint(new BigInteger(1, Arrays.copyOfRange(p, 1, 33)), new BigInteger(1, Arrays.copyOfRange(p, 33, 65)));
        return new KeyPair(f.generatePublic(new ECPublicKeySpec(punto, curva)), f.generatePrivate(new ECPrivateKeySpec(new BigInteger(1, b(PRIVADA)), curva)));
    }

    private static boolean abre(byte[] aviso, KeyPair claves) {
        try {
            Cifrado.abrir(aviso, claves, b(AUTH));
            return true;
        } catch (GeneralSecurityException e) {
            return false;
        }
    }

    private StatusBarNotification espera(int cual) {
        for (int i = 0; i < 50 && aviso(cual) == null; i++) SystemClock.sleep(100);
        return aviso(cual);
    }

    private StatusBarNotification aviso(int cual) {
        for (StatusBarNotification s : nm.getActiveNotifications()) if (s.getId() == cual) return s;
        return null;
    }

    private static byte[] b(String t) {
        return Base64.getUrlDecoder().decode(t);
    }
}
