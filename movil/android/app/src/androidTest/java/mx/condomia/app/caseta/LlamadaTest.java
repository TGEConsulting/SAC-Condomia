package mx.condomia.app.caseta;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import android.app.Instrumentation;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.BySelector;
import androidx.test.uiautomator.StaleObjectException;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.UiObject2;
import androidx.test.uiautomator.Until;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.io.FileInputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.regex.Pattern;
import mx.condomia.app.MainActivity;
import mx.condomia.app.R;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** La llamada completa en un Android de verdad (emulador): suena, se ve, se contesta y se calla. Datos inventados. */
@RunWith(AndroidJUnit4.class)
public class LlamadaTest {

    private final Instrumentation in = InstrumentationRegistry.getInstrumentation();
    private final Context c = in.getTargetContext();
    private final NotificationManager nm = c.getSystemService(NotificationManager.class);
    private final UiDevice cel = UiDevice.getInstance(in);
    private CasetaSimulada caseta;
    private String id;

    /**
     * La app pone el tono enseguida. Desde Android 17 lo pone el aviso, y estas pruebas avisan tan seguido que a veces Android calla el
     * primero y el segundo («enfriamiento»): el tercer intento es a los 9 segundos.
     */
    private static final long TONO_MS = Tono.loPoneLaApp() ? 5000 : 12000;

    @Before
    public void preparar() throws Exception {
        caseta = new CasetaSimulada();
        Servidor.usar(caseta.base());
        id = UUID.randomUUID().toString();
        if (Build.VERSION.SDK_INT >= 33) orden("pm grant " + c.getPackageName() + " android.permission.POST_NOTIFICATIONS");
        desbloquear();
        nm.cancelAll();
    }

    @After
    public void limpiar() throws Exception {
        TimbreService.terminar(id);
        TimbreService.terminar("prueba"); // si no, una prueba que falla deja sonando a la siguiente
        espera("que se calle", 5000, () -> !hayAviso(Avisos.SONANDO) && !hayAviso(Avisos.EN_SILENCIO));
        caseta.close();
        orden("locksettings clear --old 1234");
        desbloquear();
    }

    @Test
    public void suenaComoLlamadaYNoComoAviso() {
        llega(id, 1, 30);
        espera("el aviso de llamada", 5000, () -> hayAviso(Avisos.SONANDO));
        Notification n = aviso(Avisos.SONANDO).getNotification();
        assertEquals(Notification.CATEGORY_CALL, n.category);
        assertTrue("repite el tono hasta que se quite", (n.flags & Notification.FLAG_INSISTENT) != 0);
        assertNotNull("abre la pantalla completa", n.fullScreenIntent);
        espera("el tono de llamada", TONO_MS, this::sonandoTono);
        SystemClock.sleep(6000);
        assertTrue("sigue sonando sin que nadie toque nada", sonandoTono());
        foto("1-en-uso");
    }

    @Test
    public void contestarAbreLaPantallaYNoAutorizaNada() {
        llega(id, 1, 30);
        espera("el tono", TONO_MS, this::sonandoTono);
        tocarEnElAviso("Answer|Contestar|Responder");
        assertNotNull(cel.wait(Until.findObject(By.text("Autorizar").enabled(true)), 5000));
        espera("que deje de sonar al contestar", 3000, () -> !sonandoTono());
        SystemClock.sleep(1000);
        assertTrue("contestar no manda ninguna respuesta", caseta.respuestas.isEmpty());
        foto("6-contestada");
    }

    @Test
    public void rechazarSoloCallaEsteCelular() {
        llega(id, 1, 30);
        tocarEnElAviso("Decline|Rechazar");
        calladoYa();
        SystemClock.sleep(1000);
        assertTrue("rechazar no le responde a la caseta", caseta.respuestas.isEmpty());
    }

    @Test
    public void bloqueadoYApagadoEnciendeLaPantallaYAutoriza() throws Exception {
        apagar();
        llega(id, 1, 30);
        espera("que se encienda la pantalla", 8000, () -> c.getSystemService(PowerManager.class).isInteractive());
        assertNotNull("la pantalla de la llamada", cel.wait(Until.findObject(By.text("Autorizar").enabled(true)), 8000));
        espera("el tono con la pantalla abierta", TONO_MS, this::sonandoTono); // puede empezar un momento después que la pantalla
        SystemClock.sleep(6000);
        assertTrue("sigue sonando sobre el bloqueo", sonandoTono());
        foto("2-bloqueado");
        CookieManager.getInstance().setCookie(caseta.base(), "sb-prueba-auth-token=vieja");
        cel.findObject(By.text("Autorizar")).click();
        assertNotNull(cel.wait(Until.findObject(By.textStartsWith("Entrada autorizada")), 5000));
        foto("3-autorizada");
        assertEquals(1, caseta.respuestas.size());
        String peticion = caseta.respuestas.get(0);
        assertTrue(peticion, peticion.contains("\"llamada\":\"" + id + "\"") && peticion.contains("\"autoriza\":true"));
        assertTrue(peticion, peticion.contains("Origin: " + caseta.base()) && peticion.contains("sb-prueba-auth-token=vieja"));
        assertTrue("guarda la sesión renovada", CookieManager.getInstance().getCookie(caseta.base()).contains("renovada"));
        calladoYa();
        assertNull("no queda como perdida", perdida());
    }

    @Test
    public void conClaveNoAutorizaSinDesbloquear() throws Exception {
        orden("locksettings set-pin 1234");
        apagar();
        llega(id, 1, 30);
        UiObject2 si = cel.wait(Until.findObject(By.text("Autorizar").enabled(true)), 10000);
        assertNotNull("la llamada se ve sobre el bloqueo con clave", si);
        espera("el tono sobre el bloqueo con clave", TONO_MS, this::sonandoTono);
        SystemClock.sleep(6000);
        assertTrue("sigue sonando", sonandoTono());
        si.click();
        SystemClock.sleep(3000);
        foto("4-pide-desbloquear");
        assertTrue("sin la clave no se autoriza", caseta.respuestas.isEmpty());
    }

    @Test
    public void noAutorizarNoPideDesbloquear() throws Exception {
        orden("locksettings set-pin 1234");
        caseta.cuerpoRespuesta = "{\"resultado\":\"ok\",\"estado\":\"no_autorizada\"}";
        apagar();
        llega(id, 1, 30);
        UiObject2 no = cel.wait(Until.findObject(By.text("No autorizar").enabled(true)), 10000);
        assertNotNull(no);
        no.click();
        assertNotNull(cel.wait(Until.findObject(By.textStartsWith("Entrada no autorizada")), 5000));
        assertTrue(caseta.respuestas.get(0).contains("\"autoriza\":false"));
        calladoYa();
    }

    @Test
    public void seCallaSiRespondeOtraPersonaDeLaCasa() {
        llega(id, 1, 30);
        espera("el tono", TONO_MS, this::sonandoTono);
        caseta.suena = "{\"suena\":false,\"perdida\":false}";
        calladoYa();
        assertNull(perdida());
    }

    @Test
    public void seCallaSiLaCasetaCancela() {
        llega(id, 1, 30);
        espera("el tono", TONO_MS, this::sonandoTono);
        Map<String, String> fin = new HashMap<>();
        fin.put("tipo", "fin");
        fin.put("llamada", id);
        AvisosService.atender(c, fin);
        calladoYa();
    }

    @Test
    public void venceYQuedaComoPerdida() {
        llega(id, 1, 10);
        espera("el tono", TONO_MS, this::sonandoTono);
        espera("que termine a su tiempo", 13000, () -> !hayAviso(Avisos.SONANDO));
        espera("el aviso de perdida", 3000, () -> perdida() != null);
        espera("silencio", 3000, () -> !sonandoTono());
    }

    @Test
    public void elAvisoRepetidoNoVuelveASonarPeroOtroIntentoSi() {
        llega(id, 1, 30);
        espera("el tono", TONO_MS, this::sonandoTono);
        AvisosService.atender(c, fin());
        calladoYa();
        llega(id, 1, 30);
        SystemClock.sleep(3000);
        assertFalse("el mismo intento no vuelve a sonar", hayAviso(Avisos.SONANDO));
        llega(id, 2, 30);
        espera("el segundo intento", 5000, () -> hayAviso(Avisos.SONANDO));
    }

    @Test
    public void sinSesionAbreCondomiaEnLaLlamada() {
        caseta.respuesta = "HTTP/1.1 307 Temporary Redirect\r\nLocation: /login\r\n";
        // Se intercepta la apertura para no cargar condomia.mx desde la prueba.
        Instrumentation.ActivityMonitor abre = in.addMonitor(MainActivity.class.getName(), null, true);
        apagar();
        llega(id, 1, 30);
        UiObject2 no = cel.wait(Until.findObject(By.text("No autorizar").enabled(true)), 10000);
        assertNotNull(no);
        no.click();
        espera("que abra Condomia", 5000, () -> abre.getHits() == 1);
        in.removeMonitor(abre);
        calladoYa();
    }

    @Test
    public void siFallaLaRedDejaIntentarDeNuevo() throws Exception {
        apagar();
        llega(id, 1, 30);
        UiObject2 no = cel.wait(Until.findObject(By.text("No autorizar").enabled(true)), 10000);
        assertNotNull(no);
        caseta.respuesta = "HTTP/1.1 500 Error\r\n";
        no.click();
        assertNotNull(cel.wait(Until.findObject(By.textStartsWith("No se pudo enviar")), 5000));
        assertNotNull("los botones vuelven", cel.wait(Until.findObject(By.text("No autorizar").enabled(true)), 3000));
        foto("5-sin-conexion");
    }

    @Test
    public void datosRarosNoSuenan() {
        llega("../../etc", 1, 30);
        llega(id, 1, 0);
        SystemClock.sleep(2000);
        assertFalse(hayAviso(Avisos.SONANDO));
    }

    @Test
    public void unAvisoComunNoSuenaComoLlamada() {
        Map<String, String> d = new HashMap<>();
        d.put("titulo", "Llegó un paquete");
        d.put("cuerpo", "Persona de Prueba lo dejó en la caseta");
        d.put("url", "/residente/visitas");
        AvisosService.atender(c, d);
        espera("el aviso", 3000, () -> comun() != null);
        assertEquals(Avisos.CANAL_GENERAL, comun().getNotification().getChannelId());
        assertEquals("Llegó un paquete", comun().getNotification().extras.getString(Notification.EXTRA_TITLE));
        SystemClock.sleep(1000);
        assertFalse("no usa el tono de llamada", sonandoTono() || hayAviso(Avisos.SONANDO));
    }

    @Test
    public void laPruebaDesdeCondomiaSuenaSinPreguntarNiQuedarPerdida() {
        caseta.suena = "{\"suena\":false,\"perdida\":false}"; // si preguntara por ella, se callaría
        Map<String, String> d = new HashMap<>();
        d.put("prueba", "1");
        d.put("segundos", "30");
        AvisosService.atender(c, d);
        espera("el tono", TONO_MS, this::sonandoTono);
        SystemClock.sleep(3000);
        assertTrue("sigue sonando", sonandoTono());
        TimbreService.terminar("prueba");
        calladoYa();
    }

    /** La página de Condomia dentro de la app: sabe que está en la app, pide el registro y calla el tono al atender. */
    @Test
    public void laPaginaDeCondomiaHablaConLaApp() {
        // Con <head>, como las páginas de Condomia: en un motor viejo (Android 11 de fábrica) ahí mete Capacitor lo de la app.
        caseta.pagina =
            "<!doctype html><html><head><title>Condomia</title></head><p>Panel de prueba</p><script>(async () => {" +
            "const app = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Caseta;" +
            "const contar = (o) => fetch('/resultado', { method: 'POST', body: JSON.stringify(o) });" +
            "if (!app) return contar({ sin: 'app' });" +
            // Primero, como en Condomia: callar el timbre no espera a que Firebase termine de borrar y dar otro registro.
            "setInterval(async () => { const id = await (await fetch('/callar')).text(); if (id) app.callar({ llamada: id }); }, 500);" +
            "try { const uno = await app.registrar(); await contar({ ...(await app.estado()), ...uno });" +
            // Al cerrar la sesión se borra en Firebase, y a la siguiente persona le toca otro. Al final se borra también el de esta prueba.
            "await app.olvidar(); const dos = await app.registrar(); await app.olvidar();" +
            "await contar({ hubo: !!uno.registro && !!dos.registro, repetido: !!uno.registro && uno.registro === dos.registro }); } catch (e) { await contar({ error: String(e) }); }" +
            "})()</script>";
        c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        espera("que la página conteste", 30000, () -> !caseta.resultados.isEmpty());
        String dijo = caseta.resultados.get(0);
        assertTrue(dijo, dijo.contains("\"avisos\":true") && dijo.contains("\"timbre\":true"));
        // La huella depende del motor de páginas, no de Android: con uno viejo la app dice que no y se entra con contraseña.
        String motor = WebViewCompat.getCurrentWebViewPackage(c).versionName;
        boolean puede = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_AUTHENTICATION);
        Log.i("Caseta", "Huella: motor " + motor + ", puede: " + puede);
        assertTrue("motor " + motor + ": " + dijo, dijo.contains("\"huella\":" + puede));
        assertTrue(dijo, dijo.contains("\"registro\":\"") && dijo.contains("\"modelo\":\"" + Build.MODEL + "\""));
        assertTrue(dijo, dijo.contains("\"p256dh\":\"B") && dijo.contains("\"auth\":\"") && !dijo.contains("privada"));
        llega(id, 1, 30);
        espera("el tono con la app abierta", TONO_MS, this::sonandoTono);
        foto("7-app-abierta");
        caseta.porCallar = id;
        espera("que la página pida callar el timbre", 15000, () -> caseta.pidioCallar);
        calladoYa();
        assertNull("atendida en la página: no queda como perdida", perdida());
        espera("que la página cierre la sesión", 60000, () -> caseta.resultados.size() > 1);
        String despues = caseta.resultados.get(1);
        Log.i("Caseta", "Prueba de cerrar la sesión: " + despues); // «hubo» dice si había conexión con Firebase
        assertTrue(despues, despues.contains("\"repetido\":false"));
    }

    /** Con internet lento y el celular en modo oscuro la pantalla no se queda en negro: dice que está abriendo. */
    @Test
    public void mientrasLlegaLaPaginaNoSeQuedaEnNegro() {
        caseta.pagina = "<!doctype html><html><head><title>Condomia</title></head><p>Panel de prueba</p>";
        caseta.tardaPagina = 8000;
        orden("cmd uimode night yes");
        try {
            MainActivity app = abreCondomia();
            assertNotNull("dice que está abriendo", cel.wait(Until.findObject(By.text("Abriendo Condomia…")), 6000));
            SystemClock.sleep(500);
            foto("8-abriendo");
            int claro = claridadDeLaPantalla();
            Log.i("Caseta", "Claridad mientras abre, de 0 a 255: " + claro);
            assertTrue("la pantalla está oscura: " + claro, claro > 150);
            paginaALaVista(app, "Panel de prueba", 20000);
            assertTrue("se quita sola", cel.wait(Until.gone(By.text("Abriendo Condomia…")), 3000));
        } finally {
            orden("cmd uimode night no");
        }
    }

    /** Si la página no llega, se puede pedir otra vez sin cerrar la app. */
    @Test
    public void siLaPaginaNoLlegaDejaPedirlaOtraVez() {
        caseta.pagina = "<!doctype html><html><head><title>Condomia</title></head><p>Panel de prueba</p>";
        caseta.tardaPagina = 10000;
        long antes = MainActivity.paciencia;
        MainActivity.paciencia = 2000;
        try {
            MainActivity app = abreCondomia();
            UiObject2 boton = cel.wait(Until.findObject(By.text("Volver a intentar")), 9000);
            assertNotNull("ofrece intentar otra vez", boton);
            MainActivity.paciencia = antes;
            boton.click();
            paginaALaVista(app, "Panel de prueba", 25000);
            assertTrue("la pidió otra vez", caseta.paginasPedidas > 1);
            assertTrue(cel.wait(Until.gone(By.text("Volver a intentar")), 3000));
        } finally {
            MainActivity.paciencia = antes;
        }
    }

    private int claridadDeLaPantalla() {
        android.graphics.Bitmap foto = in.getUiAutomation().takeScreenshot().copy(android.graphics.Bitmap.Config.ARGB_8888, false);
        long suma = 0;
        int puntos = 0;
        for (int y = foto.getHeight() / 5; y < foto.getHeight() * 4 / 5; y += 20) {
            for (int x = 0; x < foto.getWidth(); x += 20, puntos++) suma += Math.round(255 * android.graphics.Color.luminance(foto.getPixel(x, y)));
        }
        return (int) (suma / puntos);
    }

    /** Android cierra el motor de la página cuando le falta memoria: la llamada no se puede cortar por eso. */
    @Test
    public void siSeCierraElMotorDeLaPaginaLaLlamadaSigue() throws Exception {
        caseta.pagina = "<!doctype html><html><head><title>Condomia</title></head><p>Panel de prueba</p>";
        Instrumentation.ActivityMonitor abiertas = in.addMonitor(MainActivity.class.getName(), null, false);
        c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        MainActivity app = (MainActivity) abiertas.waitForActivityWithTimeout(10000);
        assertNotNull(app);
        paginaALaVista(app, "Panel de prueba", 20000);
        llega(id, 1, 30);
        espera("el tono", TONO_MS, this::sonandoTono);
        in.runOnMainSync(() -> app.getBridge().getWebView().loadUrl("chrome://crash"));
        espera("que se quite la página caída", 10000, app::isDestroyed);
        assertNotNull("y se abra otra", abiertas.waitForActivityWithTimeout(10000));
        in.removeMonitor(abiertas);
        SystemClock.sleep(2000);
        assertTrue("sigue sonando", sonandoTono());
    }

    /** Android muestra el aviso pero no pone el tono: aquí se apagan sus sonidos un momento para provocarlo. */
    @Test
    public void siAndroidNoPoneElTonoLoIntentaDeNuevo() {
        orden("cmd statusbar send-disable-flag notification-alerts");
        try {
            llega(id, 1, 30);
            espera("el aviso", 5000, () -> hayAviso(Avisos.SONANDO));
            SystemClock.sleep(1000);
            if (Tono.loPoneLaApp()) assertTrue("suena desde el principio, aunque Android calle los avisos", sonandoTono() && TimbreService.tonoPropio());
            else assertFalse("todavía sin tono", sonandoTono());
        } finally {
            orden("cmd statusbar send-disable-flag none");
        }
        espera("el tono al intentarlo de nuevo", TONO_MS, this::sonandoTono);
        SystemClock.sleep(4000);
        assertTrue("sigue sonando", sonandoTono());
    }

    /** Android nunca pone el tono, con el celular bloqueado: lo pone la app, y se calla igual que siempre. */
    @Test
    public void siAndroidNuncaPoneElTonoLoPoneLaApp() throws Exception {
        apagar();
        orden("cmd statusbar send-disable-flag notification-alerts");
        try {
            llega(id, 1, 30);
            assertNotNull("la pantalla de la llamada", cel.wait(Until.findObject(By.text("Autorizar").enabled(true)), 10000));
            espera("el tono que pone la app", 10000, this::sonandoTono);
            assertTrue("lo puso la app", TimbreService.tonoPropio());
            SystemClock.sleep(6000);
            assertTrue("sigue sonando", sonandoTono());
            TimbreService.terminar(id);
            calladoYa();
        } finally {
            orden("cmd statusbar send-disable-flag none");
        }
    }

    /** En No molestar no suena, tampoco por cuenta de la app, y la pantalla dice por qué. */
    @Test
    public void enNoMolestarNoSuenaYDicePorQue() throws Exception {
        orden("cmd notification set_dnd on");
        try {
            espera("No molestar", 5000, () -> Tono.motivo(c) == Tono.Motivo.NO_MOLESTAR);
            apagar();
            llega(id, 1, 30);
            espera("el aviso", 5000, () -> hayAviso(Avisos.SONANDO));
            SystemClock.sleep(7000);
            assertFalse("respeta No molestar", sonandoTono());
            assertFalse(TimbreService.tonoPropio());
            assertTrue("lo recuerda para «Timbre de la caseta»", String.valueOf(Tono.ultima(c)).contains("No molestar"));
        } finally {
            orden("cmd notification set_dnd off");
        }
        espera("que termine No molestar", 5000, () -> Tono.motivo(c) == null);
    }

    /** Lo que ve quien abre «Timbre de la caseta»: el volumen, qué pasó la última vez, y por qué no sonaría. */
    @Test
    public void seEligeElTonoYSeOye() {
        try {
            c.startActivity(new Intent(c, AjustesTimbreActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
            assertNotNull(cel.wait(Until.findObject(By.text("Elige el tono")), 8000));
            assertTrue("empieza con el de Condomia", cel.wait(Until.findObject(By.text("Condomia").checkable(true)), 3000).isChecked());
            UiObject2 marimba = cel.wait(Until.findObject(By.text("Marimba")), 3000);
            marimba.click();
            espera("que se oiga al tocarlo", 3000, this::sonandoTono);
            assertEquals(Tono.Cual.MARIMBA, Tono.elegido(c));
            foto("12-tonos");
            espera("que suene una sola vez", 6000, () -> !sonandoTono());
            cel.findObject(By.text("Campana")).click();
            espera("que se oiga el otro", 3000, this::sonandoTono);
            cel.pressHome();
            espera("que se calle al salir", 3000, () -> !sonandoTono());
            assertEquals("queda guardado", Tono.Cual.CAMPANA, Tono.elegido(c));
            if (!Tono.loPoneLaApp()) assertTrue(nm.getNotificationChannel(Avisos.canalLlamada(c)).getSound().toString().endsWith("tono_campana"));
            assertEquals("una sola categoría de llamadas en los ajustes", 1, nm.getNotificationChannels().stream().filter(k -> k.getId().startsWith("caseta_llamada_")).count());
            llega(id, 1, 30);
            espera("la llamada con el tono elegido", TONO_MS, this::sonandoTono);
        } finally {
            Tono.elegir(c, Tono.Cual.CONDOMIA);
        }
    }

    @Test
    public void losAjustesDicenSiVaASonar() {
        c.startActivity(new Intent(c, AjustesTimbreActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        assertNotNull(cel.wait(Until.findObject(By.textContains("de volumen")), 8000));
        foto("8-timbre");
        cel.pressHome();
        orden("cmd notification set_dnd on");
        try {
            espera("No molestar", 5000, () -> Tono.motivo(c) == Tono.Motivo.NO_MOLESTAR);
            c.startActivity(new Intent(c, AjustesTimbreActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
            assertNotNull(cel.wait(Until.findObject(By.textContains("No molestar")), 8000));
            assertNotNull(cel.findObject(By.text("Revisar el sonido")));
            foto("9-timbre-no-molestar");
        } finally {
            orden("cmd notification set_dnd off");
        }
    }

    /** En el celular de la caseta: una casa llama con la app cerrada y el celular bloqueado. Suena, y «Contestar» abre esa llamada. */
    @Test
    public void siUnaCasaLlamaALaCasetaSuenaYAbreEsaLlamada() throws Exception {
        caseta.pagina = "<!doctype html><html><head><title>Condomia</title></head><p>Te llama la casa 12</p>";
        String ruta = "/vigilante/interfon/llamada/" + UUID.randomUUID() + "?casa=" + id;
        apagar();
        llamaUnaCasa(ruta);
        UiObject2 si = cel.wait(Until.findObject(By.text("Contestar").enabled(true)), 10000);
        assertNotNull("la llamada sobre el bloqueo", si);
        assertNull("no ofrece autorizar", cel.findObject(By.text("Autorizar")));
        espera("el tono", TONO_MS, this::sonandoTono);
        foto("10-llama-una-casa");
        espera("que pregunte por la casa", 5000, () -> !caseta.preguntas.isEmpty());
        assertTrue(caseta.preguntas.get(0), caseta.preguntas.get(0).contains("suena?casa=" + id));
        si.click();
        espera("que abra esa llamada", 20000, () -> caseta.abiertas.contains(ruta));
        calladoYa();
        assertTrue("no le responde nada a la casa por su cuenta", caseta.respuestas.isEmpty());
    }

    @Test
    public void laCasetaPuedeCallarSuCelularYSiNadieContestaQuedaPerdida() {
        String ruta = "/vigilante/interfon/llamada/" + UUID.randomUUID() + "?casa=" + id;
        llamaUnaCasa(ruta);
        espera("el tono", TONO_MS, this::sonandoTono);
        caseta.suena = "{\"suena\":false,\"perdida\":true}";
        calladoYa();
        espera("el aviso de perdida", 3000, () -> perdida() != null);
        assertEquals("Llamada perdida de una casa", String.valueOf(perdida().getNotification().extras.getCharSequence(Notification.EXTRA_TITLE)));
    }

    private void llamaUnaCasa(String ruta) {
        Map<String, String> d = new HashMap<>();
        d.put("casa", id);
        d.put("url", ruta);
        d.put("segundos", "30");
        d.put("titulo", "Te llama la casa 12");
        d.put("cuerpo", "Persona de Prueba");
        AvisosService.atender(c, d);
    }

    /** Los Excel de Condomia se bajan con la sesión de la app, con su nombre, a las descargas del celular. */
    @Test
    public void losArchivosDeCondomiaSeDescargan() throws Exception {
        // Con vigencia, como la de Condomia: al cerrarse una pantalla anterior, Capacitor borra las que no la tienen.
        CookieManager.getInstance().setCookie(caseta.base(), "sb-prueba-auth-token=vieja; Max-Age=3600");
        caseta.pagina = "<!doctype html><html><head><title>Condomia</title><meta name='viewport' content='width=device-width, initial-scale=1'></head><p>Reportes</p><a style='display:block;font-size:40px;padding:120px 20px' href='/archivo'>Bajar Excel</a><script>document.querySelector('a').addEventListener('click', () => navigator.sendBeacon('/resultado', 'clic'))</script>";
        Rect enlace = paginaALaVista(abreCondomia(), "Bajar Excel", 20000);
        SystemClock.sleep(1000);
        foto("10-reportes");
        cel.click(enlace.centerX(), enlace.centerY());
        espera("que la página reciba el toque", 5000, () -> caseta.resultados.contains("clic"));
        espera("que la página pida el archivo", 5000, () -> !caseta.archivos.isEmpty());
        assertTrue("lo pide con la sesión: " + caseta.archivos, caseta.archivos.get(0).contains("sb-prueba-auth-token=vieja"));
        espera("que se descargue; lo pidieron " + caseta.archivos.size() + " veces", 15000, () -> mx.condomia.app.DescargasPrueba.ultima() != null);
        android.net.Uri u = mx.condomia.app.DescargasPrueba.ultima();
        try (java.io.InputStream f = c.getContentResolver().openInputStream(u); android.database.Cursor q = c.getContentResolver().query(u, new String[] { "_display_name" }, null, null, null)) {
            byte[] b = new byte[64];
            assertEquals("PK de mentira", new String(b, 0, f.read(b), "UTF-8"));
            assertTrue(q.moveToFirst());
            assertTrue(q.getString(0), q.getString(0).startsWith("Cobranza de diciembre núm. 1") && q.getString(0).endsWith(".xlsx"));
        }
        foto("11-descarga");
    }

    private void llega(String llamada, int intento, int segundos) {
        Map<String, String> d = new HashMap<>();
        d.put("llamada", llamada);
        d.put("intento", String.valueOf(intento));
        d.put("segundos", String.valueOf(segundos));
        d.put("titulo", "Llaman de la caseta");
        d.put("cuerpo", "Visita: Persona de Prueba");
        AvisosService.atender(c, d);
    }

    private Map<String, String> fin() {
        Map<String, String> d = new HashMap<>();
        d.put("tipo", "fin");
        d.put("llamada", id);
        return d;
    }

    /** Toca un botón del aviso cuando ya terminó de bajar: a media animación el toque cae donde ya no está. */
    private void tocarEnElAviso(String texto) {
        assertNotNull("el aviso sale arriba con el celular en uso", cel.wait(Until.findObject(boton(texto)), 8000));
        SystemClock.sleep(1500);
        for (int i = 0; ; i++) {
            UiObject2 b = cel.wait(Until.findObject(boton(texto)), 2000);
            assertNotNull("el aviso sigue arriba", b);
            try {
                b.click();
                return;
            } catch (StaleObjectException e) {
                if (i == 3) throw e; // Android volvió a dibujar el aviso entre buscarlo y tocarlo
            }
        }
    }

    private static BySelector boton(String texto) {
        return By.text(Pattern.compile("(?s).*(" + texto + ").*", Pattern.CASE_INSENSITIVE)); // Android 16 le pone un ícono al texto
    }

    /** Pantalla de inicio, sin bloqueo: como un celular que alguien trae en la mano. */
    private void desbloquear() {
        KeyguardManager candado = c.getSystemService(KeyguardManager.class);
        espera("que se desbloquee", 15000, () -> {
            orden("input keyevent KEYCODE_WAKEUP");
            orden("wm dismiss-keyguard");
            SystemClock.sleep(500);
            return !candado.isKeyguardLocked();
        });
        cel.pressHome();
        SystemClock.sleep(500);
    }

    private void apagar() {
        orden("input keyevent KEYCODE_SLEEP");
        espera("que se apague", 8000, () -> !c.getSystemService(PowerManager.class).isInteractive());
        SystemClock.sleep(1500);
    }

    private void calladoYa() {
        espera("que se calle", 6000, () -> !hayAviso(Avisos.SONANDO) && !sonandoTono());
    }

    private boolean sonandoTono() {
        return c.getSystemService(AudioManager.class).getActivePlaybackConfigurations().stream().anyMatch(p -> p.getAudioAttributes().getUsage() == AudioAttributes.USAGE_NOTIFICATION_RINGTONE);
    }

    private boolean hayAviso(int cual) {
        return aviso(cual) != null;
    }

    private StatusBarNotification aviso(int cual) {
        for (StatusBarNotification s : nm.getActiveNotifications()) if (s.getTag() == null && s.getId() == cual) return s;
        return null;
    }

    private StatusBarNotification comun() {
        for (StatusBarNotification s : nm.getActiveNotifications()) if (s.getId() == Avisos.GENERAL) return s;
        return null;
    }

    private StatusBarNotification perdida() {
        for (StatusBarNotification s : nm.getActiveNotifications()) if (id.equals(s.getTag())) return s;
        return null;
    }

    private void espera(String que, long ms, BooleanSupplier listo) {
        long fin = SystemClock.elapsedRealtime() + ms;
        while (!listo.getAsBoolean()) {
            assertTrue("No pasó a tiempo: " + que + estado(), SystemClock.elapsedRealtime() < fin);
            SystemClock.sleep(100);
        }
    }

    private String estado() {
        AudioManager audio = c.getSystemService(AudioManager.class);
        return " [aviso que suena: " + hayAviso(Avisos.SONANDO) + ", aviso en silencio: " + hayAviso(Avisos.EN_SILENCIO) + ", tono: " + sonandoTono() + ", volumen: " + audio.getStreamVolume(AudioManager.STREAM_RING) + ", modo: " + audio.getRingerMode() + "]";
    }

    private MainActivity abreCondomia() {
        Instrumentation.ActivityMonitor abiertas = in.addMonitor(MainActivity.class.getName(), null, false);
        c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        MainActivity app = (MainActivity) abiertas.waitForActivityWithTimeout(10000);
        in.removeMonitor(abiertas);
        assertNotNull("abre Condomia", app);
        return app;
    }

    /**
     * Espera a que la persona vea ese texto de la página, destapado y pintado en la pantalla, y dice dónde quedó. No usa lo que Android
     * entrega para leer la pantalla: a veces el simulador da la página ya cargada, pero sin su texto (Android 14, 16 y 17).
     */
    private Rect paginaALaVista(MainActivity app, String texto, long ms) {
        String busca = "(() => { const e = [...document.querySelectorAll('p, a')].find(e => e.innerText === '" + texto + "'); if (!e || document.visibilityState !== 'visible') return '';"
            + " const r = e.getBoundingClientRect(), d = devicePixelRatio * visualViewport.scale; return [r.left, r.top, r.right, r.bottom].map(v => Math.round(v * d)).join() })()";
        long fin = SystemClock.elapsedRealtime() + ms;
        while (true) {
            CountDownLatch dijo = new CountDownLatch(1);
            AtomicReference<String> lugar = new AtomicReference<>("");
            int[] desde = new int[2];
            StringBuilder que = new StringBuilder();
            in.runOnMainSync(() -> {
                WebView w = app.getBridge().getWebView();
                w.getLocationOnScreen(desde);
                que.append(w.getUrl()).append(" al ").append(w.getProgress()).append(" %, tapada: ").append(app.findViewById(R.id.abriendo_texto) != null);
                w.evaluateJavascript(busca, r -> { lugar.set(r.replace("\"", "")); dijo.countDown(); });
            });
            try {
                dijo.await(5, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                throw new AssertionError(e);
            }
            String[] lados = lugar.get().split(",");
            int pintados = 0;
            if (lados.length == 4) {
                Rect donde = new Rect(Integer.parseInt(lados[0]), Integer.parseInt(lados[1]), Integer.parseInt(lados[2]), Integer.parseInt(lados[3]));
                donde.offset(desde[0], desde[1]);
                pintados = puntosDelTexto(donde);
                if (pintados > 150 && app.findViewById(R.id.abriendo_texto) == null) return donde;
            }
            if (SystemClock.elapsedRealtime() > fin) {
                foto("falla-pagina");
                fail("la página no se vio; pedidas a la caseta: " + caseta.paginasPedidas + ", va en " + que + ", lugar del texto: " + lugar.get() + ", puntos pintados: " + pintados);
            }
            SystemClock.sleep(300);
        }
    }

    /** Cuántos puntos de ese lugar de la pantalla se distinguen bien del fondo. */
    private int puntosDelTexto(Rect donde) {
        Bitmap b = in.getUiAutomation().takeScreenshot().copy(Bitmap.Config.ARGB_8888, false);
        if (!donde.intersect(0, 0, b.getWidth(), b.getHeight())) return 0;
        int fondo = b.getPixel(donde.left, donde.top);
        int cuantos = 0;
        for (int y = donde.top; y < donde.bottom; y++) {
            for (int x = donde.left; x < donde.right; x++) {
                int p = b.getPixel(x, y);
                if (Math.abs(Color.red(p) - Color.red(fondo)) + Math.abs(Color.green(p) - Color.green(fondo)) + Math.abs(Color.blue(p) - Color.blue(fondo)) > 300) cuantos++;
            }
        }
        return cuantos;
    }

    private void foto(String nombre) {
        Bundle a = InstrumentationRegistry.getArguments();
        String carpeta = a.getString("additionalTestOutputDir");
        if (carpeta == null) return;
        cel.takeScreenshot(new File(carpeta, Build.VERSION.SDK_INT + "-" + nombre + ".png"));
        // Lo mismo en texto: qué se lee y en qué lugar de la pantalla.
        StringBuilder texto = new StringBuilder(nombre + " " + cel.getDisplayWidth() + "x" + cel.getDisplayHeight());
        for (UiObject2 o : cel.findObjects(By.text(Pattern.compile("(?s).+")))) {
            try {
                texto.append("\n  ").append(o.getText()).append(" ").append(o.getVisibleBounds().toShortString()).append(o.isEnabled() ? "" : " (apagado)");
            } catch (StaleObjectException e) {
                // Cambió mientras se leía.
            }
        }
        android.util.Log.i("Pantalla", texto.toString());
    }

    private void orden(String comando) {
        try (ParcelFileDescriptor f = in.getUiAutomation().executeShellCommand(comando); FileInputStream sale = new FileInputStream(f.getFileDescriptor())) {
            while (sale.read() >= 0) ; // espera a que termine
        } catch (java.io.IOException e) {
            throw new AssertionError(e);
        }
    }
}
