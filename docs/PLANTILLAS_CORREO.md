# Plantillas de correo de acceso en español

Se pegan en Supabase → Authentication → Emails → Templates (una por pestaña). En cada una, copia el **Asunto** y el **Cuerpo**. No cambies las variables entre `{{ }}`.

Estilo común de cada cuerpo: el mismo contenedor, para que se vean iguales. Aquí se muestra completo en la primera y abreviado en las demás; el contenedor es idéntico.

---

## Confirm signup (Confirmar registro)
**Asunto:** Confirma tu cuenta en SAC Condomia

```html
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#132c4b">
  <h2 style="margin:0 0 16px">Confirma tu cuenta</h2>
  <p>Gracias por registrarte en SAC Condomia. Para activar tu cuenta, confirma tu correo:</p>
  <p style="margin:24px 0"><a href="{{ .ConfirmationURL }}" style="background:#8cc56f;color:#132c4b;padding:12px 20px;font-weight:bold;text-decoration:none;border:2px solid #132c4b">Confirmar mi correo</a></p>
  <p style="font-size:13px;color:#666">Si no creaste esta cuenta, puedes ignorar este mensaje.</p>
</div>
```

## Invite user (Invitación)
**Asunto:** Te invitaron a SAC Condomia

```html
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#132c4b">
  <h2 style="margin:0 0 16px">Te invitaron a SAC Condomia</h2>
  <p>Tu administración te dio acceso a la plataforma de tu condominio. Acepta la invitación para crear tu contraseña:</p>
  <p style="margin:24px 0"><a href="{{ .ConfirmationURL }}" style="background:#8cc56f;color:#132c4b;padding:12px 20px;font-weight:bold;text-decoration:none;border:2px solid #132c4b">Aceptar invitación</a></p>
  <p style="font-size:13px;color:#666">Si no esperabas esta invitación, puedes ignorar este mensaje.</p>
</div>
```

## Magic link (Enlace de acceso)
**Asunto:** Tu enlace para entrar a SAC Condomia

```html
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#132c4b">
  <h2 style="margin:0 0 16px">Entra a tu cuenta</h2>
  <p>Usa este enlace para iniciar sesión. Caduca en poco tiempo y solo sirve una vez:</p>
  <p style="margin:24px 0"><a href="{{ .ConfirmationURL }}" style="background:#8cc56f;color:#132c4b;padding:12px 20px;font-weight:bold;text-decoration:none;border:2px solid #132c4b">Iniciar sesión</a></p>
  <p style="font-size:13px;color:#666">Si no lo pediste, ignora este mensaje.</p>
</div>
```

## Change email address (Cambio de correo)
**Asunto:** Confirma tu nuevo correo en SAC Condomia

```html
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#132c4b">
  <h2 style="margin:0 0 16px">Confirma tu nuevo correo</h2>
  <p>Pediste cambiar tu correo de <strong>{{ .Email }}</strong> a <strong>{{ .NewEmail }}</strong>. Confírmalo aquí:</p>
  <p style="margin:24px 0"><a href="{{ .ConfirmationURL }}" style="background:#8cc56f;color:#132c4b;padding:12px 20px;font-weight:bold;text-decoration:none;border:2px solid #132c4b">Confirmar cambio</a></p>
  <p style="font-size:13px;color:#666">Si no fuiste tú, cambia tu contraseña de inmediato.</p>
</div>
```

## Reset password (Recuperar contraseña)
**Asunto:** Restablece tu contraseña de SAC Condomia

```html
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#132c4b">
  <h2 style="margin:0 0 16px">Restablece tu contraseña</h2>
  <p>Recibimos una solicitud para cambiar tu contraseña. Usa este enlace para elegir una nueva:</p>
  <p style="margin:24px 0"><a href="{{ .ConfirmationURL }}" style="background:#8cc56f;color:#132c4b;padding:12px 20px;font-weight:bold;text-decoration:none;border:2px solid #132c4b">Cambiar contraseña</a></p>
  <p style="font-size:13px;color:#666">Si no lo pediste, puedes ignorar este mensaje; tu contraseña no cambiará.</p>
</div>
```

## Reauthentication (Reautenticación)
**Asunto:** Tu código de verificación de SAC Condomia

```html
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#132c4b">
  <h2 style="margin:0 0 16px">Código de verificación</h2>
  <p>Escribe este código para confirmar la acción:</p>
  <p style="font-size:28px;font-weight:bold;letter-spacing:4px;margin:24px 0">{{ .Token }}</p>
  <p style="font-size:13px;color:#666">Si no fuiste tú, ignora este mensaje.</p>
</div>
```
