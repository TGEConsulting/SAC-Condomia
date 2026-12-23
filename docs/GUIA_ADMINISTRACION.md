# Guía de administración de la plataforma (equipo de TGE)

Para quien opera SAC Condomia como **superadministrador**: dar de alta clientes, gestionar accesos y mantener el servicio. La guía por rol está en [GUIA_DE_USO.md](GUIA_DE_USO.md).

Entrada: inicia sesión y, si eres superadministrador, usa «Panel maestro» (o `/maestro`).

## 1. Dar de alta un cliente nuevo (condominio)

1. **Panel maestro → Condominios → «Alta de condominio»:** nombre, plan y número de unidades. Se crea activo, con todos los módulos encendidos.
2. Abre el condominio (clic en su nombre) y revisa los **módulos**: activa o desactiva los que corresponden a su plan.
3. En el mismo detalle, en **Invitaciones**, genera el primer código con rol **administrador**. Copia el **enlace de registro** y envíalo a la persona responsable.
4. Esa persona se registra, entra y desde **Usuarios** invita a su vigilante, comité, proveedores y residentes (con la unidad de cada residente).
5. Pídele que cargue las cuotas en **Cobranza** y que publique su primer comunicado.

> **Cuida el condominio activo.** Un código pertenece al condominio donde se genera. Si eres administradora de dos condominios, verifica el nombre en la esquina superior antes de invitar.

## 2. Gestión diaria

| Tarea | Dónde |
|---|---|
| Ver todos los condominios, planes, unidades, usuarios activos y tickets abiertos | Panel maestro → Condominios |
| **Suspender** a un cliente que no paga (o reactivarlo) | Condominios → botón «Suspender» / «Reactivar» |
| Activar o apagar módulos de un cliente | Condominios → su detalle → Módulos |
| Atender tickets de soporte (Abierto, En proceso, Resuelto) | Panel maestro → Soporte |
| Ver o **revocar** accesos de cualquier persona | Panel maestro → Inscripciones |
| Atender solicitudes de demostración de la landing | Panel maestro → Demostraciones → «Marcar atendida» |
| Cambiar precios y contenido de los planes de la landing | Panel maestro → Planes |
| Revisar y gestionar los plazos de conservación de datos | Panel maestro → Retención |
| Avisar por correo un cambio del aviso de privacidad y ver quién ya lo vio en la aplicación | Panel maestro → Privacidad |

## 3. Casos frecuentes

- **Alguien cambió de puesto o dejó de trabajar:** Inscripciones → «Revocar». Pierde el acceso al instante. No se borra su historial.
- **Una persona tiene dos roles** (por ejemplo vigilante y residente): se le genera un segundo código y lo acepta con «Tengo un código de invitación». Al entrar elegirá con qué rol.
- **Un código venció o se perdió:** se genera uno nuevo. Los códigos son de un solo uso y valen 7 días.
- **Un usuario no recibe el correo de confirmación:** es el límite de envíos por hora de Supabase. Ver «Correos» abajo.
- **Cuenta de prueba que ya no se necesita:** revocar su inscripción y, si se quiere eliminar del todo, borrar el usuario en Supabase → Authentication → Users.

## 4. Planes y precios (landing)

Panel maestro → **Planes**. Por cada plan se edita nombre, precio mensual (vacío = «a la medida»), nota, lo que incluye (una línea por punto), si va destacado y si es visible. Los cambios se ven al instante en la página principal. El contenido restante de la landing (cifras, testimonios, módulos) está en `src/app/(publico)/contenido.ts`.

## 5. Solicitudes de derechos ARCO (privacidad)

Cuando alguien pida acceder, corregir o borrar sus datos (llegan a tge.consulting@outlook.com):
1. Identifica a la persona y su condominio. Pide una identificación oficial.
2. Localiza su cuenta en Supabase → Authentication → Users (por correo) y sus registros en las tablas `inscripciones`, `visitas`, `paquetes`, `incidencias` y `cobranza_recordatorios`.
3. **Acceso:** entrega una copia de sus datos. **Cancelación:** revoca su inscripción y elimina o anonimiza sus registros.
4. Responde en un máximo de **20 días hábiles** y guarda constancia.

## 6. Servicios externos y qué hace cada uno

| Servicio | Para qué | Estado |
|---|---|---|
| **Supabase** (`pqwrcvhavonrjhjapiil`) | Base de datos, cuentas y archivos | Activo, plan gratuito |
| **Vercel** (`tge-comunidad`) | Publica la aplicación | Activo; https://tge-comunidad.vercel.app |
| **Resend** | Correos de cobranza (y SMTP de Supabase, si se configura) | Pendiente de cuenta y dominio |
| **Mercado Pago** | Pago en línea de cuotas | Pendiente de llaves |

**Publicar cambios:** desde la raíz del repositorio, `npx vercel deploy --prod --yes`. En Windows, si PowerShell bloquea `npx`, usa `npx.cmd`.

## 7. Correos (importante)

El correo incluido en Supabase permite pocos mensajes por hora y solo entrega a miembros del equipo. Para operar con clientes reales hay que configurar un correo propio (Resend con un dominio de TGE) en Supabase → Authentication → Emails → SMTP Settings. Mientras tanto, para pruebas se puede desactivar «Confirm email» en Authentication → Sign In / Providers → User Signups (volver a activarlo al terminar). **«Allow new users to sign up» debe estar activado** o nadie podrá registrarse con su código.

## 8. Antes de operar con clientes reales

Ver [PENDIENTES.md](PENDIENTES.md), [SEGURIDAD_Y_RESPALDOS.md](SEGURIDAD_Y_RESPALDOS.md) y [REVISION_LEGAL.md](REVISION_LEGAL.md). Lo imprescindible: respaldos, revisión legal del aviso de privacidad y de los términos, correo propio, y confirmar planes y cifras.
