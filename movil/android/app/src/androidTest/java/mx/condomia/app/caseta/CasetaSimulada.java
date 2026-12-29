package mx.condomia.app.caseta;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Hace de condomia.mx dentro del propio aparato: las pruebas nunca tocan producción. */
final class CasetaSimulada implements AutoCloseable {

    volatile String suena = "{\"suena\":true,\"perdida\":false}";
    volatile String respuesta = "HTTP/1.1 200 OK\r\nSet-Cookie: sb-prueba-auth-token=renovada; Path=/\r\n";
    volatile String cuerpoRespuesta = "{\"resultado\":\"ok\",\"estado\":\"autorizada\"}";
    /** Peticiones completas a /api/interfon/responder. */
    final List<String> respuestas = new CopyOnWriteArrayList<>();
    /** Lo que Condomia hace después de contestarle a la app, como cerrar la conversación en el servicio de voz. */
    volatile Runnable alResponder = () -> {};
    /** Lo que contesta /api/interfon/voz: código y cuerpo. */
    volatile String codigoVoz = "404 Not Found";
    volatile String cuerpoVoz = "{}";
    /** Peticiones completas a /api/interfon/voz. */
    final List<String> contestadas = new CopyOnWriteArrayList<>();
    /** Condomia en miniatura: la página que abre la app, lo que contó y la llamada que debe callar. */
    volatile String pagina = "";
    /** Cuánto tarda en contestar la siguiente vez que abran la página. */
    volatile long tardaPagina = 0;
    volatile int paginasPedidas = 0;
    final List<String> resultados = new CopyOnWriteArrayList<>();
    /** Las pantallas de la caseta que abrió la app, y lo que preguntó mientras sonaba. */
    final List<String> abiertas = new CopyOnWriteArrayList<>();
    /** Cada vez que la página o la app pidieron el archivo. */
    final List<String> archivos = new CopyOnWriteArrayList<>();
    final List<String> preguntas = new CopyOnWriteArrayList<>();
    volatile String porCallar = "";
    /** La página ya sabe cuál callar: si después sigue sonando, la falla es de la app. */
    volatile boolean pidioCallar;
    final ServerSocket puerta = new ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"));

    CasetaSimulada() throws IOException {
        Thread hilo = new Thread(() -> {
            while (!puerta.isClosed()) {
                try {
                    Socket s = puerta.accept();
                    // Cada quien en su hilo: la página deja conexiones abiertas sin pedir nada y, con uno solo, la app se quedaba esperando.
                    Thread uno = new Thread(() -> {
                        try (s) {
                            atender(s);
                        } catch (IOException e) {
                            // El celular colgó.
                        }
                    });
                    uno.setDaemon(true);
                    uno.start();
                } catch (IOException e) {
                    // Se cerró la puerta.
                }
            }
        });
        hilo.setDaemon(true);
        hilo.start();
    }

    String base() {
        return "http://127.0.0.1:" + puerta.getLocalPort();
    }

    private void atender(Socket s) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
        StringBuilder peticion = new StringBuilder();
        int largo = 0;
        for (String linea; (linea = in.readLine()) != null && !linea.isEmpty(); ) {
            peticion.append(linea).append('\n');
            if (linea.toLowerCase().startsWith("content-length:")) largo = Integer.parseInt(linea.substring(15).trim());
        }
        for (int i = 0; i < largo; i++) peticion.append((char) in.read());
        boolean responder = peticion.indexOf("POST /api/interfon/responder") == 0;
        if (responder) respuestas.add(peticion.toString());
        boolean contestar = peticion.indexOf("POST /api/interfon/voz") == 0;
        if (contestar) contestadas.add(peticion.toString());
        boolean panel = peticion.indexOf("GET /panel") == 0;
        if (panel) {
            paginasPedidas++;
            long espera = tardaPagina;
            tardaPagina = 0;
            android.os.SystemClock.sleep(espera);
        }
        boolean preguntan = peticion.indexOf("HEAD /archivo") == 0;
        boolean archivo = preguntan || peticion.indexOf("GET /archivo") == 0;
        if (archivo) {
            archivos.add(peticion.toString());
            boolean conSesion = peticion.indexOf("sb-prueba-auth-token=vieja") > 0;
            byte[] datos = "PK de mentira".getBytes(StandardCharsets.UTF_8);
            s.getOutputStream().write(((conSesion ? "HTTP/1.1 200 OK" : "HTTP/1.1 307 Temporary Redirect\r\nLocation: /login") + "\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\nContent-Disposition: attachment; filename=\"a.xlsx\"; filename*=UTF-8''Cobranza%20de%20diciembre%20n%C3%BAm.%201.xlsx\r\nConnection: close\r\nContent-Length: " + datos.length + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            if (!preguntan) s.getOutputStream().write(datos);
            return;
        }
        if (peticion.indexOf("GET /api/interfon/suena") == 0) preguntas.add(peticion.substring(0, peticion.indexOf("\n")));
        boolean abierta = peticion.indexOf("GET /vigilante/") == 0;
        if (abierta) abiertas.add(peticion.substring(4, peticion.indexOf(" HTTP")));
        panel |= abierta;
        boolean callar = peticion.indexOf("GET /callar") == 0;
        if (peticion.indexOf("POST /resultado") == 0) resultados.add(peticion.substring(peticion.length() - largo));
        String cuerpo = responder ? cuerpoRespuesta : contestar ? cuerpoVoz : panel ? pagina : callar ? porCallar : suena;
        String inicio = responder ? respuesta : contestar ? "HTTP/1.1 " + codigoVoz + "\r\n" : "HTTP/1.1 200 OK\r\n";
        s.getOutputStream().write((inicio + "Content-Type: " + (panel ? "text/html" : "application/json") + "\r\nConnection: close\r\nContent-Length: " + cuerpo.length() + "\r\n\r\n" + cuerpo).getBytes(StandardCharsets.UTF_8));
        if (callar && !cuerpo.isEmpty()) pidioCallar = true;
        if (responder) new Thread(alResponder).start();
    }

    @Override
    public void close() throws IOException {
        puerta.close();
    }
}
