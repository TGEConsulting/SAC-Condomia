package mx.condomia.app.caseta;

import android.content.Intent;
import android.os.SystemClock;
import androidx.annotation.Nullable;
import java.util.Map;

/** Una llamada de la caseta, como llega en el aviso. */
public final class Llamada {

    static final String ID = "^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$";
    private static final int MAX_SEGUNDOS = 60;

    final String id;
    final String intento;
    final String titulo;
    final String cuerpo;
    /** Reloj del propio aparato (no la hora): la hora del celular puede estar mal. */
    final long venceEn;
    /** Prueba del timbre desde el propio celular: suena igual, pero no pregunta ni contesta nada a la caseta. */
    final boolean prueba;
    /** La caseta puede hablar: «Contestar» abre la conversación. Sin esto, solo hay botones para autorizar o no. */
    final boolean voz;

    private Llamada(String id, String intento, String titulo, String cuerpo, long venceEn, boolean prueba, boolean voz) {
        this.id = id;
        this.intento = intento;
        this.titulo = titulo;
        this.cuerpo = cuerpo;
        this.venceEn = venceEn;
        this.prueba = prueba;
        this.voz = voz;
    }

    /** Mismos datos que manda src/lib/push.ts a los avisos web. Null si no es una llamada que deba sonar. */
    @Nullable
    static Llamada deAviso(Map<String, String> d) {
        boolean prueba = "1".equals(d.get("prueba"));
        String id = d.get("llamada");
        if (!prueba && (id == null || !id.matches(ID))) return null;
        int segundos;
        try {
            segundos = Integer.parseInt(String.valueOf(d.get("segundos")));
        } catch (NumberFormatException e) {
            return null;
        }
        if (segundos <= 0) return null;
        if (prueba) return dePrueba(Math.min(segundos, MAX_SEGUNDOS));
        return new Llamada(id, o(d.get("intento"), "1"), o(d.get("titulo"), "Llaman de la caseta"), o(d.get("cuerpo"), ""), SystemClock.elapsedRealtime() + Math.min(segundos, MAX_SEGUNDOS) * 1000L, false, "1".equals(d.get("voz")));
    }

    static Llamada dePrueba(int segundos) {
        return new Llamada("prueba", String.valueOf(SystemClock.elapsedRealtime()), "Prueba de la caseta", "Así sonará cuando llamen de la caseta.", SystemClock.elapsedRealtime() + segundos * 1000L, true, false);
    }

    /** Cada intento de la caseta suena de nuevo, aunque sea la misma visita. */
    String clave() {
        return id + "/" + intento;
    }

    String ruta() {
        return prueba ? "/residente" : "/residente/interfon/" + id;
    }

    boolean vencida() {
        return SystemClock.elapsedRealtime() >= venceEn;
    }

    Intent en(Intent i) {
        return i.putExtra("id", id).putExtra("intento", intento).putExtra("titulo", titulo).putExtra("cuerpo", cuerpo).putExtra("venceEn", venceEn).putExtra("prueba", prueba).putExtra("voz", voz);
    }

    @Nullable
    static Llamada de(@Nullable Intent i) {
        if (i == null || i.getStringExtra("id") == null) return null;
        return new Llamada(i.getStringExtra("id"), i.getStringExtra("intento"), i.getStringExtra("titulo"), i.getStringExtra("cuerpo"), i.getLongExtra("venceEn", 0), i.getBooleanExtra("prueba", false), i.getBooleanExtra("voz", false));
    }

    private static String o(@Nullable String valor, String siFalta) {
        return valor == null || valor.isEmpty() ? siFalta : valor;
    }
}
