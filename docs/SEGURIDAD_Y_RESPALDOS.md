# Seguridad, respaldos y plan de contingencia · TGE Comunidad

Estado al 11 de octubre de 2026. Describe lo que hay hoy, lo que falta y qué hacer si algo falla.

## 1. Cómo está protegida la información

**Aislamiento entre condominios.** Las 23 tablas del esquema `public` tienen seguridad por filas (RLS) activada, con 1 a 5 políticas cada una. La base de datos, no solo la aplicación, decide qué ve cada persona:
- Cada dato lleva `condominio_id`; se filtra por la inscripción activa del usuario.
- Administrador: toda la operación de su condominio. Comité: finanzas, encuestas y actividad del personal. Vigilante: visitas y paquetes. Residente: solo lo suyo (y las cuotas de su unidad). Proveedor: solo las órdenes asignadas.
- Superadministrador (personal de TGE): acceso a todos los condominios.
- Se comprobó con pruebas que revierten: un residente ve únicamente las cuotas de su unidad y no puede crear pagos; un vigilante no puede subir archivos a otro condominio.

**Archivos (fotos y firmas).** Están en un almacenamiento privado (`evidencias`), máximo 5 MB, solo JPG o PNG. Se suben solo a la carpeta del propio condominio y se ven únicamente con enlaces temporales de 1 hora, si la persona ya puede ver el registro al que pertenecen.

**Cuentas.** Contraseña mínima de 8 caracteres con letras y números. El alta es solo con código de invitación de un solo uso, vigencia de 7 días y 12 caracteres aleatorios. Si el correo de confirmación está activado, hay límite de envíos por hora.

**Secretos.** Las llaves privadas (`SUPABASE_SERVICE_ROLE_KEY`, `MP_ACCESS_TOKEN`, `RESEND_API_KEY`, `CRON_SECRET`, `MP_WEBHOOK_SECRET`) viven solo en las variables de entorno de Vercel. La llave pública de Supabase (`sb_publishable_…`) sí va en el navegador por diseño. Nunca se guardan secretos en el código ni en el repositorio.

**Pagos.** Los datos de tarjeta nunca pasan por TGE Comunidad: el cobro ocurre en Mercado Pago. Cada pago se confirma consultando a Mercado Pago directamente, y el monto sale siempre de la base de datos.

**Control interno de las finanzas.** Los gastos los captura el administrador pero los aprueba el comité; la base impide que el administrador se auto-apruebe (solo permite gastos aprobados si son una importación histórica, marcada y visible). Los pagos solo se registran con funciones que validan el rol, generan folio consecutivo y no admiten abonos mayores al saldo. Un residente no ve cuentas, gastos, presupuestos ni ingresos.

**Avisos del asesor de seguridad de Supabase** (revisados): quedan 10 advertencias, todas esperadas.
1. Nueve funciones pueden ser llamadas por usuarios con sesión (`aceptar_invitacion`, `resultados_encuesta`, `retencion_resumen`, `registrar_abono`, `aplicar_recargos`, `gasto_marcar_pagado` y los tres `reporte_*`); todas validan permisos por dentro y ninguna es ejecutable sin iniciar sesión.
2. «Contraseñas filtradas desactivado»: solo existe en el plan Pro de Supabase.

## 2. Respaldos: la situación real

| Qué | Estado | Riesgo |
|---|---|---|
| Base de datos | **Sin respaldos automáticos descargables** en el plan gratuito de Supabase. Los respaldos diarios (7 días) comienzan en el plan Pro. | Una pérdida o un borrado por error sería irrecuperable. |
| Archivos (fotos y firmas) | Sin respaldo. | Igual que arriba. |
| Código | Solo existe en la carpeta del proyecto y en Vercel. **No hay repositorio remoto (GitHub)**. | Perder el equipo implica perder el código fuente. |
| Estructura de la base (tablas, reglas) | Está en el historial de migraciones de Supabase, **no en el repositorio**. | Reconstruir la base desde cero sería lento. |

**Recomendaciones, en orden de prioridad**
1. **Subir el código a GitHub** (repositorio privado). Es gratis y es lo más urgente. Después se puede conectar a Vercel para publicar con cada cambio.
2. **Pasar Supabase a Pro** antes de operar con clientes reales: respaldos diarios, protección contra contraseñas filtradas y más límites de correo.
3. **Guardar la estructura de la base como código**: con la CLI de Supabase, `npx supabase db dump --schema public -f supabase/schema.sql --db-url "<cadena de conexión>"` y guardar ese archivo en el repositorio. La cadena de conexión está en Supabase → Project Settings → Database (contiene la contraseña: no la compartas).
4. **Respaldo manual periódico mientras no haya Pro** (semanal): `npx supabase db dump --data-only -f respaldo-AAAA-MM-DD.sql --db-url "<cadena>"`, guardado fuera de la computadora de trabajo (por ejemplo, en un disco o nube cifrada). Los archivos del almacenamiento se descargan aparte desde Supabase → Storage.

## 3. Si algo falla

| Situación | Qué hacer |
|---|---|
| La página muestra «Algo salió mal» | Revisar los registros de producción: `npx vercel logs --project tge-comunidad --environment production --level error --since 1h --no-follow`. |
| Nadie puede iniciar sesión | Revisar el estado de Supabase y Authentication → Logs. Revisar el límite de correos (`over_email_send_rate_limit`) y que «Allow new users to sign up» esté activo. |
| Un despliegue salió mal | En Vercel → Deployments, promover el despliegue anterior que funcionaba («Promote to Production»). |
| Se borró un dato por error | Con plan gratuito no hay forma de recuperarlo salvo un respaldo manual. Por eso el punto 4 de arriba. |
| Se sospecha que una llave se filtró | Rotarla de inmediato: Supabase → Project Settings → API (service role), Mercado Pago, Resend. Actualizar la variable en Vercel y volver a publicar. |
| Un usuario perdió su acceso | Usar «¿Olvidaste tu contraseña?». Si el correo ya no existe, el administrador genera una invitación nueva y se revoca la inscripción anterior en Panel maestro → Inscripciones. |
| Un condominio dejó de pagar | Panel maestro → Condominios → «Suspender». Sus usuarios dejan de entrar; «Reactivar» lo revierte. |

## 4. Pendientes de seguridad
- Subir el código a GitHub y guardar el esquema de la base en el repositorio.
- Pasar a Supabase Pro, o programar el respaldo manual semanal.
- Poner un CAPTCHA o límite de envíos al formulario de demostración y al registro, si empieza a recibir basura.
- Activar la verificación en dos pasos en las cuentas de Supabase, Vercel, GitHub y Mercado Pago.
- Revisar quién tiene acceso a esas cuentas y retirar accesos de prueba (por ejemplo, las cuentas de prueba de roles).
- Activar los plazos de conservación solo cuando TGE los confirme (Panel maestro → Retención).
