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
    /** Lo que contesta /api/interfon/voz: código y cuerpo. */
    volatile String codigoVoz = "404 Not Found";
    volatile String cuerpoVoz = "{}";
    /** Peticiones completas a /api/interfon/voz. */
    final List<String> contestadas = new CopyOnWriteArrayList<>();
    final ServerSocket puerta = new ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"));

    CasetaSimulada() throws IOException {
        Thread hilo = new Thread(() -> {
            while (!puerta.isClosed()) {
                try (Socket s = puerta.accept()) {
                    atender(s);
                } catch (IOException e) {
                    // Se cerró la puerta o el celular colgó: sigue con la siguiente.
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
        String cuerpo = responder ? cuerpoRespuesta : contestar ? cuerpoVoz : suena;
        String inicio = responder ? respuesta : contestar ? "HTTP/1.1 " + codigoVoz + "\r\n" : "HTTP/1.1 200 OK\r\n";
        s.getOutputStream().write((inicio + "Content-Type: application/json\r\nConnection: close\r\nContent-Length: " + cuerpo.length() + "\r\n\r\n" + cuerpo).getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public void close() throws IOException {
        puerta.close();
    }
}
