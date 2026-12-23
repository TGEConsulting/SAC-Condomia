package mx.condomia.app.caseta;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Abre los avisos que Condomia cierra para este celular. Google los entrega, pero no puede leerlos. Es el mismo cifrado de los
 * avisos del navegador (RFC 8291 y RFC 8188, aes128gcm): el servidor lo hace con la librería web-push (src/lib/firebase.ts).
 */
final class Cifrado {

    private static final int PUNTO = 65; // 0x04, x, y
    private static final int ENCABEZADO = 16 + 4 + 1 + PUNTO; // sal, tamaño, largo de la clave y clave del servidor
    private static final int SELLO = 16;

    private Cifrado() {}

    static KeyPair crearClaves() throws GeneralSecurityException {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        return g.generateKeyPair();
    }

    /** La clave pública como la esperan los avisos web: 65 bytes. */
    static byte[] punto(PublicKey publica) {
        ECPoint p = ((ECPublicKey) publica).getW();
        byte[] punto = new byte[PUNTO];
        punto[0] = 4;
        copiar(p.getAffineX(), punto, 1);
        copiar(p.getAffineY(), punto, 33);
        return punto;
    }

    /** Falla si el aviso no se cerró con las claves de este celular o si alguien lo cambió en el camino. */
    static String abrir(byte[] aviso, KeyPair claves, byte[] auth) throws GeneralSecurityException {
        if (aviso.length <= ENCABEZADO + SELLO || aviso[20] != PUNTO) throw new GeneralSecurityException("Aviso incompleto");
        byte[] sal = Arrays.copyOf(aviso, 16);
        byte[] delServidor = Arrays.copyOfRange(aviso, 21, ENCABEZADO);
        byte[] cerrado = Arrays.copyOfRange(aviso, ENCABEZADO, aviso.length);
        // Condomia manda todo en una sola parte. Si no cabe en la que anuncia, no es de Condomia.
        if (cerrado.length > ByteBuffer.wrap(aviso, 16, 4).getInt()) throw new GeneralSecurityException("Aviso en partes");

        KeyAgreement acuerdo = KeyAgreement.getInstance("ECDH");
        acuerdo.init(claves.getPrivate());
        acuerdo.doPhase(publica(delServidor, (ECPublicKey) claves.getPublic()), true);
        byte[] comun = firmar(firmar(auth, acuerdo.generateSecret()), texto("WebPush: info\0"), punto(claves.getPublic()), delServidor, UNO);
        byte[] base = firmar(sal, comun);
        byte[] clave = Arrays.copyOf(firmar(base, texto("Content-Encoding: aes128gcm\0"), UNO), 16);
        byte[] vez = Arrays.copyOf(firmar(base, texto("Content-Encoding: nonce\0"), UNO), 12);

        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(clave, "AES"), new GCMParameterSpec(SELLO * 8, vez));
        byte[] abierto = c.doFinal(cerrado);
        int fin = abierto.length - 1;
        while (fin >= 0 && abierto[fin] == 0) fin--; // relleno
        if (fin < 0 || abierto[fin] != 2) throw new GeneralSecurityException("Aviso sin final"); // 2: última parte
        return new String(abierto, 0, fin, StandardCharsets.UTF_8);
    }

    private static final byte[] UNO = { 1 };

    private static PublicKey publica(byte[] punto, ECPublicKey mia) throws GeneralSecurityException {
        if (punto[0] != 4) throw new GeneralSecurityException("Clave rara");
        ECPoint p = new ECPoint(new BigInteger(1, Arrays.copyOfRange(punto, 1, 33)), new BigInteger(1, Arrays.copyOfRange(punto, 33, PUNTO)));
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(p, mia.getParams()));
    }

    private static byte[] firmar(byte[] clave, byte[]... partes) throws GeneralSecurityException {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(clave, "HmacSHA256"));
        for (byte[] parte : partes) m.update(parte);
        return m.doFinal();
    }

    private static byte[] texto(String t) {
        return t.getBytes(StandardCharsets.US_ASCII);
    }

    private static void copiar(BigInteger n, byte[] destino, int desde) {
        byte[] b = n.toByteArray(); // puede traer un cero de más al principio, o venir corto
        int largo = Math.min(b.length, 32);
        System.arraycopy(b, b.length - largo, destino, desde + 32 - largo, largo);
    }
}
