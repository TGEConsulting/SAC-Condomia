# Resumen para revisión legal · TGE Comunidad

Documento para quien revise el aviso de privacidad (`/privacidad`) conforme a la LFPDPPP. Describe qué datos trata la plataforma y dónde. Lo redactó el equipo técnico; no es opinión legal.

## 1. Responsable
TGE Consulting. **Por confirmar:** razón social, RFC, domicilio, y si cada condominio actúa como corresponsable o TGE como encargado de los datos que capturan los administradores. Contacto actual: tge.consulting@outlook.com, WhatsApp 442 445 1362.

## 2. Datos que se tratan y quién los captura

| Dato | Titular | Lo captura | Para qué |
|---|---|---|---|
| Nombre, correo, contraseña (cifrada) | Usuarios | El propio usuario | Cuenta y acceso |
| Condominio, unidad, rol | Usuarios | Administrador, por invitación | Permisos |
| Nombre del visitante, vehículo, horario | **Terceros (visitantes)** | Residente o vigilante | Control de accesos |
| Paquetería: mensajería, guía, foto del paquete | Residentes | Residente y vigilante | Entrega de paquetes |
| Incidencias: descripción y foto | Residentes | Residente | Mantenimiento y seguridad |
| Cuotas, montos, folios de pago | Residentes | Administrador | Cobranza |
| Rondas: fotos y **firma digital** | Vigilantes | Vigilante | Evidencia de vigilancia |
| Solicitud de demostración: nombre, correo, condominio, unidades | Prospectos | El prospecto | Contacto comercial |

Observaciones para el revisor:
- Se tratan datos de **visitantes que no son usuarios** y no pueden ver ningún aviso. Definir cómo se les informa (por ejemplo, un aviso en la caseta o el reglamento del condominio).
- Las **fotografías** pueden mostrar personas; la firma es un dato personal del vigilante.
- No se capturan datos financieros (sin tarjetas ni cuentas) ni datos sensibles en el sentido de la ley.

## 3. Dónde se almacenan
- Base de datos y archivos: Supabase, región us-west-1 (Estados Unidos).
- Aplicación web: Vercel.
- Correos de cobranza (cuando se active): Resend.
- Hay **transferencia internacional** de datos. Revisar si el aviso y los contratos con proveedores son suficientes.

## 4. Quién ve qué
- Cada condominio solo ve sus datos; lo aplica la base de datos por condominio.
- Administrador: toda la operación de su condominio. Comité: finanzas, encuestas y actividad del personal. Vigilante: visitas y paquetes. Residente: solo lo suyo. Proveedor: solo las órdenes asignadas.
- Personal de TGE (superadministrador): acceso a todos los condominios para soporte. Definir y documentar esta facultad.

## 5. Plazos de conservación propuestos (por confirmar)
Cuenta e inscripciones: 12 meses tras la baja. Bitácoras de visitas, paquetes y rondas: 12 meses. Fotografías: 90 días. Solicitudes de demostración: 24 meses.
**Hoy la plataforma no borra nada automáticamente**; la eliminación al vencer los plazos aún no está implementada.

## 6. Derechos ARCO
Hoy se ejercen por correo, con respuesta en 20 días hábiles. No hay un procedimiento interno para localizar y borrar los datos de una persona. Confirmar el procedimiento y quién lo atiende.

## 7. Puntos a decidir
1. Corresponsable o encargado, y contrato con cada condominio.
2. Aviso para visitantes y para menores de edad (residentes o visitantes).
3. Consentimiento para finalidades adicionales (mercadotecnia): hoy se ofrece como oposición por correo.
4. Plazos definitivos y proceso de eliminación.
5. Cláusulas con Supabase, Vercel y Resend por la transferencia internacional.
6. Términos y condiciones del servicio (no existen todavía).
