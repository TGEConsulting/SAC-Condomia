# Entrar con huella

Cuando se cierra la sesión, la persona toca «Entrar con huella», pone el dedo y entra. La contraseña sigue abajo, siempre. **Hoy está en borrador: no hay nada publicado ni encendido.**

## Cómo funciona

Al activarla, el celular crea una **llave de acceso** (passkey, el estándar WebAuthn). La parte privada se queda en el celular y solo se abre con la huella, el rostro o el PIN; Supabase guarda la parte pública. Al entrar, Supabase manda un reto distinto cada vez, el celular lo firma y Supabase revisa la firma. Condomia nunca recibe la huella ni guarda la contraseña.

Es la función [Passkeys de Supabase Auth](https://supabase.com/docs/guides/auth/passkeys), que Supabase todavía llama **experimental**: puede cambiar. Si se apaga o falla, se entra con contraseña.

| Dónde | Sirve |
|---|---|
| Chrome en Android, Safari en iPhone (Face ID o Touch ID), Windows Hello, Mac | Sí, sin instalar nada |
| App de Android 0.8.2 o más | Sí |
| App de Android 0.8.1 o anterior | No se ofrece: su navegador interno no puede. Hay que actualizarla |

## Reglas

- **No alarga la sesión.** Dura lo mismo que con contraseña: 24 horas, o 30 días si solo es residente. Después vuelve a pedir la huella.
- **Pide la contraseña para activarla.** La base además exige haber entrado en los últimos 10 minutos, por si alguien encuentra una sesión abierta y se salta la página.
- **Se quita sola** al cambiar la contraseña, al perder el último acceso y al volverse vigilante (`supabase/migrations/huella_quitar_al_cambiar.sql`). La persona también la quita desde su cuenta, en este aparato o en otro.
- **A la caseta no se le ofrece**: varias personas comparten ese celular. Vale para las cuentas de vigilante y para cualquier otra que entre en un celular donde un vigilante entró en los últimos 7 días. El superadministrador sí, aunque tenga rol de vigilante para probar.
- Los permisos y accesos se revisan en cada pantalla, igual que antes.

Dos cosas que conviene saber:

- Quien pueda desbloquear el celular con otra huella registrada o con el PIN también puede entrar. La pantalla lo dice antes de activarla.
- Google y Apple pueden pasar la llave, cifrada, a los otros celulares de la misma persona. Es parte del estándar y Condomia no lo controla.

## Publicarla, en este orden

1. **Base:** aplicar `huella_quitar_al_cambiar.sql`. No cambia datos; al final trae cómo deshacerla.
2. **Código:** unir y desplegar. No se ve nada hasta el paso 3. Comprobar que `https://condomia.mx/.well-known/assetlinks.json` abre sin iniciar sesión.
3. **Supabase › Authentication › Passkeys:** encender y escribir:
   - Relying Party Display Name: `Condomia`
   - Relying Party ID: `condomia.mx`. **No cambiarlo después**: todas las llaves dejarían de servir.
   - Relying Party Origins: `https://condomia.mx,android:apk-key-hash:Dmxrb_KvSz4SX_K2D7nXD6zMBeWK2vt5Nw7PoL2-cf8`. Lo segundo es la app de Android; sale de la huella pública de su firma, que está en `assetlinks.json`.
4. **App de Android 0.8.2** (código 13): como cualquier versión nueva ([APP_ANDROID.md](APP_ANDROID.md)). También hay que rehacer el paquete de Google Play. La librería de Android agrega dos permisos, `USE_BIOMETRIC` y `USE_FINGERPRINT`: Android los da al instalar, sin preguntar, y no dejan leer la huella.

`PARA` en `src/lib/huella.ts` dice a quién se le ofrece: `"prueba"` (solo el superadministrador) o `"todos"`. **Apagarla:** quitar el interruptor en Supabase; los botones desaparecen y todos entran con contraseña.

## Texto propuesto para el aviso de privacidad (sin publicar)

> **Si activas «Entrar con huella».** Tu celular crea una llave que se abre con tu huella, tu rostro o tu PIN. Esos datos no salen de tu celular y no los recibimos. Guardamos la parte pública de la llave, el nombre del servicio que la guarda (por ejemplo, Google), y cuándo la activaste y la usaste por última vez. Se borran cuando la quitas, cambias tu contraseña, pierdes tu acceso o se elimina tu cuenta. Google o Apple pueden pasar la llave, cifrada, a tus otros aparatos.

Al publicarlo hay que cambiar la versión del aviso (`src/lib/privacidad.ts`).

## Pruebas

`pruebas/huella/correr.sh`: las reglas de la base, la app de Android simulada contra Supabase Auth de verdad (también con la firma de otra app) y Chrome con un lector de huella simulado. Datos inventados. La lectura con un dedo real y la ventana de Android solo se pueden probar en un celular.
