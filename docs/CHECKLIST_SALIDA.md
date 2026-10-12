# Checklist de salida a producción: Bosque de Ahuehuetes

Marca cada punto cuando esté hecho. «Tú» = requiere tu cuenta o tu decisión; «Claude» = lo hago yo.

## 1. Datos
- [x] Datos de ejemplo de Bosque eliminados (queda el histórico real de tu Excel). Condominio Demo se conserva.
- [x] Numeración confirmada: 95 unidades, del 1 al 95, cuota de $950.
- [ ] **Tú:** invitar a los residentes reales (Usuarios → Invitaciones) y revocar o dejar las cuentas de prueba.

## 2. Infraestructura
- [ ] **Tú:** Supabase → plan Pro (activa respaldos diarios). Sin esto no hay copia de los datos financieros.
- [ ] **Tú:** correo propio (Resend con dominio, o Brevo) en Supabase → Authentication → SMTP; luego reactivar «Confirm email».
- [ ] **Tú:** en Vercel cargar `RESEND_API_KEY`, `RESEND_FROM`, `CRON_SECRET` y `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] **Tú:** Supabase → «Allow new users to sign up» activo y protección contra contraseñas filtradas (ya hecha).

## 3. Finanzas
- [ ] **Tú:** Finanzas → Cuentas: capturar banco, titular y CLABE y marcar «Mostrar a residentes».
- [ ] **Tú:** decidir si el recargo de $200 aplica también a cuotas extraordinarias y de fondo de reserva (hoy aplica a todas).
- [ ] **Tú:** Cobranza → Recordatorios y recargos: activar las tres casillas de automatización.
- [ ] **Claude:** generar las cuotas del mes en curso cuando confirmes las unidades (o dejar que lo haga la automatización).

## 4. Pruebas con cuentas reales (docs/PRUEBAS.md)
- [ ] 7b y 7c (finanzas y automatización) como administrador, comité y residente.
- [ ] Fotos y cámara, rol proveedor y rol comité.

## 5. Legal y operación
- [ ] **Tú:** revisión legal del aviso de privacidad y los términos (docs/REVISION_LEGAL.md).
- [ ] **Tú:** confirmar planes, cifras y testimonios de la página de inicio (no inventar testimonios).
- [ ] **Tú:** definir plazos de retención y activarlos en Panel maestro → Retención.
- [ ] **Tú:** crear el repositorio privado en GitHub y pasarme la URL para subir el código.

## 6. Dominio condomia.mx
- [ ] **Tú:** comprar/registrar condomia.mx.
- [ ] **Tú:** Vercel → proyecto → Settings → Domains → agregar `condomia.mx` (y `www`) y poner en tu registrador los registros DNS que Vercel indique.
- [ ] **Tú:** Supabase → Authentication → URL Configuration: Site URL `https://condomia.mx` y agregar `https://condomia.mx/**` a Redirect URLs (dejar también la de vercel.app mientras pruebas).
- [ ] **Tú:** Resend → Domains → agregar `condomia.mx` y crear los registros DNS (SPF/DKIM); luego `RESEND_FROM` = `SAC Condomia <avisos@condomia.mx>` en Vercel. Ese mismo dominio sirve de SMTP para Supabase.
- [ ] **Tú:** si quieres correo de contacto del dominio (p. ej. contacto@condomia.mx), avísame y lo cambio en la página y en los avisos legales.
