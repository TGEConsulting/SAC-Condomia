# Auditoría de diseño — SAC Condomia

Diciembre 2026. Revisión del código de toda la aplicación (171 pantallas y componentes), sin cambios. Nivel de exigencia: producto en uso, accesibilidad WCAG 2.2 AA. Público supuesto: residentes, vigilantes y administradores de condominios en México, muchos desde el celular.

Cada hallazgo se comprobó leyendo la línea citada. Las rutas son relativas a `src/app/` salvo que se indique otra cosa.

## Veredicto: ¿parece hecha por IA?

**Los paneles, no. La página de inicio, en parte.**

- Los paneles de residente, vigilante y administración tienen identidad propia: azul marino, naranja y verde, la tipografía Archivo, sombras desplazadas y lenguaje llano.
- La parte media de la página de inicio sí parece plantilla genérica de software:
  - una franja de cuatro cifras grandes que aún no están confirmadas (`(publico)/contenido.ts:18` lo dice);
  - nueve tarjetas iguales, cada una con un ícono de distinto color y cuatro palomitas;
  - un bloque final con degradado verde-turquesa, mosaicos con efecto vidrio (`backdrop-blur`) y la pregunta «¿Listo para transformar tu condominio?»;
  - «Solicitar demostración» repetido más de cinco veces.
- Además conviven dos estilos: el contundente original (bordes gruesos, sombra dura) y el «suave» que se aplica encima a toda la app (`layout.tsx:35` pone `suave` en `<body>`). En pantallas como las del vigilante se ven mezclados.

## Resumen

| Gravedad | Cantidad |
|---|---|
| Crítica (impide usar la app) | 0 |
| Alta | 14 |
| Media | 15 |
| Baja | 12 |

No hay nada que impida usar la app. Lo más importante:

1. **El SOS del vigilante queda al fondo de su pantalla de inicio**, después de los mosaicos; en un celular hay que desplazarse para llegar a él en una emergencia.
2. **Los campos de los formularios casi no se ven**: el estilo «suave» convierte su borde en un gris de contraste 1.6:1 (se requiere 3:1). Afecta a toda la app.
3. **Acciones destructivas de un solo toque**: suspender un condominio entero, rechazar un gasto, cancelar un pase.
4. **Formularios que se pueden enviar antes de que termine de subir la foto o de guardarse la firma** (cerrar ronda sin firma).
5. **Fallas de contraste en modo oscuro**: claves de pago ilegibles, cifras de la página de inicio, etiquetas del calendario.

## Hallazgos de gravedad alta

**A1. SOS al fondo de la pantalla del vigilante** — Celular / usabilidad
`vigilante/page.tsx:81-131`. El SOS va después de hasta seis mosaicos de 128 px y del enlace «Visitas dentro». En un teléfono de 667 px empieza alrededor de y≈578, medio tapado por la barra inferior; el aviso de instalar la app o las preguntas de salida lo empujan fuera de la pantalla.
*Arreglo:* ponerlo primero, como ya se hizo en el panel del administrador (commit 89e7efa), o fijarlo como barra.

**A2. El SOS no confirma bien que se envió** — Retroalimentación
`vigilante/page.tsx:71-78, 131`. El botón no muestra «Enviando…» mientras espera, así que se puede tocar dos veces. El mensaje de éxito usa el mismo rojo que el de error. Los errores usan `role="status"` en vez de `alert`.
*Arreglo:* usar `BotonEnvio`, éxito en verde con palomita, `role="alert"` para errores.

**A3. Bordes de los campos casi invisibles** — Accesibilidad (WCAG 1.4.11) / tema
`globals.css:120,124` convierte `border-2 border-navy` en 1 px de `--line` (#c9ccd3): 1.6:1 sobre blanco. El relleno `bg-bg` sobre la tarjeta blanca da 1.07:1. Afecta a `campo` en `admin/ui.tsx` (casi todos los formularios de administración) y a unos 17 campos de residente y vigilante (`vigilante/page.tsx:121`, `residente/perfil/page.tsx:140-200`, `vigilante/paquetes/page.tsx:35-44`). En el editor de encuestas los campos están sobre un fondo igual a su relleno (`admin/encuestas/[id]/editar/editor.tsx:7,210`).
*Arreglo:* en `.suave`, dar a `input`, `select` y `textarea` un borde de al menos 3:1 (por ejemplo `--mute`) y dejar `--line` solo para tarjetas.

**A4. Claves de pago ilegibles en modo oscuro** — Contraste (1.4.3)
`admin/configuracion/page.tsx:19`: `campoSecreto` usa `bg-white` literal; en modo oscuro el texto es casi blanco sobre blanco (1.1:1). Afecta a las 6 claves y al selector prueba/producción (:120-152).
*Arreglo:* usar `bg-bg` como el resto de campos.

**A5. Acciones destructivas sin confirmación** — Usabilidad
- `maestro/page.tsx:53-60`: «Suspender» un condominio completo.
- `comite/page.tsx:79`: «Rechazar» un gasto, junto a «Aprobar».
- `admin/encuestas/[id]/editar/editor.tsx:221`: «Quitar» una pregunta (en cambio «Eliminar sección», en la línea 188, sí confirma).
- `residente/visitas/page.tsx:88`: «Cancelar pase», junto a los botones de compartir.

*Arreglo:* usar `BotonConfirmar`, que la administración ya usa en 67 lugares.

**A6. Formularios que se envían a medias** — Integridad de datos
`FotoInput` guarda la ruta de la foto solo cuando termina de subir (`foto-input.tsx:65`), pero los botones de enviar no lo saben: `vigilante/tarjeta-visita.tsx:235`, `vigilante/sin-qr/page.tsx:35`, `proveedor/page.tsx:51`. La firma necesita un toque aparte en «Guardar firma» (`foto-input.tsx:175`), así que «Cerrar ronda» (`vigilante/ronda/page.tsx:67`) puede cerrar sin firma y sin aviso.
*Arreglo:* desactivar el envío mientras sube la foto y guardar la firma automáticamente al enviar.

**A7. Cifras de la página de inicio invisibles en modo oscuro** — Contraste
`(publico)/page.tsx:79-83`: la franja usa `bg-navy`, que en modo oscuro se vuelve casi blanco, mientras los números son el naranja claro literal `#ffb877`. Resultado: 1.5:1.
*Arreglo:* fondo literal `bg-[#132c4b]` como el encabezado de la página.

**A8. Bloque final de la página de inicio con poco contraste** — Contraste
`(publico)/page.tsx:197-226`. El botón «Solicitar demostración» es blanco sobre verde `#6fb33a` (2.6:1, línea 220). El texto blanco sobre el degradado turquesa ronda 2.9:1, y en las líneas 214 y 224 es texto pequeño.
*Arreglo:* texto azul marino sobre el verde y un degradado más oscuro (por ejemplo `#16607f`→`#0f4c66`).

**A9. En «Nueva contraseña», Enter da un error equivocado** — Error
`recuperar/page.tsx:63, 90-92`. El campo de correo para reenviar el enlace está dentro del formulario de la contraseña. Al presionar Enter se envía ese formulario y aparece «La contraseña debe tener al menos 8 caracteres» debajo de un campo de correo.
*Arreglo:* separar el reenvío en su propio `<form onSubmit={reenviar}>`.

**A10. Campos sin etiqueta visible** — Accesibilidad (3.3.2 / 1.3.1)
`recuperar/page.tsx:76-84` (correo), `invitacion/page.tsx:37-44` (código), `cuestionario-form.tsx:62` («Otro»), `admin/cobranza/unidades/page.tsx:59` (área de texto), `admin/gastos/page.tsx:144` (archivo).
*Arreglo:* agregar un `<label>` visible.

**A11. La escala 1–5 de las encuestas no muestra el foco del teclado** — Accesibilidad (2.4.7)
`cuestionario-form.tsx:22-23, 83-84`. El botón de opción está oculto (`sr-only`), así que el contorno de foco cae sobre algo invisible. Esta es la encuesta pública a la que entran residentes mayores desde un código QR.
*Arreglo:* `has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue` en la etiqueta.

**A12. Etiquetas de estado del calendario ilegibles en modo oscuro** — Contraste
`src/components/CalendarioServicios.tsx:152`: fondos pastel en línea (`#e0f2fe`, `#dcfce7`, `#fee2e2`) con el texto del tema, que en modo oscuro es casi blanco (1.1:1).
*Arreglo:* texto `#132c4b` fijo o usar los colores `*-soft` del tema.

**A13. Todas las páginas se llaman igual** — Accesibilidad (2.4.2, nivel A)
Solo 6 archivos definen `metadata`; el resto hereda «SAC Condomia». Los lectores de pantalla, las pestañas y el selector de apps del celular no distinguen una página de otra.
*Arreglo:* `metadata.title` por página, por ejemplo «Validar QR · Vigilancia».

**A14. Ventanas emergentes que no controlan el foco** — Accesibilidad
`residente/popup-cliente.tsx:67` (además, sin botón de cerrar cuando no hay aviso de privacidad que firmar, :158), `admin/barra-inferior.tsx:56` (hoja «Más»), `src/components/CalendarioServicios.tsx:300`, `src/components/ImagenAmpliable.tsx:24`. Se anuncian como modales pero no llevan el foco adentro, no lo retienen y no cierran con Escape.
*Arreglo:* `<dialog>` nativo con `showModal()`, que resuelve las tres cosas.

## Hallazgos de gravedad media

- **M1. Faltan estados «Enviando…».** Hay 25 botones de envío normales frente a 15 `BotonEnvio`. Afecta acciones de caseta: «Registrar entrada» (`vigilante/tarjeta-visita.tsx:235`), «Se retiró» (`vigilante/salidas/page.tsx:88`), «Registrar llegada» (`vigilante/paquetes-esperados/page.tsx:210`), «Iniciar ronda» (`vigilante/ronda/page.tsx:20`). Con mala señal provoca dobles registros.
- **M2. El resultado de validar un QR se pierde.** `vigilante/validar/page.tsx:34`: «Válido» o «No válido» es una etiqueta pequeña. *Arreglo:* banda grande a lo ancho (✓ verde o ✕ rojo, con texto) y `role="alert"`.
- **M3. Confirmaciones fuera de la vista.** Tras «Avisar mi pago», la página vuelve arriba (`residente/avisos-acciones.ts:7`) y el mensaje queda abajo (`residente/perfil/page.tsx:166`). Pasa lo mismo con `datos_ok` (:130). *Arreglo:* redirigir con `#avisar-pago` y llevar el foco al mensaje.
- **M4. Sin región `<main>` ni `<h1>`.** Faltan en los armazones de residente, vigilante y rol (`residente/layout.tsx:35`, `vigilante/layout.tsx:37`, `shell-rol.tsx:29`). Además 13 páginas de residente y vigilante, las 5 de comité, `admin/servicios`, `admin/auditoria` y `admin/estados-bancarios/firmas` no tienen `<h1>`. En `residente/comunidad/page.tsx` los `<h2>` aparecen antes del `<h1>`.
- **M5. Naranja oscuro sobre el fondo gris: 4.12:1.** Hace falta 4.5:1. Afecta a `contador/layout.tsx:17`, `maestro/layout.tsx:33`, `admin/asambleas/[id]/acta/page.tsx:35`, `admin/cobranza/unidad/[numero]/page.tsx:44`, `panel/page.tsx:262` y `pase/[codigo]/page.tsx:165`. *Arreglo:* oscurecer `--orange-dark` en modo claro a alrededor de `#a84808`.
- **M6. Verde de tendencia fijo.** `finanzas/vistas.tsx:205` usa `#2f7d32`: 3.1:1 en modo oscuro.
- **M7. Panel maestro.** Las pestañas no marcan la página actual (`maestro/layout.tsx:36-45`). No usa el estilo «suave» ni las tablas en cajas, así que sus tablas de 720 px se desplazan de lado en el celular.
- **M8. Errores de formulario no ligados al campo.** Pasa en inicio de sesión, registro, recuperar, invitación, la solicitud de demostración y la encuesta: no hay `aria-invalid` ni `aria-describedby`, y el foco no va al error.
- **M9. Sin botón «mostrar contraseña».** Falta en `login/page.tsx:90`, `registro/formulario.tsx:96` y `recuperar/page.tsx:100`. Importa para personas mayores en el celular.
- **M10. En el celular, el formulario de inicio de sesión queda debajo del pliegue.** `login/page.tsx:55-70`: el panel de marca va encima. Además el `<h1>` es el lema y «Iniciar sesión» es solo un `<h2>`.
- **M11. Pestañas de roles sin teclado.** `(publico)/roles.tsx:10-24` usa `role="tab"` pero no responde a las flechas ni usa `aria-controls`.
- **M12. Recibo e impresión.** `recibo/vista.tsx:234` pide «Ctrl + P», que no existe en el celular, y no hay botón de imprimir. «Recibo de pago» es un `<p>`, no un título (:246). En modo oscuro el texto gris se imprime pálido porque los estilos de impresión no restablecen los colores (`globals.css:111-114`).
- **M13. Botones del calendario más chicos en el celular** (36 px) que en la computadora (44 px): `src/components/CalendarioServicios.tsx:204-217`. Los números del día miden 10 px (:247).
- **M14. Encuesta impresa con letra de 9 a 11 px.** `imprimir/encuesta/[id]/page.tsx:29-129`. Es poco legible para residentes mayores.
- **M15. Pasos de configuración inicial.** `admin/page.tsx:120-128`: el paso terminado solo se indica con una ✓ oculta a lectores de pantalla y texto tachado. La barra de avance no tiene nombre.

## Hallazgos de gravedad baja

- **B1.** Unos 17 enlaces «← volver» y 6 desplegables `<summary>` sin altura mínima (ej. `admin/cobranza/avisos/page.tsx:43`, `admin/cobranza/page.tsx:203`).
- **B2.** «Enviar por correo a todos los usuarios» es un enlace subrayado pequeño (`admin/comunicados/page.tsx:69`).
- **B3.** Las tarjetas que no se pueden tocar se levantan al pasar el cursor (`globals.css:144`), lo que hace pensar que sí son tocables.
- **B4.** Botones de reordenar del editor (`editor.tsx:182-218`): solo «↑» o «↓», sin nombre accesible y de unos 36×24 px.
- **B5.** El estado «no leída» de las notificaciones solo es visual: punto oculto más negritas (`residente/notificaciones/page.tsx:31`, `vigilante/notificaciones/page.tsx:42`, `proveedor/notificaciones/page.tsx:31`).
- **B6.** Texto de 10 a 11 px en el seguimiento de incidencias (`residente/incidencias-seccion.tsx:85`) y en las gráficas (`finanzas/vistas.tsx:228,236`).
- **B7.** Falta `viewport-fit=cover`. En iPhone, el margen de área segura de la barra inferior probablemente no hace nada. Conviene verificarlo con la app instalada.
- **B8.** El botón de tema está fijo a la ventana (`tema.tsx:20`). En tableta o computadora queda lejos del armazón de 420 px.
- **B9.** Las casillas marcadas usan verde `#8cc56f`, 2:1 sobre blanco (`vigilante/proveedores/page.tsx:62`, `residente/visitas/page.tsx:121`).
- **B10.** La encuesta muestra en su caja de error el texto de `?error=` de la URL (`encuesta/[token]/page.tsx:216`), así que cualquiera puede armar un enlace con un mensaje falso.
- **B11.** Las cifras de la página de inicio están pendientes de confirmar (`(publico)/contenido.ts:18`) pero ya están publicadas.
- **B12.** Detalles de texto:
  - una «, .» suelta en `residente/perfil/page.tsx:134`;
  - «Rol: comite», sin acento, en `panel/page.tsx:267`;
  - la barra de avance de la ronda sin nombre (`vigilante/ronda/page.tsx:36`).

## Problemas que se repiten

- **El estilo «suave» se aplica a toda la app sin querer.** Está en `<body>` y no en las capas de Tailwind, así que gana siempre. Origina A3 (bordes de campos) y B3 (tarjetas que se levantan), y mezcla dos lenguajes visuales.
- **Colores fijos que ignoran el modo oscuro:** A4, A7, A12 y M6. El patrón de usar `text-[#132c4b]` fijo sobre verde y naranja está bien; el problema es `bg-white` y los fondos o textos claros fijos.
- **Falta de estados de espera y de confirmación:** A2, A5, A6, M1 y M3. Pesa más en la caseta, donde hay prisa y mala señal.
- **Estructura para lectores de pantalla:** A13, A14 y M4, más títulos, regiones y encabezados.

## Lo que está bien

- **Contraste cuidado sobre colores de marca.** Todo texto sobre verde o naranja usa el azul marino fijo `#132c4b`, así que se lee en ambos temas. El SOS en rojo sólido con texto blanco (5.5:1) no depende del tema.
- **Botones grandes y tocables.** Casi todos miden al menos 44 px (`min-h-11` a `min-h-16`) y reaccionan al toque respetando «reducir movimiento».
- **Tablas que se vuelven tarjetas en el celular.** `.tablas-cajas` lo hace con las tablas de administración, y finanzas usa consultas de contenedor.
- **Etiquetas y nombres accesibles bien puestos.** Los campos van envueltos en `<label>`, hay `fieldset` y `legend` en encuestas, la campana anuncia cuántas notificaciones hay sin leer, el menú marca `aria-current` y las gráficas tienen descripción.
- **Lector de QR bien resuelto.** Vibra al leer, da errores claros de permisos de cámara y siempre ofrece captura manual.
- **Adornos navideños accesibles.** Están ocultos a lectores de pantalla, no estorban los toques y desaparecen con «reducir movimiento».
- **Página de inicio y formularios bien configurados.** `lang="es-MX"`, autocompletado correcto en formularios, imagen principal optimizada con `priority` y lenguaje claro y amable en español.

## Plan recomendado

1. **Ya:** A1 y A2 (SOS), A3 (bordes de campos, un solo cambio en `globals.css`), A4 (claves de pago) y A6 (foto y firma).
2. **Pronto:** A5 (confirmaciones), A7, A8 y A12 (modo oscuro y contraste), A9 a A11 (formularios), M1 y M2 (caseta).
3. **Después:** A13, A14 y M4 (títulos, ventanas, estructura), M3, M5 a M15.
4. **Cuando haya tiempo:** los hallazgos bajos y simplificar la parte media de la página de inicio.

## Skills para corregir

Las skills de corrección que menciona `design-audit` (`/design-harden`, `/design-normalize`, etc.) no están instaladas. Las que sí están y sirven:

- **`/impeccable`** (polish, harden, audit) para los hallazgos de diseño, modo oscuro y la página de inicio.
- **`accessibility-engineering`** para A10, A11, A13, A14 y M4.
