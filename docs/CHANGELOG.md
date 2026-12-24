# Changelog — Checklist de Soporte (escritorio)

Cambios de la app de escritorio (Electron) por versión, 2.3.0 → 2.5.30.
La web que carga es la misma del repo cloud (`www/index.html`); los
cambios de la app en sí (checklist, renta, mantenimientos) están en el
`docs/CHANGELOG.md` del repo cloud. Fuentes: el historial registrado
del proyecto (memoria 2026-11-13 a 2026-11-17).

## 2.5.49 — 2026-12-24

- **Excel de la mochila como tabla con formato estético (misma web del repo cloud).** Título del proyecto sobre verde azulado oscuro, franja naranja con la fecha, encabezado CANTIDAD | UMB | DESCRIPCION verde azulado con texto blanco, bordes, filas alternadas, cantidad/UMB centradas, descripción ancha con ajuste de texto, pie con el avance, encabezado congelado e impresión ajustada a la hoja. Datos, nombre de archivo y texto de WhatsApp sin cambio; vista previa renderizada con LibreOffice.
- Tests node `tests/test20299.js` en cloud: **1667 true / 0 false**. Humo `scripts/smoke-299-mochila-excel.js`: **VEREDICTO OK** (Electron real con xvfb). Versión 2.5.49. Web idéntica a cloud (bundle md5 `529aad898d1a86b5180220da1d2f4a7c`; `www/index.html` md5 `37709ffb3744495cc305aebe8a0c8e6e`, copiado con `node scripts/copy-www.js`).

## 2.5.48 — 2026-12-24

- **Módulo nuevo «🎒 Mochila de proyecto» (misma web del repo cloud).** Varias mochilas por proyecto (nombre + fecha), cada una precargada con los 6 materiales base de limpieza de Gerardo, editables por mochila; CANTIDAD/UMB/DESCRIPCION por material, check «en la mochila» con avance, Excel CANTIDAD|UMB|DESCRIPCION y texto de WhatsApp (en escritorio abre WhatsApp web o se copia con «📋 Copiar texto»). Sincronización Firestore dueño/admin como Inventarios, sin compartir. Detalle completo en el changelog cloud.
- Tests node `tests/test20298.js` en cloud: **1663 true / 0 false**. Humo `scripts/smoke-298-mochila.js`: **VEREDICTO OK** (Electron real con xvfb: arranque 2.5.48, crear con precarga, check/avance, editar/agregar/borrar, Excel y WhatsApp exactos). Versión 2.5.48. Web idéntica a cloud (bundle md5 `529aad898d1a86b5180220da1d2f4a7c`; `www/index.html` md5 `1651259588eacb9f1c874546952c0417`, copiado con `node scripts/copy-www.js`).

## 2.5.47 — 2026-12-22

- **Arreglo: crear desde Excel ya no duplica el inventario (misma web del repo cloud).** Reportado por Gerardo en su teléfono: al darle «abrir» en el selector se le creaba otro inventario. El flujo no tenía guardia de idempotencia y un doble disparo del selector corría la creación dos veces; ahora es vuelo único con el botón deshabilitado mientras crea/importa y la misma selección repetida justo al terminar se ignora. Subir Excel dentro de un inventario abierto también quedó con vuelo único. Detalle completo en el changelog cloud.
- Tests node `tests/test20297.js` en cloud: **1652 true / 0 false**. Humo `scripts/smoke-297-idempotencia-excel.js`: **VEREDICTO OK** (Electron real con xvfb: arranque 2.5.47, inválido/cancelar sin huérfano, crear desde CSV con prompt real, eco ignorado, doble disparo concurrente = un inventario, flujo anterior). Versión 2.5.47. Web idéntica a cloud (bundle md5 `c3f077603f44af47e8cb7bd9eef54474`; `www/index.html` md5 `6df1fbe4c974aa5fa674147b6de292ed`, copiado con `node scripts/copy-www.js`). Instaladores con umask 022 y modos verificados (app.asar/icon/.desktop 644, directorios 755, humo como usuario nobody OK).

## 2.5.46 — 2026-12-21

- **Crear inventario directo desde Excel (misma web del repo cloud).** Botón «📥 Crear inventario desde Excel» en «Mis inventarios»: eliges el .xlsx/.csv, se valida antes de crear, nombre editable (por defecto el del archivo), se importan todas las pestañas y el inventario queda abierto con el resumen; cancelar o un archivo inválido/sin equipos no deja inventario vacío huérfano. El flujo anterior (crear vacío y subir adentro) intacto. Detalle completo en el changelog cloud.
- Tests node `tests/test20296.js` en cloud: **1645 true / 0 false**. Humo `scripts/smoke-296-crear-excel.js`: **VEREDICTO OK** (Electron real con xvfb: arranque 2.5.46, botón visible, inválido y cancelar nombre sin huérfano, crear desde CSV con prompt real y nombre editado, resumen, flujo anterior). Versión 2.5.46. Web idéntica a cloud (bundle md5 `c3f077603f44af47e8cb7bd9eef54474`; `www/index.html` md5 `03c188b473f330d669d9875f3dbd3489`, copiado con `node scripts/copy-www.js`). Instaladores con umask 022 y modos verificados (app.asar/icon/.desktop 644, directorios 755).

## 2.5.45 — 2026-12-21

- **Compartir un inventario con otros usuarios (misma web del repo cloud).** Interruptor «👥 Compartir con otros usuarios» por inventario, apagado por defecto: encendido, los demás usuarios lo ven en su lista con distintivo y nombre del dueño, marcan equipos en vivo y reciben los equipos nuevos por validar en cuanto el dueño sincroniza (también lo agregado offline); apagado, desaparece para los demás. Solo dueño/admin cambia el interruptor o borra. Detalle completo en el changelog cloud.
- Tests node `tests/test20295.js` en cloud: **1633 true / 0 false**. Humo `scripts/smoke-295-compartir.js`: **VEREDICTO OK** (Electron real con xvfb: arranque 2.5.45, dueño comparte, otro usuario ve/marca, equipo nuevo en vivo, apagado desaparece). Versión 2.5.45. Web idéntica a cloud (bundle md5 `c3f077603f44af47e8cb7bd9eef54474`; `www/index.html` md5 `a6ae60bd1fa135600f884f7610e95fab`, copiado con `node scripts/copy-www.js`). Instaladores con umask 022 y modos verificados (app.asar/icon/.desktop 644, directorios 755).

## 2.5.44 — 2026-12-20

- **Botón manual «🔄 Sincronizar» en Inventarios (misma web del repo cloud).** Visible en el detalle del inventario abierto y en la lista de inventarios, con conteo de pendientes cuando los hay («🔄 Sincronizar (3 pendientes)»). Al tocarlo reintenta todos los equipos e inventarios pendientes, refresca suscripciones/vista y avisa con números si todo quedó al día o cuántos siguen pendientes y por qué (sin conexión, sin sesión o la nube no aceptó todos los cambios). La sincronización automática no cambia y no se agregó reintento al volver el internet. Detalle completo en el changelog cloud.
- Tests node `tests/test20294.js` en cloud: **1620 true / 0 false**. Humo `scripts/smoke-294-sincronizar.js`: **VEREDICTO OK** (Electron real con xvfb: arranque 2.5.44, botones en lista/detalle, conteo, clic sincroniza equipo+inventario y reporta, offline reporta el pendiente sin éxito falso). Versión 2.5.44. Web idéntica a cloud (bundle md5 `d21ec1a7f37bd370cba5d55a89f39ef0`; `www/index.html` md5 `658a6f3f2904fddeba710b4fab07acd1`, copiado con `node scripts/copy-www.js`). Instaladores con umask 022 y modos verificados (app.asar/icon/.desktop 644, directorios 755).

## 2.5.43 — 2026-12-20

- **Imprimir etiqueta de Inventarios directo a la Zebra GC420t.** Cada equipo trae «🖨️ Imprimir en Zebra» (solo escritorio): la web manda el contenido de la etiqueta (mismo que el Word: REVISADO, fecha/hora, GERARDO, Procedencia, equipo/serie/tipo y QR PNG) por el IPC nuevo `desktop-imprimir-etiqueta-zebra` (`Desktop.imprimirEtiquetaZebra` en el preload, con la garantía del registro público del QR antes de imprimir); el proceso main renderiza una ventana oculta de 56 × 25 mm, busca la Zebra por nombre entre las impresoras instaladas (prefiere GC420t, luego GC420, luego cualquier Zebra; nunca una virtual u otra marca) e imprime en silencio por el driver del sistema (página 56 × 25 mm, márgenes cero, escala 100 %, blanco y negro, 203 dpi, 1 copia). Si la Zebra no aparece, no imprime en otra impresora: devuelve `zebra-no-encontrada`, la app avisa claro y ofrece el diálogo normal de impresión. Helpers puros en `detect.js` (`seleccionarImpresoraZebra`, `construirHtmlEtiquetaZebra`, `opcionesImpresionEtiquetaZebra`) probados con impresoras simuladas. La generación Word de 1 o todas queda intacta.
- **Reporte Excel igual al archivo subido (misma web del repo cloud):** mismas pestañas y columnas originales en orden, valores originales conservados al importar, columnas ESTADO y FOTO (foto de la serie incrustada) al final de cada pestaña; sin Excel de origen, una pestaña por tipo. Detalle completo en el changelog cloud.
- Tests node `tests/test20293.js` en cloud: **1611 true / 0 false**. Humo `scripts/smoke-293-reporte-zebra.js`: **VEREDICTO OK** (Electron real con xvfb: arranque 2.5.43, importación multi-pestaña, reporte con foto incrustada, botones Zebra/Word, IPC real sin Zebra responde `zebra-no-encontrada` sin imprimir, Word 1/todas). Versión 2.5.43. Web idéntica a cloud (bundle md5 `d21ec1a7f37bd370cba5d55a89f39ef0`; `www/index.html` md5 `559e84e3d85ac9134913b6117e5a1ea0`, copiado con `node scripts/copy-www.js`). Sin probar aún: imprimir directo en la Zebra GC420t real de Gerardo desde su computadora.

## 2.5.42 — 2026-12-20

- Misma web 2.5.42 del repo cloud: etiquetas Word de Inventarios con el tamaño y márgenes del Word de Gerardo (página 3175 × 1417 twips = 56 × 25 mm; márgenes 50 twips a los lados y 30 arriba/abajo, antes 57/28), contenido intacto. Humo `scripts/smoke-292-margenes-etiquetas.js`: **VEREDICTO OK** (arranque 2.5.42, etiqueta individual y todas con la geometría nueva). Instaladores con umask 022 y modos verificados (app.asar/icon/.desktop 644, directorios 755).

## 2.5.41 — 2026-12-20

- **Etiquetas de Inventarios: sigue el rollo, imprimir 1 o todas (misma web del repo cloud).** Sin formato hoja Carta/A4: cada equipo trae «🏷️ Etiqueta» para generar una sola etiqueta Word de 56 × 25 mm y «🏷️ Etiquetas Word» genera todas (solo verificados o todos), una por página. Validación para Zebra GC420t de 203 dpi: QR a 3 puntos por módulo (135 puntos / 16,89 mm para la URL actual), PNG 135 × 135 de 1 bit, texto negro y tinta a ≥2,0 mm de los bordes al renderizar a 203 dpi; detalle completo en el changelog cloud.
- Tests node `tests/test20291.js` en cloud: **1594 true / 0 false**. Humo `scripts/smoke-291-etiqueta-individual.js`: **VEREDICTO OK** (Electron real con xvfb: versión 2.5.41, sin selector de hoja, botones individuales, Word de 1 y de todas, geometría Zebra y registro público). Versión 2.5.41. Web idéntica a cloud (bundle md5 `d21ec1a7f37bd370cba5d55a89f39ef0`; `www/index.html` md5 `404624fb540ed0b3db6ae0a4a7d6b30c`, copiado con `node scripts/copy-www.js`).

## 2.5.40 — 2026-12-20

- **Procedencia/sucursal en las etiquetas de Inventarios (misma web del repo cloud).** La etiqueta Word 56 × 25 mm agrega «Procedencia: …» con el área/sucursal del inventario (p. ej. Dr. Vagón), respaldo a la ubicación del equipo y sin línea si no hay dato; el área/sucursal ahora se puede editar en el detalle de un inventario ya creado. Detalle completo en el changelog cloud.
- Tests node `tests/test20290.js` en cloud: **1582 true / 0 false**. Humo `scripts/smoke-290-procedencia.js`: **VEREDICTO OK** (Electron real con xvfb: versión 2.5.40, etiqueta con «Procedencia: Dr. Vagón», edición de área desde la UI, respaldo a ubicación y sin línea). Versión 2.5.40. Web idéntica a cloud (bundle md5 `d21ec1a7f37bd370cba5d55a89f39ef0`; `www/index.html` md5 `31108acea084b9b0cb6f6f6a93b7b671`, copiado con `node scripts/copy-www.js`).

## 2.5.38 — 2026-12-20

- **Etiquetas Word de Inventarios (misma web del repo cloud).** Botón «🏷️ Etiquetas Word» con selector verificados/todos: `.docx` generado en la app con página exacta 56 × 25 mm para rollo de impresora, una etiqueta por página (VERIFICADO, fecha/hora, iniciales, equipo/serie y QR al registro público del equipo en `inventario.html` con token aleatorio). Detalle completo en el changelog cloud. En escritorio el Word se descarga para abrirlo e imprimirlo en la impresora de etiquetas.
- Tests node `tests/test20288.js` en cloud: **1530 true / 0 false**. Humo `scripts/smoke-288-etiquetas.js`: **VEREDICTO OK** (Electron real con xvfb: versión 2.5.38, botón/selector, docx 56×25 y QR versión 5). Versión 2.5.38. Web idéntica a cloud (bundle md5 `d21ec1a7f37bd370cba5d55a89f39ef0`; `www/index.html` md5 `fab59ba967edf541b34caff0c7f96985`, copiado con `node scripts/copy-www.js`).

## 2.5.37 — 2026-12-20

- **Fuera Técnico IA e Invgate del escritorio; entra Inventarios (misma web del repo cloud).** Borrados `tecnico-ia-desktop.js`, `invgate-desktop.js` y `tecnico-ia/ejecutor/`; `main.js` ya no registra los canales `desktop-tecnico-ia-*` ni `desktop-invgate-peticion`, `preload.js` ya no expone `Desktop.tecnico*` ni `Desktop.invgatePeticion`, y `build.files` de `package.json` ya no los incluye. La web es la misma del repo cloud: sin tarjetas/vistas de Técnico IA ni Tickets Invgate, módulo nuevo apagable «📦 Inventarios» (crear, agregar a mano o subir Excel parseado en la app, verificar por serie/foto con OCR, diferencias, reporte Excel/PDF por WhatsApp/correo, sincronización Firestore `inventarios`/`items` con reglas publicadas y verificadas); detalle completo en el changelog cloud. El chat «Solucionar problemas» y la config de IA quedan intactos. Tests/humos 285/286 borrados con sus módulos.
- Tests node `tests/test20287.js` en cloud: **1521 true / 0 false**. Humo `scripts/smoke-287-inventarios.js`: **VEREDICTO OK** (Electron real con xvfb en Linux: versión 2.5.37, sin UI/IPC de Técnico IA ni Invgate, Inventarios crear/agregar/Excel/verificar/diferencia/reporte, módulo apagable). Heredado: `scripts/test-remoto-2.5.27.js` **45 OK / 0 FAIL** (aserción de versión actualizada a 2.5.37). Versión 2.5.37. La web es la misma del repo cloud (bundle de Firebase md5 `ad554877360ba1dbf6b2512316fca1af`; `www/index.html` md5 `cbd9d4e557239812192b2f258a7853ff`, copiado con `node scripts/copy-www.js`). Sin builds en esta fase (instaladores, Drive y GitHub los hace la fase 2; antes de compilar correr `node scripts/copy-www.js` y verificar md5).

## 2.5.36 — 2026-12-19

- **Tickets Invgate: transporte HTTPS en el proceso main.** Archivo nuevo `invgate-desktop.js` (raíz), canal IPC `desktop-invgate-peticion` registrado en `main.js` y método `Desktop.invgatePeticion(datos)` en `preload.js`; `build.files` de `package.json` incluye `invgate-desktop.js`. El renderer no hace `fetch` a Invgate (CORS no documentado): manda método/ruta/instancia/usuario/token/query/form y el main valida contra una lista cerrada de endpoints (`GET sd.version`, `GET incident`, `GET incidents.by.agent`, `GET incident.attributes.status`, `GET user.by`, `GET user`, `POST incident.comment`), construye la URL como `https://{instancia}/api/v1/{ruta}` (nunca URL libre; instancia inválida cae a la de defecto `lapi-it.sd.cloud.invgate.net`) y hace el HTTPS nativo con Basic `api:<token>` y escrituras `application/x-www-form-urlencoded` con banderas 1/0. `incident.solution.accept/reject` están fuera de la lista a propósito: la aceptación es del usuario en Invgate y la app solo la consulta/detecta, nunca la falsifica. El token solo viaja en el header `Authorization`: no se registra en consola y los errores vuelven al renderer como dato `{errorCodigo, errorMensaje}` sin token ni cabeceras (Electron no conserva propiedades extra de un `Error` por IPC). La web es la misma del repo cloud (módulo 12 «Tickets Invgate» apagable, config admin con token enmascarado en `config/invgate`, vínculo ticket-sesión Técnico IA, publicar «lo reviso»/nota interna/solución con confirmación e idempotencia por eventos, consultar confirmación, vista de seguimiento y «Mis tickets»); detalle completo en el changelog cloud. Reglas de Firestore nuevas publicadas por CLI y verificadas. **Sin token real probado: todo con mocks contra la spec pública; nada contra la instancia real** (URL web directa al ticket por verificar —se enlaza a la raíz de la instancia y se muestra el número— y detección de rechazo por verificar en vivo).
- Tests de escritorio `scripts/test-286-invgate.js`: **9 pass / 0 fail** (lista cerrada sin accept/reject ni rutas libres, URL construida con ruta de puntos, form-urlencoded 1/0, sin token/ruta prohibida sin filtrar el token, instancia inválida a la de defecto, transporte mock sin red, IPC con errores como dato, main/preload/package y www copiado). Heredados: `scripts/test-285-tecnico-ia.js` **46/0**, `scripts/test-detect-checks.js` **473/0**, `scripts/test-283-bitlocker-detectados.js` **26/0**, `scripts/test-282-detectados-bitlocker-inicio.js` **35/0**, `scripts/test-solucionar-2.5.24.js` **60/0**, `2.5.25` **107/0**, `2.5.26` **139 OK / 1 FAIL** (el FAIL ambiental preexistente de procesoDetalle «node» en Linux real de esta VM), `scripts/test-remoto-2.5.27.js` **45/0** (aserción de versión actualizada a 2.5.36). Tests node `tests/test20286.js` en cloud: **1538 true / 0 false**. Humo `scripts/smoke-286-invgate.js`: **VEREDICTO OK** (Electron real con xvfb en Linux: versión 2.5.36, tarjeta/vista Invgate, campo ticket, cliente `window.InvgateCliente` cargado, `Desktop.invgatePeticion` en el preload real, módulo 12, aprobación simulada). Versión 2.5.36. La web es la misma del repo cloud (bundle de Firebase md5 `f80f5ed13da867bd494b9fc8e0664816`; `www/index.html` md5 `f1ea6d3a00948d9c43e51f6c63d5131e`, copiado con `node scripts/copy-www.js`). Sin builds en esta fase (instaladores, Drive y GitHub los hace otro agente; antes de compilar correr `node scripts/copy-www.js` y verificar md5).

## 2.5.35 — 2026-12-16

- **Módulo Técnico IA: ejecutor de lista blanca en el proceso main.** Archivos nuevos `tecnico-ia-desktop.js` (raíz) y `tecnico-ia/ejecutor/` (catálogo + ejecutor), canales IPC `desktop-tecnico-ia-catalogo|diagnosticar|reparar|estado` registrados en `main.js` y métodos `Desktop.tecnicoCatalogo/tecnicoDiagnosticar/tecnicoReparar/tecnicoEstado` en `preload.js`; `build.files` de `package.json` incluye `tecnico-ia-desktop.js` y `tecnico-ia/**/*` para que el instalador los lleve. 13 diagnósticos de solo lectura y 10 reparaciones de lista blanca con riesgo/UAC/reinicio declarados en el catálogo; comandos fijos con `execFile` sin shell (solo viaja el id de la herramienta y parámetros validados contra el catálogo cerrado, otra vez en main), elevación UAC con script fijo, punto de restauración de mejor esfuerzo antes de SFC/DISM, candado de una reparación a la vez, timeouts largos para SFC/DISM y registro de cada ejecución con machineId. Nada se ejecuta sin la aprobación registrada en Firestore desde el celular (la web reclama en transacción con nonce antes de llamar al IPC); un id fuera de catálogo o con inyección se rechaza y queda registrado. En Linux lo solo-Windows devuelve `disponible:false` con el motivo, sin fingir éxito. La web es la misma del repo cloud (tarjeta/vista Técnico IA, motor en `www/tecnico-ia/`, IA Ollama en servidor con respaldo Gemini/DeepSeek); detalle completo en el changelog cloud. Reglas de Firestore de `sesionesTecnicoIA` publicadas por CLI y verificadas.
- Tests de escritorio `scripts/test-285-tecnico-ia.js`: **46 pass / 0 fail** (catálogo 13/10, validación de parámetros, ids desconocidos/inyección rechazados sin runner, sin shell ni exec de texto libre, UAC/punto de restauración/timeouts con runner simulado, Linux real solo lectura). Heredados: `scripts/test-detect-checks.js` **473/0**, `scripts/test-283-bitlocker-detectados.js` **26/0**, `scripts/test-282-detectados-bitlocker-inicio.js` **35/0**, `scripts/test-solucionar-2.5.24.js` **60/0**, `2.5.25` **107/0**, `2.5.26` **139 OK / 1 FAIL** (procesoDetalle «node» en Linux real de esta VM; detect.js no se tocó en esta versión y la misma llamada a mano responde bien), `scripts/test-remoto-2.5.27.js` **45/0**. Tests node `tests/test20285.js` en cloud: **1500 true / 0 false**. Humo `scripts/smoke-285-tecnico-ia.js`: **VEREDICTO OK** (Electron real con xvfb en Linux: versión 2.5.35, tarjeta y vista Técnico IA, catálogo 13/10 cargado, métodos Desktop.tecnico* del preload real, aprobación simulada con riesgo/admin visibles). Versión 2.5.35. La web es la misma del repo cloud (bundle de Firebase md5 `7db3fe5a5363b80df639f118c571ea71`; `www/index.html` md5 `4b88edad42ee52c5577050ba90b94608`, copiado con `node scripts/copy-www.js`). Sin builds en esta fase (instaladores, Drive y GitHub los hace otro agente; antes de compilar correr `node scripts/copy-www.js` y verificar md5). Nada probado aún en PC Windows real: scripts PowerShell, UAC, códigos de salida (incl. 3010), SFC/DISM/Defender/CHKDSK reales y punto de restauración.

## 2.5.34 — 2026-12-15

- **Ollama en un servidor como opción de IA (misma web del repo cloud).** El escritorio usa la misma configuración compartida de Firestore `config/ai`: si el admin eligió Ollama, las preguntas van por la red al servidor (ej. `http://192.168.1.50:11434` o Tailscale) vía `POST /api/chat`, con «Probar conexión» (`GET /api/tags`) para listar modelos desde Usuarios → Inteligencia artificial; si el servidor no responde, cae a Gemini/DeepSeek avisando en la respuesta. Instrucciones y aviso de seguridad (sin contraseña, no exponer a internet, solo red local/Tailscale) en el propio panel. Detalle completo en el changelog cloud.
- Tests node `tests/test20284.js` en cloud: **1476 true / 0 false**. Humo `scripts/smoke-284-ollama.js`: **VEREDICTO OK** (Electron real con xvfb en Linux: versión 2.5.34, UI Ollama completa con instrucciones/seguridad, flujo con servidor simulado: modelos, respuesta Ollama, respaldo Gemini con aviso y nube directa sin Ollama). Versión 2.5.34. La web es la misma del repo cloud (bundle de Firebase md5 `9833f580a6992b5a606ef9030a4acc49`; `www/index.html` md5 `3ae1d1182aee8aeac41797cd3a6c3603`, copiado con `node scripts/copy-www.js`). Sin builds en esta fase (instaladores, Drive y GitHub los hace otro agente; antes de compilar correr `node scripts/copy-www.js` y verificar md5). Nada probado aún contra un servidor Ollama real desde el escritorio.

## 2.5.33 — 2026-12-14

- **BitLocker con administrador detecta el estado real (misma web del repo cloud + detector corregido).** En la PC real de Gerardo la 2.5.32 decía «requiere administrador» aun ejecutando como admin: la regex `/administrat|denied|.../` etiquetaba como falta de permisos cualquier error cuyo texto mencionara «administrador» (la NOTA de `manage-bde` lo hace también en edición Home sin BitLocker o con el servicio detenido) y el flujo sustituía la causa real por el mensaje genérico; la salida española de `manage-bde` además llega en OEM con mojibake en los acentos. `detect.js` ahora prueba tres vías en orden — `Get-BitLockerVolume`, CIM `Win32_EncryptableVolume` (`root\cimv2\security\microsoftvolumeencryption`, `GetConversionStatus`; existe también donde el cmdlet no) y `manage-bde -status` —, cada script de PowerShell reporta la elevación real (`IsInRole Administrator`, campo `elevado`) y PowerShell se invoca con `-ExecutionPolicy Bypass` (políticas corporativas AllSigned pueden bloquear el módulo). El resultado en `detalles.bitlocker` trae `motivo` (`''|sinPermisos|sinBitLocker|error`): «requiere administrador» solo si el proceso NO va elevado; elevado y sin cmdlet/namespace/característica = `sinBitLocker`; elevado con otro fallo = `error` con el detalle real (la línea ERROR de `manage-bde`, ya no el encabezado). El parseo de `manage-bde` es independiente del idioma y de acentos (normaliza diacríticos y mojibake OEM, repone «proteccion/conversion» y cae al porcentaje numérico). La web además filtra detectados por analista y organiza con encabezados visibles (ver changelog cloud; reglas de Firestore publicadas y verificadas).
- Tests de escritorio `scripts/test-283-bitlocker-detectados.js`: **26 pasaron / 0 fallaron** (cmdlet/CIM/manage-bde EN/ES/mojibake/solo-porcentaje, admin detecta estado real por las tres vías, Home = sinBitLocker, acceso denegado con admin = error real, sin admin = sinPermisos, CIM sin admin detecta). Heredados: `scripts/test-282-detectados-bitlocker-inicio.js` **35/0**, `scripts/test-detect-checks.js` **473/0**. Tests node `tests/test20283.js` en cloud: **1451 true / 0 false**. Humo `scripts/smoke-283-detectados.js`: **VEREDICTO OK** (Electron real con xvfb en Linux: versión 2.5.33, principal único, Pendientes (2)/Guardados (1)/Entregados (1), línea BitLocker, clic real de estado, Limpiar deshabilitado en Linux). Versión 2.5.33. La web es la misma del repo cloud (bundle de Firebase md5 `6b6edf865d2a85dd28faa3aef7bf1a44`; `www/index.html` md5 `b08d1b80c138a8f4d567d37d96223b01`, copiado con `node scripts/copy-www.js`). Sin builds en esta fase (instaladores, Drive y GitHub los hace otro agente; antes de compilar correr `node scripts/copy-www.js` y verificar md5). Nada probado aún en PC Windows real: BitLocker como admin en la Lenovo de Gerardo y qué edición de Windows trae.

## 2.5.32 — 2026-12-14

- **Equipos detectados por estado, BitLocker y Limpiar menú Inicio (misma web del repo cloud + detector/IPC nuevos).** `detect.js`: BitLocker de solo lectura del volumen del sistema (`Get-BitLockerVolume` con respaldo `manage-bde -status`, parsers puros `parseBitLockerOutput`/`parseManageBdeOutput` y `detectBitLocker` con overrides para pruebas) en `detalles.bitlocker` de `detectChecks()` solo en Windows; si no se puede verificar, `activado: null` con `requiereAdmin` cuando aplica (nunca se afirma apagado). `limpiarMenuInicio()` (script puro `buildLimpiarMenuInicioScript`, parseo `parseLimpiarMenuInicioOutput`, timeout 60 s): solo Windows y usuario actual sin UAC; `LayoutModification.json` y `ConfigureStartPins` con `pinnedList []`, `HideRecommendedSection=1`, `Start_TrackProgs`/`Start_TrackDocs`/`Start_IrisRecommendations` en 0 (HKCU), respaldo con marca de tiempo de `LayoutModification.json` y `start2.bin` en `%LOCALAPPDATA%\ChecklistSoporte\respaldo-menu-inicio\<fecha>\`, regeneración de `start2.bin` (único `Remove-Item`, ruta exacta, sin recursivo ni comodines) y reinicio solo de `StartMenuExperienceHost`; resultado estructurado con pasos, advertencias, respaldos y `requiereCerrarSesion`. `main.js`/`preload.js`: IPC `desktop-limpiar-menu-inicio` expuesto como `window.Desktop.limpiarMenuInicio()` (la confirmación `showConfirm` la pide la web; en Linux/teléfono el botón queda deshabilitado con explicación). La web organiza detectados con principal «Recién detectado» y grupos Pendientes/Guardados/Entregados con estado sincronizado por Firestore (ver changelog cloud).
- Tests de escritorio `scripts/test-282-detectados-bitlocker-inicio.js`: **35 pasaron / 0 fallaron** (parsers BitLocker PS/manage-bde EN/ES, activado/desactivado/cifrando parcial, sin admin, respaldo manage-bde, `detectChecks` con `detalles.bitlocker`, script de limpieza seguro con respaldo, parseo OK/parcial/error, solo Windows sin ejecutar en Linux, IPC). `scripts/test-detect-checks.js` heredado: **473 pasaron / 0 fallaron**. Tests node `tests/test20282.js` en cloud: **1425 true / 0 false**. Humo `scripts/smoke-282-detectados.js`: **VEREDICTO OK** (Electron real con xvfb en Linux: versión 2.5.32, principal único, contadores, BitLocker en tarjeta, clic real de estado, Limpiar deshabilitado en Linux). Versión 2.5.32. La web es la misma del repo cloud (bundle de Firebase md5 `128ddd2eb5d84df1cc8736347abcdf97`, con `setDetectadoEstado`; `www/index.html` md5 `27fb1b60a1e921f495f31296ae9427ac`, copiado con `node scripts/copy-www.js`). Sin builds en esta entrega (instaladores, Drive y GitHub los hace otro agente; antes de compilar correr `node scripts/copy-www.js` y verificar md5). Nada probado aún en PC Windows real: BitLocker con/sin administrador y limpieza completa del menú Inicio en Windows 11.

## 2.5.31 — 2026-12-07

- **Pista en «Usuario de referencia» del módulo Alfalab (misma web del repo cloud):** bajo el encabezado «Usuario de referencia» del formulario de «Creación de usuarios de Alfalab» ahora se lee «(Coloca el usuario existente para copiar sus permisos)» en texto pequeño atenuado, también en la página pública `alfalab.html` para quien llena el formulario en blanco. Ningún otro texto, campo ni comportamiento cambia. Humo `scripts/smoke-281-alfalab-hint.js`: **VEREDICTO OK** (Electron real con xvfb: versión 2.5.31, `pista: true` en el paso 3, resto de pasos igual que 2.5.30). Versión 2.5.31. La web es la misma del repo cloud (bundle de Firebase SIN cambio, md5 `d3daeb10d9e26f51ab308aed939c1457`; `www/index.html` md5 `1ccb5af7e61decd0102291f22caee5bc`). Artefactos 2.5.31 verificados: AppImage **123.412.310 B md5 `e4717188f05e4aa731322a988fa6e61f`** (https://drive.google.com/file/d/1Fizd0ArDuGiDu4tEK7gPGpZYKL8Cbate/view?usp=drivesdk); .deb **97.194.956 B md5 `b2e9da1a8776e66eb3e6ef3f8eac1a5f`** (https://drive.google.com/file/d/1ENtDXkzsBRDAmb6fH2GRbb09sxq3jbBq/view?usp=drivesdk); .rpm **86.279.297 B md5 `5d49d1eb792d17c2034781b471c86d17`** (https://drive.google.com/file/d/1LyGgX1oy9MJ7NuBTvm27_bXu6RyfCE-E/view?usp=drivesdk); Windows portable .exe **99.217.448 B md5 `e463c1d04828529c359659acb78bea22`** en ZIP **99.211.590 B md5 `b7e7078e32d2b16a414dc13611a16b47`** (https://is.gd/kYiI8o); APK **15.868.050 B md5 `4a80deab132260b3589c355c297b212e`** (https://drive.google.com/file/d/1ccrp9DZxX6zbMYQhBzGlVCsKIZi91dJz/view?usp=drivesdk). `app.asar` 644 y `.desktop` 644 en los 3 instaladores Linux, cero archivos 660/640; el humo como usuario nobody no se pudo correr en el sandbox (el entorno bloquea ejecutar el binario de Electron como `nobody`, no es defecto del paquete).

## 2.5.30 — 2026-12-07

- **Creación de usuarios de Alfalab, décimo módulo (misma web del repo cloud):** botón nuevo «Creación de usuarios de Alfalab» en Inicio y vista con dos secciones (Usuario nuevo: Nombre Completo, Departamento, Área; Usuario de referencia: Clave, Nombre completo), envío directo por WhatsApp, formulario en blanco por enlace `alfalab.html?id=<id>` y lista de solicitudes con Excel y archivado; colección nueva `usuariosAlfalab` y reglas publicadas. El módulo es el décimo interruptor del panel «🧩 Módulos» (por defecto activo; apagado se oculta para el analista y la guarda de ruta lo devuelve a Inicio). Tests node `tests/test20280.js` en cloud: **1381 OK / 0 FAIL**. Humo `scripts/smoke-280-alfalab.js`: **VEREDICTO OK** (Electron real con xvfb: arranque en modo local con versión 2.5.30 y sin 2.5.29, los 10 botones visibles por defecto, clic real en «Creación de usuarios de Alfalab» abre la vista con 2 secciones y 5 campos, Guardar y cerrar guarda el borrador y se restaura al reabrir, blanco sin nube avisa, Limpiar conserva el número, caché sembrada con alfalab apagado → botón oculto y guarda de ruta a Inicio, sin caché vuelven los 10 botones; sin errores nuevos de consola). Versión 2.5.30. La web es la misma del repo cloud (bundle de Firebase md5 `d3daeb10d9e26f51ab308aed939c1457`, con las funciones nuevas crearUsuarioAlfalab/subscribeUsuariosAlfalab/archivarUsuarioAlfalab; `www/index.html` md5 `88d35dfb24a739ec9e247896adc4e52b`). Artefactos 2.5.30 verificados: AppImage **123.412.033 B md5 `5a80007a3a0c2fb4f37b99f48a7bbc04`** (https://drive.google.com/file/d/1cN1QoCBG5w3GPUNFY8Dw9ylflN0SzR4P/view?usp=drivesdk); .deb **97.203.176 B md5 `5b214cb4a0a0cffbbc79db1fe5c16832`** (https://drive.google.com/file/d/1IOTYOMj7ogrh7BdWpbJjmRJrl3XiK8oJ/view?usp=drivesdk); .rpm **86.256.821 B md5 `f3ca9dba98564df00ae7e929920a013b`** (https://drive.google.com/file/d/1NpLHIyqd_HTcdEZRKjNHKqNwSoMVy0bj/view?usp=drivesdk); Windows portable .exe **99.216.264 B md5 `e305795c95b378bd8011d02907785e6c`** en ZIP **99.210.334 B md5 `d3dc34e896e8d5a6221fc3f5c156fd2c`** (https://is.gd/YvHhQi); APK **15.868.022 B md5 `62907e184026357a8e73812fbc087bae`** (https://drive.google.com/file/d/1eUJd-BxQKq7EFRaJkscdFFg22nsGOFAG/view?usp=drivesdk). `app.asar` 644 y `.desktop` 644 en los 3 instaladores Linux, cero archivos 660/640; humo como usuario nobody con el AppImage extraído: la app arranca y sigue viva 22 s (no sale con código 1).

## 2.5.29 — 2026-12-05

- **Módulos activables por el admin (misma web del repo cloud):** en Usuarios hay un panel nuevo «🧩 Módulos» con un interruptor por cada una de las 9 secciones de Inicio — Por preparar, Recibir renta, Entrega Renta, Mantenimientos Preventivos, Responsiva, Acuse Sistemas, Carta Responsiva, Solucionar problemas y Ver pantalla remota (noveno módulo) —. Al apagar un módulo, su botón desaparece de Inicio para los usuarios normales y la guarda de ruta los devuelve a Inicio con aviso; el admin lo sigue viendo atenuado y marcado «Deshabilitado». La config vive en `config/modulos` con suscripción en vivo y caché en localStorage; reglas publicadas. Tests node `tests/test20279.js` en cloud: **1336 OK / 0 FAIL**. Humo `scripts/smoke-279-modulos.js`: **VEREDICTO OK** (Electron real con xvfb: arranque en modo local con versión 2.5.29 y sin 2.5.28, los 9 botones visibles por defecto, caché sembrada con mant+remoto apagados → esos dos botones ocultos y los otros 7 visibles, entrada directa a mant apagado → vuelve a Inicio con el aviso «Este módulo está desactivado por el administrador», entrar a resp activo sí abre su vista, sin caché vuelven los 9 botones y clic real en «Ver pantalla remota» abre su vista; sin errores nuevos de consola). Versión 2.5.29. La web es la misma del repo cloud (bundle de Firebase md5 `bc4d5e99ba4b244750b950787086de8e`, con las funciones nuevas getModulos/setModulo/subscribeModulos; `www/index.html` md5 `0414be902bcf022a2e11a1563ccaf9df`). Artefactos 2.5.29 verificados: AppImage **123.412.361 B md5 `ad7c6f76f7a6ee7f726e9978dc5e9f26`** (https://drive.google.com/file/d/1KtU2B3MzD_RWUeHnQjlHZdEsSAYQDrLn/view?usp=drivesdk); .deb **97.201.316 B md5 `ecdb7ebfc5865a57241748a532c45c1c`** (https://drive.google.com/file/d/1n2GThjDefR44ndcsB9lqvSYmjRpOLr35/view?usp=drivesdk); .rpm **86.278.857 B md5 `9336a9ac24877e6ba8e5fcac3e1ebe59`** (https://drive.google.com/file/d/1xVJjRHVCMgwBNGyihgDrIOpv8FAtbznT/view?usp=drivesdk); Windows portable .exe **99.215.077 B md5 `24c830d9718c49b50dbb2d58c53e01cf`** en ZIP **99.209.198 B md5 `4aa66a2db88dc1aad8dc5935d507d64e`** (https://is.gd/2rYaCF); APK **15.865.870 B md5 `0a120de7880392763bc1f13e3da01479`** (https://drive.google.com/file/d/12sKRXChm-BTvE4vmoPkyvMJljRuMszsD/view?usp=drivesdk). `app.asar` 644 y `.desktop` 644 en los 3 instaladores Linux, cero archivos 660/640; humo como usuario nobody con el AppImage extraído: la app arranca y sigue viva 20 s (no sale con código 1).

## 2.5.28 — 2026-12-05

- **Carta Responsiva: texto legal JUSTIFICADO + pase Responsiva → Carta (misma web del repo cloud):** el texto legal de la página 2 del PDF de la Carta ahora va justificado (wrap por ancho real de 528 pt con operador Tw de PDF, 31 líneas con Tw 0–2,5, contenido verbatim, 2 páginas, hueco de firma de 75 pt intacto); el Acuse no cambia (1 página, sin Tw, sin folio). Nuevo botón «📑 Crear Carta Responsiva» en el formulario de Responsiva (visible solo con los 6 datos llenos; se oculta si se vacía uno) y en cada responsiva guardada llenada: abre la Carta prellenada con los 6 campos y el folio se asigna al abrir, como siempre. Tests node `tests/test20278.js` en cloud: **1305 OK / 0 FAIL**. Humo `scripts/smoke-278-resp-carta.js`: **VEREDICTO OK** (Electron real con xvfb: clic real en el botón del formulario con folio 00040 y contador 40→41, PDF real de la Carta guardada con 2 páginas y Tw x31 y firma en la página 2, pase desde una responsiva guardada llenada con folio 00041, Acuse intacto). Versión 2.5.28. La web es la misma del repo cloud (bundle de Firebase md5 `644f4dddfb52426a0504f5829403cccf`, sin cambio; `www/index.html` md5 `b58748ba4ab5ce0c703cc13bff4ca28d`).

## 2.5.27 — 2026-12-04

- **Conectar por AnyDesk + pantalla remota (misma web del repo cloud):** `main.js`/`preload.js` exponen `window.Desktop.conectarAnydesk` (IPC `desktop-conectar-anydesk`): valida el ID (9-10 dígitos) y delega en `conectarAnydesk()` de `detect.js` (probado en node con dependencias inyectadas): en Windows `AnyDesk.exe <id>` (execFile sin shell) con caída al esquema `anydesk:<id>`; fuera de Windows, directo al esquema; si nada abre (openExternal false o error), error claro de que AnyDesk no está instalado. `main.js` sirve la pantalla con `session.setDisplayMediaRequestHandler` (desktopCapturer, solo video, la pantalla elegida o la primera) y expone `listarPantallas`/`elegirPantalla` por IPC. Tests node `scripts/test-remoto-2.5.27.js`: **45 OK / 0 FAIL**; `scripts/test-solucionar-2.5.26.js` heredado: **140 OK / 0 FAIL** (el check «procesoDetalle node en Linux real» es flaky preexistente de 2.5.26: solo pasa si hay otro proceso `node -e` vivo; sin él da 139/1; la 2.5.27 no toca ese código). Humo `scripts/smoke-277-remoto.js`: **VEREDICTO OK** (Electron real con xvfb: IPC AnyDesk real, compartir real con getDisplayMedia y código + offer, unión real con ontrack y sesión `activa`, aviso de consentimiento con nombre, detener → `terminada`, chat enlaza, teléfono con compartir deshabilitado). Versión 2.5.27. La web es la misma del repo cloud (bundle de Firebase md5 `644f4dddfb52426a0504f5829403cccf`, `www/index.html` md5 `b401805304564c230b6bc9ed6af695c9`). Límite del sandbox: el video no pudo fluir (UDP en loopback bloqueado a nivel de VM, ICE `failed` en ambos lados pese a intercambiarse los 4 candidatos de cada lado); la app avisó correctamente que la red bloquea la conexión directa. Sin builds en esta entrega (otro agente hace APK, escritorio, Drive y GitHub).

## 2.5.26 — 2026-12-04

- **«Solucionar problemas» con revisión EN VIVO (misma web del repo cloud):** el chat ya no se queda con el diagnóstico inicial: tras diagnosticar, el bucle de agente (máx. 4 rondas / 60 s) decide qué revisar después según los hallazgos y muestra el progreso («Revisando procesos…»). `detect.js` añade `revisarEnVivo(checkId, params, overrides)` con lista fija de 9 lecturas de SOLO LECTURA (`metricas`, `procesosTop`, `procesoDetalle`, `servicios`, `red`, `disco`, `eventosError`, `colaImpresion`, `inicio`); un id fuera de la lista se rechaza sin ejecutar nada. Nuevos scripts PS y parsers: procesos top 5 por % CPU, detalle de un proceso (con `psEscape`), servicios clave (Spooler, Audiosrv, WinDefend, wuauserv, Dhcp, Dnscache), errores recientes del log de Sistema (máx. 8) y discos; `metricas`/`red`/`colaImpresion`/`inicio` reutilizan `diagnosticarProblemas()`. En Linux, métricas/procesos/disco/red son reales vía systeminformation; servicios y errores recientes solo funcionan en Windows y lo dicen claro. `main.js`/`preload.js` exponen `window.Desktop.revisarEnVivo` (IPC `desktop-revisar-en-vivo`). Corrección: el detalle de un proceso trae su hora de arranque como `iniciado` (antes `inicio`, que pisaba el array de programas de inicio). Tests node `scripts/test-solucionar-2.5.26.js`: **140 OK / 0 FAIL** (107 heredadas + 33 nuevas: parsers nuevos, lista fija, cada revisión en Windows simulado y en Linux real, validación del parámetro, textos en una línea); `scripts/test-solucionar-2.5.25.js` heredado: **107 OK / 0 FAIL**. Humo `scripts/smoke-276-solucionar.js`: **VEREDICTO OK** (bucle en vivo real en Electron con IPC simulado). Versión 2.5.26. La web es la misma del repo cloud (bundle de Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`, `www/index.html` md5 `6a80d983f3455da4ba8c1347f03e892d`). Artefactos 2.5.26 verificados: AppImage **123,400,209 B md5 `e9d87a825b53e1e5621f05203535ac88`** (www/index.html dentro del asar md5 `6a80d983…`, `detect.js` con `revisarEnVivo`; humo como usuario nobody con el AppImage extraído: la app arranca, no sale con código 1); .deb **97,188,824 B md5 `b42cd31cc09ff87279d4f1371c4ce3f9`**; .rpm **86,250,193 B md5 `fc402960edd559a71e9a06a66ef815f7`** (construido aparte con `electron-builder --linux rpm`: el script `build:linux` solo hace AppImage + deb); Windows portable .exe **99,208,584 B md5 `168bb001e4cb8d44ad203c1761e4c2a9`** (dentro: app.asar md5 `1cfd50d5e1e74b7942414faab9dee414`, www/index.html md5 `6a80d983…`). `app.asar` 644 y `.desktop` 644 en los 3 instaladores Linux. Nada probado aún contra Windows real (solo salidas de PowerShell simuladas).

## 2.5.25 — 2026-12-04

- **«Solucionar problemas» más listo (misma web del repo cloud):**
  la IA lleva la conversación (historial + estado en el prompt,
  decisión estructurada), el matcher tolera faltas de ortografía y hay
  6 intenciones nuevas (sin internet, sin sonido, pantalla azul,
  inicio lento, virus, pantalla negra) con escalera de soluciones
  («sigue igual» → siguiente paso, nunca se repite un arreglo fallido;
  «ya quedó» cierra; «era la otra impresora» corrige la entidad) y 3
  sugerencias rápidas nuevas. `detect.js` añade las 6 áreas a
  `diagnosticarProblemas()` (internet: adaptadores, IP/puerta/DNS,
  ping al router y a 8.8.8.8; en Linux, systeminformation con
  adaptadores reales, puerta por defecto y latencia; sonido:
  dispositivos + servicio Audiosrv; pantalla azul: eventos 1001 +
  minidumps; inicio lento: LastBootUpTime + inicio; virus: Defender o
  SecurityCenter2; pantalla negra: video + monitores) y 7 arreglos
  seguros a `solucionarProblemas()` (renovar IP, limpiar DNS,
  reiniciar adaptador, reiniciar audio, actualizar definiciones,
  activar protección en tiempo real, escaneo rápido; UAC donde hace
  falta). Pantalla azul y pantalla negra no tienen arreglo automático:
  guía manual. En Linux, sonido/pantalla azul/virus/pantalla negra
  solo funcionan en Windows y lo dicen claro. `main.js`/`preload.js`
  no cambian (las funciones ya son genéricas por área/acción). Tests
  node `scripts/test-solucionar-2.5.25.js`: **107 OK / 0 FAIL** (60
  heredadas + 47 nuevas: parsers nuevos, las 6 áreas con PowerShell
  simulado, cada arreglo nuevo, UAC directo y elevado, Linux);
  `scripts/test-solucionar-2.5.24.js` heredado: **60 OK / 0 FAIL**;
  `scripts/test-detect-checks.js` heredado: **473 pasaron, 0
  fallaron**. Versión 2.5.25. La web es la misma del repo cloud
  (bundle de Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`,
  `www/index.html` md5 `881d2a60c4b9fec0220876931e5f184f`). Artefactos
  2.5.25 (AppImage, .deb, .rpm, Windows portable .exe): **pendientes
  de compilación por el agente de build**; nada probado aún contra
  Windows real (solo salidas de PowerShell simuladas).

## 2.5.24 — 2026-12-04

- **«Solucionar problemas» ahora es un CHAT** (misma web del repo
  cloud): en Inicio hay una tarjeta nueva que abre un chat donde el
  usuario escribe el problema con sus palabras; el chat entiende la
  intención (matcher por palabras + Gemini/DeepSeek solo para
  clasificar), pregunta lo que falta («¿qué programa no abre?»,
  «¿la impresora es de red o USB?»), corre el diagnóstico y ofrece
  cada arreglo como botón dentro del chat. En el teléfono el chat guía
  con pasos manuales; en el escritorio corre diagnóstico y arreglos de
  verdad: `detect.js` añade `diagnosticarProblemas()` y
  `solucionarProblemas()` (CPU/RAM/disco/inicio/temporales, cola
  Spooler e impresoras, programa instalado/proceso atorado/acceso
  directo; arreglos seguros con UAC donde hace falta), expuestos por
  `main.js`/`preload.js` como `window.Desktop.diagnosticarProblemas`,
  `.solucionarProblemas` y `.abrirUbicacion`. En Linux la revisión de
  PC lenta usa systeminformation + /tmp (útil en el humo); impresora
  y programa solo funcionan en Windows y lo dicen claro. Tests node
  `scripts/test-solucionar-2.5.24.js`: **60 OK / 0 FAIL** (parsers,
  las 3 áreas con PowerShell simulado, cada arreglo, UAC directo y
  elevado, HKLM solo manual); `scripts/test-detect-checks.js`
  heredado: **473 pasaron, 0 fallaron**. Humo nuevo
  `scripts/smoke-274-solucionar.js` (chat de extremo a extremo en
  Electron, con Desktop simulado y ventana sin preload como teléfono).
  Versión 2.5.24. La web es la misma del repo cloud (bundle de
  Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`, `www/index.html`
  md5 `d3f65135b2ddd1ee28d4522901046cc9`). Artefactos 2.5.24
  (app.asar md5 `de54044c7b8283d346238c61b09ada33` en los 4, modo 644):
  AppImage **123,379,719 B md5 `1f1a94c97bd111931481135f4e1c1c2c`**;
  .deb **97,163,692 B md5 `db39688088fb7293bcf4dd75d58b0402`**; .rpm
  **86,248,397 B md5 `0994c899223b652b0a00a6c1fb6d28cd`**; Windows
  portable .exe **99,194,457 B md5 `1798dd2fe321b463506711d74a1c67c9`**
  (NSIS portable, 75 archivos, app.asar con el mismo md5 que Linux).
  Humo 274 (`scripts/smoke-274-solucionar.js`): **VEREDICTO OK**
  (chat de extremo a extremo: sugerencias, pregunta «¿qué programa no
  abre?», diagnóstico simulado, arreglo con confirmación — Sí ejecuta,
  No no cambia nada —, resumen para compartir y ventana sin preload
  como teléfono; la primera corrida falló porque el splash cubría la
  pantalla y se tragaba los clics reales: el humo ahora espera a que
  el splash se quite antes de pulsar).

## 2.5.23 — 2026-12-01

- **Firma de la Carta Responsiva también más abajo en la página 2
  del PDF** (misma web del repo cloud): el bloque «NOMBRE Y FIRMA
  DEL USUARIO» de la página 2 baja igual que el de la página 1 —
  la línea pasa de y0+30 a y0+85 y el hueco limpio título→línea
  pasa de ~20 pt (7 mm) a 75 pt (26,5 mm) en ambas hojas, con
  espacio para firmar a mano también el texto legal; el nombre
  sigue 6 pt bajo la línea en cada hoja. Medido en el PDF real
  generado por el humo (paso 11c de `scripts/smoke-273-formatos.js`,
  caso 2 equipos, folio 00001): página 1 título ytop 326, línea
  ytop 411; página 2 título ytop 540, línea ytop 625; última línea
  del texto legal en ytop 515 (25 pt antes del título, sin solape)
  y nombres en ytop 417 / 631. Los tests node 273A–273E
  (1041/0 en `tests/test20273.js` del repo cloud) miden lo mismo
  con 1, 10 y 20 equipos (línea p1 en 395 / 539 / 699; línea p2
  siempre en 625). El Acuse no se tocó. La impresión en una
  impresora física real sigue pendiente de prueba por Gerardo.
- Humo nuevo `scripts/smoke-273-formatos.js` (patrón de la 2.5.22):
  versión 2.5.23, Acuse sin folio de extremo a extremo, Carta con
  folio 00001, Imprimir crea el iframe oculto y la llamada a print()
  se cuenta (1 en Acuse, 2 en Carta), más el paso 11c que mide la
  firma en ambas hojas sobre el PDF real. **VEREDICTO OK.** Humo
  no-root (AppImage extraído en /tmp, corrido como `nobody` con
  `APPDIR` explícito, xvfb + `--disable-dev-shm-usage --disable-gpu`
  y `XDG_RUNTIME_DIR` propio): proceso Electron + renderer vivos a
  los 25 s cargando `app.asar`, sin errores de acceso (solo ruido
  dbus del sandbox). Nota de método: /tmp es tmpfs de 512 MB y se
  llenó al copiar el árbol extraído encima de las extracciones de
  verificación del .exe — hay que limpiar /tmp antes del humo
  nobody; y el script del humo quedó en 770, sin permiso para
  `nobody` (hay que ponerlo 755).
- Versión 2.5.23. La web es la misma del repo cloud (bundle de
  Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`, `www/index.html`
  md5 `72c96b7637ea31817d1468ff6ceb447e`).
  AppImage 123,363,260 B md5 `937d74907248a5aee23b74b40285dcc1`;
  .deb 97,152,196 B md5 `314ca25cc020757d70585b240c2bdfe7`;
  .rpm 86,271,853 B md5 `6049d026e5a54b4ab9bfe8fcf5a68f15`;
  Windows portable .exe 99,183,873 B md5
  `e8196b3444a251faed9d0f60e986ca51` (NSIS portable, 75 archivos,
  app.asar md5 `434f1499d66e10e224be0ac28856fbb6`, igual que en
  Linux) y su ZIP 99,179,551 B md5
  `5a874a56f7df47508e305b7d1bd2420f`.
  app.asar 644 en los tres paquetes Linux (verificado en .deb,
  .rpm y AppImage extraído); `.desktop` 644 en .deb, .rpm y
  AppImage; APK 15,833,170 B md5
  `bee049a4b0225cd7ef9e7fafb1c0facc` (versionCode 77, v2 OK,
  1 firmante, keystore permanente).


## 2.5.22 — 2026-12-01

- **Firma de la Carta Responsiva más abajo (página 1 del PDF)**
  (misma web del repo cloud): el bloque «NOMBRE Y FIRMA DEL
  USUARIO» baja 14 pt y la línea de firma queda a y0+85 (antes
  y0+30); hueco limpio título→línea 75 pt (26,5 mm). La posición
  exacta la miden los tests node 272A–272E (1026/0 en
  `tests/test20272.js` del repo cloud); la firma de la página 2
  no se tocó (render de p2 byte-idéntico al de 2.5.21). El Acuse
  no se tocó. La impresión en una impresora física real sigue
  pendiente de prueba por Gerardo.
- Humo nuevo `scripts/smoke-272-formatos.js` (patrón de la 2.5.21):
  versión 2.5.22, Acuse sin folio de extremo a extremo, Carta con
  folio 00001, Imprimir crea el iframe oculto y la llamada a print()
  se cuenta (1 en Acuse, 2 en Carta). **VEREDICTO OK.** Humo no-root
  (AppImage extraído en /tmp, corrido como `nobody` con `APPDIR`
  explícito, xvfb + `--disable-dev-shm-usage --disable-gpu` y
  `XDG_RUNTIME_DIR` propio): proceso Electron + renderer vivos a
  los 20 s cargando `app.asar`, sin errores de acceso (solo ruido
  dbus del sandbox). Nota de método: sin xvfb el AppRun como
  `nobody` muere con «Trace/breakpoint trap» antes del renderer;
  y el árbol bajo `/home/hatch` no sirve (2770, `Permission
  denied` en AppRun) — hay que copiarlo a /tmp.
- Notas de build de esta versión: la VM se reinició a mitad del
  primer build Linux (quedó solo el AppImage; se relanzó entero);
  tras el reinicio faltaba `rpmbuild` (`apt-get install -y rpm`,
  4.18.2) y el script `build:linux` solo pide AppImage y deb — el
  .rpm se construyó aparte con `electron-builder --linux rpm`.
- Versión 2.5.22. La web es la misma del repo cloud (bundle de
  Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`, `www/index.html`
  md5 `f7de613d851f0210163b3fa95ec8f408`).
  AppImage 123,363,040 B md5 `7525f2fb240dd8ce425ed074c45a944c`;
  .deb 97,160,484 B md5 `1fbbff2ea64440d16e1f530f2f8aa420`;
  .rpm 86,239,217 B md5 `26f1566c26f41c918c8757a98ba3048d`;
  Windows portable .exe 99,179,266 B md5
  `d155a1db3f12d24508d3ff76ea9b2342` (NSIS portable, app.asar md5
  `580b01387df0b9fffcb0c06880c77782`, igual que en Linux) y su
  ZIP 99,174,273 B md5 `962e60a7fcbe4002a5667e4ec3258dab`.
  app.asar 644 en los tres paquetes Linux (verificado en .deb,
  .rpm y AppImage extraído) y 644 en win-unpacked; cero archivos
  660/640 y directorios 755 en los 3 de Linux; icono 644 en .deb
  y .rpm.


## 2.5.21 — 2026-11-26

- **Botón «🖨️ Imprimir» arreglado de raíz en el teléfono (Carta y
  Acuse)** (misma web del repo cloud): en Android/iOS nativo ya NO
  usa iframe + `window.print()` (el WebView lo ignora); guarda el PDF
  en CACHE con Filesystem y lo imprime con el plugin nuevo
  `@capgo/capacitor-printer` 8.1.11 (`Printer.printPdf`, diálogo de
  impresión del sistema), con fallback FileOpener → Share → toast. En
  escritorio (Electron) se conserva el iframe oculto + `window.print()`,
  que ahí sí funciona. La impresión en una impresora física real sigue
  pendiente de prueba por Gerardo.
- Humo nuevo `scripts/smoke-271-formatos.js` (patrón de la 2.5.20):
  versión 2.5.21, Acuse sin folio de extremo a extremo, Carta con
  folio 00001, Imprimir crea el iframe oculto y la llamada a print()
  se cuenta (1 en Acuse, 2 en Carta). **VEREDICTO OK.** Humo no-root
  (AppImage extraído, corrido como `nobody` con `APPDIR` explícito y
  el árbol en `/tmp`): proceso Electron + renderer vivos a los 20 s
  cargando `app.asar`, sin errores de acceso (el error `synapse is not
  defined` en consola es preexistente desde 2.4.0; los avisos dbus son
  del sandbox, sin bus). Nota de método: correr el AppRun extraído
  bajo `/home/hatch` como `nobody` NO prueba la app — `/home/hatch`
  es 2770 y `readlink -f` falla, así que el AppRun gira en bucle
  infinito sin lanzar el binario (eso era el "vivo 33 s" de la 2.5.20);
  hay que copiar el árbol a `/tmp` y pasar `APPDIR`.
- Versión 2.5.21. La web es la misma del repo cloud (bundle de
  Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`, `www/index.html`
  md5 `0f748b69b4dbe2113e304efc9d340c41`).
  AppImage 123,363,053 B md5 `a0c04cfafb37794aefeb183f54cc276e`;
  .deb 97,151,652 B md5 `08f7d7a55e5fb3e9561c8e5c0067d35e`;
  .rpm 86,229,705 B md5 `190e33478841749b85e804cad1de3190`;
  Windows portable .exe 99,177,940 B md5
  `0da90d0ba960d2e20addc4420a172ebc` (NSIS portable, app.asar md5
  `baa33d23aacef3daf6e109d25ab492d5`, igual que en Linux) y su
  ZIP 99,172,650 B md5 `c13eb2f88abcd576d4994c7ee810d1f0`.
  app.asar 644 en los tres paquetes Linux (verificado en .deb,
  .rpm y AppImage extraído).



## 2.5.20 — 2026-11-26

- **Sin duplicados en «Cartas/Acuses guardados» + Acuse SIN folio +
  botón «🖨️ Imprimir»** (misma web del repo cloud): `dedupeDocs()`
  por id y por folio y guarda en curso que bloquea el doble toque;
  el Acuse ya no lleva folio en formulario, PDF, tarjeta ni textos
  (la Carta sí lo conserva en todos lados); Imprimir abre el PDF en
  un iframe oculto y llama a `print()` (diálogo del sistema).
- Humo nuevo `scripts/smoke-270-formatos.js` (patrón de la 2.5.19):
  versión 2.5.20, Acuse sin folio de extremo a extremo, Carta con
  folio 00001, Imprimir crea el iframe oculto y la llamada a print()
  se cuenta (1 en Acuse, 2 en Carta). **VEREDICTO OK.** Corrección
  del humo en esta versión: el primer intento se colgó en 5c porque
  el `print()` real abre el diálogo nativo de Electron y bloquea el
  renderer; ahora el humo stubbea el `print()` del iframe al
  crearlo (defecto del humo, no de la app). Humo no-root: AppImage
  extraído corrido como `nobody` se mantuvo vivo 33 s sin errores
  de acceso a app.asar (el error `synapse is not defined` en consola
  es preexistente desde 2.4.0).
- Versión 2.5.20. La web es la misma del repo cloud (bundle de
  Firebase md5 `c4fb1cce63c0d71ae96b1aee931ee740`, `www/index.html`
  md5 `d0ae3c865687cd54bc33cd62410ebf31`).
  AppImage 123,362,968 B md5 `bab27815ce68af02beba344e55dce80e`;
  .deb 97,158,716 B md5 `45ac0511c8d10261eface4e3625d45c0`;
  .rpm 86,226,153 B md5 `254e0eee30374ae9a7e71a553adc2639`;
  Windows portable .exe 99,177,929 B md5
  `367e3ad518206ab99274ed21281bf1bd` (NSIS portable, app.asar md5
  `54722be8af69d643769b8cabb986ea7f`, igual que en Linux) y su
  ZIP 99,173,499 B md5 `ac3e0f7b8f8706a9f572001f4e1c0ba8`.
  app.asar 644 en los tres paquetes Linux (verificado en .deb,
  .rpm y AppImage extraído).

## 2.5.19 — 2026-11-25

- **PDF de la Carta con Área y Jefe Directo en cajas separadas**
  (misma web del repo cloud): antes iban juntos en una sola celda
  «Área: Jefe Directo:» con el valor unido; ahora son DOS cajas
  apiladas con borde, cada una con su etiqueta y su valor («Área:
  Sistemas», «Jefe Directo: María García»), como las demás del
  formato FO-SI-10.
- **Aviso de guardado según la causa real + respaldo local con
  reintento:** si la nube falla, la carta/acuse queda guardada en el
  teléfono marcada «⏳ Pendiente de sincronizar», con botón
  «🔄 Reintentar» y reintento automático al abrir la vista; el
  mensaje dice si faltan las reglas, si no hay conexión o el código
  del error. En modo local (sin nube) el guardado no marca pendiente.
- **Barra superior solo con Inicio y Equipo:** las pestañas del medio
  ya no existen; Usuarios (solo admin) se abre desde el botón
  «👥 Usuarios» de la barra de sesión.
- Humo nuevo `scripts/smoke-269-formatos.js` (patrón de la 2.5.18):
  versión 2.5.19, barra solo Inicio/Equipo con botón Usuarios oculto
  en modo local, PDF de la Carta con dos rectángulos 410/166/22
  (Área y Jefe Directo separados, sin «Área: Jefe Directo:» ni
  «Sistemas - María García»), `mensajeErrorNube` con las 3 causas y
  marcas de pendiente/reintento en el código. **VEREDICTO OK.**
  Humo no-root: AppImage extraído corrido como `nobody` se mantuvo
  vivo 30 s sin errores de acceso a app.asar.
- Versión 2.5.19. La web es la misma del repo cloud (bundle de
  Firebase md5 `9d4f0a81f3108d0f92f50f08fc48c752`, `www/index.html`
  md5 `97917c56481ed4a7d913505195a5ac0a`).
  AppImage 123,363,092 B md5 `664ec5573f74f1acb5737d4ac7976254`;
  .deb 97,156,812 B md5 `e35981cc3649cdf52ac7ba66df752175`;
  .rpm 86,220,697 B md5 `8e082ca0cc836929ff84eb4deb6755b3`;
  Windows portable .exe 99,175,886 B md5
  `b62f177679407a72730cd2025240103f` (NSIS portable, app.asar
  md5 `3cb435c866099427189cd331654a2c8b`, igual que en Linux) y su
  ZIP 99,168,580 B md5 `6d683fbd1513e0e86fd461a6ec3ca733`.
  app.asar 644 en los tres paquetes Linux (verificado en .deb,
  .rpm y AppImage extraído).

## 2.5.18 — 2026-11-25

- **PDF de la Carta con cajas con borde visible y folio al abrir**
  (misma web del repo cloud): campos del solicitante en celdas con
  borde (Nombre, Número, Sucursal, Puesto; Ip de Red; «Área: Jefe
  Directo»; Observaciones de ancho completo), tabla «Exclusivo de
  Sistemas» verde #9BBB59 verificada contra la imagen de
  referencia; Acuse con folio nuevo arriba a la derecha (secuencia
  `config/foliosAcuse`, independiente de la de cartas) y Carta con
  folio asignado al abrir. Comparación visual del PDF generado
  contra la imagen de referencia: coincide.
- Humo nuevo `scripts/smoke-268-formatos.js`: folio al abrir en
  ambas formas (Acuse 00001 → Limpiar 00002; Carta 00001 → Limpiar
  00002), guardado con folio, PDF con FOLIO y con las cajas con
  borde, WhatsApp/correo con folio. **VEREDICTO OK.** Corrección
  del humo heredada de 267: al limpiar la Carta la fecha no se
  resetea (el prefill solo llena si está vacía), así que el humo
  ahora espera la fecha fijada en el paso 10 y no la de hoy.
  Humo no-root: AppImage extraído corrido como `nobody` se mantuvo
  vivo 25 s sin errores de acceso a app.asar.
- Versión 2.5.18. La web es la misma del repo cloud (bundle de
  Firebase md5 `9d4f0a81f3108d0f92f50f08fc48c752`).
  AppImage 123,359,213 B md5 `a749e12ce6ae6148b932aee0f79aa8b2`;
  .deb 97,156,580 B md5 `36159c6f629a05f0b98b5f30f97a9485`;
  .rpm 86,211,841 B md5 `f856d7e5f47353e060ba2ffdc5fa8b78`;
  Windows portable .exe 99,177,953 B md5
  `91ace2523772dd5d693c7e793a091062` (NSIS portable, app.asar
  md5 `3e16562e24dcb5dff5ee5b89db9221f7`, igual que en Linux) y su
  ZIP 99,170,416 B md5 `95c2b1c1b16cc18152f459f661fcfb3f`.
  app.asar 644 en los tres paquetes Linux (verificado en .deb,
  .rpm y AppImage extraído).

## 2.5.17 — 2026-11-25

- **PDF del Acuse Sistemas corregido para verse IGUAL que el formato
  real** (misma web del repo cloud): logo Lapi real arriba a la
  izquierda, título «ACUSE DE RECIBO» en rectángulo gris claro,
  línea naranja de 2.5 pt, fecha en español largo («30 de Octubre de
  2026»), PARA / DE en negrita cursiva 24 pt con valores desde ~28%
  del ancho, ANEXO con valor negrita cursiva subrayado y tabla
  RECIBE gris con 3 filas altas para llenar a mano. Comparación
  visual del PDF generado contra la captura del formato real:
  coincide. **Carta Responsiva re-verificada y corregida:** logo en
  imagen, tabla Código con rejilla y negritas, encabezado «Exclusivo
  de Sistemas» en verde #9BBB59 y campo nuevo «Área»; PDF de 2
  páginas carta verificado contra el docx original.
- Humo nuevo `scripts/smoke-267-formatos.js` (patrón de la 2.5.16):
  versión 2.5.17, fecha en español largo, logo Lapi, título y tabla
  RECIBE en el PDF del Acuse; verde y Área en la Carta.
- Versión 2.5.17. La web es la misma del repo cloud (bundle de
  Firebase sin cambio, md5 `d8ad9d102d13ef69925d7bdab65b9e33`).

## 2.5.16 — 2026-11-25

- **Dos formularios nuevos con PDF: «Acuse Sistemas» y «Carta
  Responsiva» (FO-SI-10).** Dos botones en Inicio («📄 Acuse
  Sistemas», «📑 Carta Responsiva») y dos vistas nuevas (`viewAcuse`,
  `viewCarta`) con formulario + lista de guardados (PDF / WhatsApp /
  Correo / Eliminar + reabrir tocando la tarjeta). Acuse: Fecha (hoy
  por defecto), Para*, De*, Anexo opcional; empieza vacío; PDF de 1
  página carta con la fecha en formato largo («Septiembre 01, 2026»),
  tabla PARA / DE / ANEXO y bloque RECIBE para llenar a mano. Carta:
  Fecha de solicitud, folio (solo lectura, «Se asigna al guardar»),
  Nombre del colaborador*, Número de colaborador, Sucursal, Puesto,
  Jefe Directo, Ip de Red y Observaciones, más tabla de equipo con
  filas que se agregan/quitan (Modelo, Marca, Número de serie,
  Concepto); folio de 5 dígitos asignado al guardar (en local,
  contador en localStorage desde 00001); PDF de 2 páginas carta como
  el original (encabezado FO-SI-10, DATOS DEL SOLICITANTE, tabla
  «Exclusivo de Sistemas», NOMBRE Y FIRMA DEL USUARIO y las
  RESPONSABILIDADES VERBATIM en la p2). Sin nube los guardados van a
  localStorage; con nube a Firestore (`acuses`, `cartas`,
  `config/foliosCarta`). ⚠️ Las reglas nuevas de Firestore NO se
  publicaron por CLI desde el sandbox (firebaserules.googleapis.com
  inalcanzable): hay que pegarlas en la consola de Firebase antes de
  que los acuses/cartas se puedan guardar en la nube (sin eso darán
  permiso denegado).
- Tests del teléfono 926 true / 0 false (903 de 2.5.15 + 23 nuevas de
  la serie 266); detector sin cambios; smoke-266 VEREDICTO OK como
  root y como `nobody` (clics reales: Inicio con los 2 botones nuevos
  y versión 2.5.16; acuse vacío por defecto, validación de Para/De,
  guardar con fecha «Septiembre 01, 2026», PDF con PARA/DE/ANEXO/
  RECIBE, WhatsApp, correo con asunto «Acuse Sistemas — Checklist de
  Soporte», reabrir, limpiar, eliminar con confirmación; carta con
  folio «Se asigna al guardar», validación, 2 filas de equipo
  (agregar/quitar), guardar con folio 00001, PDF FO-SI-10 de 2
  páginas con encabezado, folio, equipos y responsabilidades
  VERBATIM, WhatsApp, correo con asunto «Carta Responsiva folio
  00001 — Checklist de Soporte», reabrir con las 2 filas, limpiar,
  eliminar; cero errores JS nuevos). Capturas en
  `docs/smoke266-*.png`.
- **Permisos: el primer build salió con archivos 660/640 fuera del
  asar** (`.desktop` 640 en AppImage, `apparmor-profile` y
  `package-type` 660 en .deb/.rpm, directorios 770 en AppImage):
  `fix-permissions.js` solo cubre `linux-unpacked` y esos archivos
  los crean los targets DESPUÉS del hook, con la umask 0007 del
  shell. Se reconstruyó todo con `umask 022` y quedó limpio — de
  ahora en adelante los builds Linux/Windows se corren con
  `umask 022` (lección en `~/AGENTS.md`).
- AppImage 123 326 252 B, md5 `3ee491f2cd4886f3e214bdafd498c0d7`;
  .deb 97 128 012 B, md5 `e5a17ca49c25050e8b5c69e02b55942c`;
  .rpm 86 201 489 B, md5 `e4f95402520eb230897bc5287463a5f4`;
  portable `.exe` 99 153 469 B, md5 `9111233e898e14d4dbcdad1e8050bddb`
  en ZIP 99 149 133 B, md5 `3026cd56aba3099e5cab59e7faaf49b4`;
  app.asar md5 `ee17b7dd43dd0ab017840b3cdd996815` en AppImage, .deb,
  .rpm y portable (verificado por extracción en los 4; bundle nuevo
  `d8ad9d10…`, 508 719 B, dentro, `www/index.html` md5
  `91f9aa7b287cbccd1af6e42ba65ed545`, igual que en la APK).
  Permisos verificados: app.asar 644 y cero archivos 660/640 y
  directorios 755 en los 3 de Linux.

## 2.5.15 — 2026-11-19

- **Vista «Responsiva»: «Enviar formulario en blanco» al número de
  WhatsApp configurado.** Misma web que el teléfono 2.5.15 (bundle
  Firebase SIN cambio `f9c4918d…`, 506 932 B). El botón lee el número
  del campo `#fResp-wa` al pulsar: con número válido abre
  `wa.me/<número>?text=` con la invitación y el enlace; vacío o
  inválido abre `wa.me/?text=` para elegir contacto con el aviso.
  El envío directo del técnico y el flujo de archivar/ver anteriores
  siguen intactos.
- Tests del teléfono 903 true / 0 false (896 de 2.5.14 + 7 nuevas de
  la serie 265); detector tests 473/0; smoke-265 VEREDICTO OK
  (clics reales: con número wa.me/525512345678 con invitación y
  enlace; sin número el chooser con el toast; el resto del flujo de
  Responsiva — pendiente, llenada, WhatsApp, correo, Excel, archivar,
  ver anteriores — sigue igual).
- AppImage 123 321 923 B, md5 `c524e48982007f6d4d6f0d19252faced`;
  .deb 97 113 268 B, md5 `94ae9e7842738d018646be10adeacfa0`;
  portable `.exe` 99 144 904 B, md5 `1c058fc1a9e26e3f0c67b740e4d87e2f`
  en ZIP 99 145 064 B, md5 `1b2122d89d1fe4f817dbd43669bf05f5`;
  app.asar md5 `32eaa9babdb27d1c4241ed7f636b8a14` en AppImage, .deb y
  portable (bundle sin cambio `f9c4918d…` dentro, `www/index.html` md5
  `db7493b921db8d49d2e60e0bf87319c7`, igual que en la APK).

## 2.5.14 — 2026-11-19

- **Vista «Responsiva»: texto de invitación, Archivar y «Ver
  responsivas anteriores».** Misma web que el teléfono 2.5.14 (bundle
  Firebase nuevo `f9c4918d…`, 506 932 B). El texto «Por favor llena
  tus datos para crear tu responsiva» aparece en la vista, en el
  mensaje de WhatsApp del enlace en blanco (antes del enlace) y en
  `responsiva.html`; cada tarjeta de «Responsivas enviadas» trae
  «📥 Archivar» (con confirmación; archivar no borra) y el botón
  «📂 Ver responsivas anteriores» muestra las archivadas con su botón
  «↩️ Restaurar». El formulario directo del técnico sigue intacto.
- Tests del teléfono 896 true / 0 false (876 de 2.5.13 + 20 nuevas de
  la serie 264); detector tests 473/0; smoke-264 VEREDICTO OK
  (texto de invitación en vista y en el wa.me del enlace en blanco;
  pendiente y llenada con Archivar; archivar con confirmación sale de
  la principal y entra en archivadas; ver anteriores muestra la
  tarjeta con «Archivada» y Restaurar; restaurar la devuelve; sin
  archivadas el mensaje vacío; WhatsApp con los 6 datos; correo con
  asunto «Responsiva: Juan Pérez López»; Excel con el nombre
  `responsiva-juan-p-rez-l-pez.xlsx`).
- AppImage 123 321 815 B, md5 `83d51d1bbe2cc9d1e400909bdbd6f0ae`;
  .deb 97 114 304 B, md5 `52107b4bc5cbe467f1ed500e34ffc8c3`;
  portable `.exe` 99 146 226 B, md5 `6e1292eefd3f16a4ecfd25897db5e902`
  en ZIP 99 140 535 B, md5 `41563e1570e5bbd970d0f20fd7c56c7b`;
  app.asar md5 `6aa7ff493320be9ea9fb1662cc684fe4` en AppImage, .deb y
  portable (bundle nuevo `f9c4918d…` dentro, `www/index.html` md5
  `e64acbbba466759205431be5f47c63b9`, igual que en la APK).

## 2.5.13 — 2026-11-19

- **Vista «Responsiva»: enviar el formulario en blanco por WhatsApp
  y lista «Responsivas enviadas» en vivo.** Misma web que el teléfono
  2.5.13 (bundle Firebase nuevo `de3d2dce…`, 506 783 B). El botón
  «📤 Enviar formulario en blanco» crea la responsiva y abre
  `wa.me/?text=` con el enlace `responsiva.html?id=…` para elegir
  contacto; la lista muestra pendientes («🔗 Copiar enlace») y
  llenadas con los 6 datos y los botones de WhatsApp, correo y
  «💾 Guardar en Excel». El formulario directo del técnico sigue
  intacto.
- Tests del teléfono 876 true / 0 false; smoke-263 VEREDICTO OK
  (envío en blanco con wa.me y el enlace; pendiente con Copiar
  enlace; llenada con los 6 datos y los 3 botones; WhatsApp con los
  6 datos; correo con asunto «Responsiva: Juan Pérez López»; Excel
  con el nombre `responsiva-juan-p-rez-l-pez.xlsx`).
- AppImage 123 322 249 B, md5 `5d0dfc7347d401ab3f6005b2e5f56cf7`;
  .deb 97 111 996 B, md5 `308d82332ce9a335b71571229b59ba44`;
  portable `.exe` 99 141 847 B, md5 `cc68d54f3d1abd7e54236581448e55e4`
  en ZIP 99 135 942 B, md5 `54e317e68a335725864fbc197be11ae8`;
  app.asar md5 `f5a9b548adeb0c77bc294ee53b7e204b` en AppImage, .deb y
  portable (bundle nuevo `de3d2dce…` dentro).

## 2.5.12 — 2026-11-19

- **Vista «Responsiva»: botón «💾 Guardar y cerrar» con borrador
  local.** Guarda los 6 campos en localStorage
  (`checklist-soporte-resp-borrador-v1`) aunque el formulario esté
  incompleto y vuelve a Inicio; al abrir Responsiva el borrador se
  restaura. Al enviar por WhatsApp el borrador se borra y el
  formulario queda vacío para la próxima; «Limpiar» también borra el
  borrador. El número de WhatsApp guardado sigue en su propia clave
  y no se toca al guardar el borrador. Misma web que el teléfono
  2.5.12 (bundle Firebase `57fa245b…` sin cambios).
- Tests del teléfono 861 true / 0 false; smoke-262 VEREDICTO OK
  (guardado a medias y restauración al reabrir; envío wa.me con el
  número normalizado con 52 y los 6 datos y la fecha; tras enviar el
  formulario queda vacío y el borrador borrado; Limpiar borra el
  borrador; el número se conserva en los tres casos).
- AppImage 123 318 014 B, md5 `672a0a9c6557cfcf91321a16a0a3aa98`;
  .deb 97 111 436 B, md5 `dc5dd024286085cd7433b3c99593c2cf`;
  portable `.exe` 99 143 033 B, md5 `6a8a50a865af2442b5e1de8d6034ca90`
  en ZIP 99 143 193 B, md5 `ae385f79eb2441413fe7375b6579a2a8`;
  app.asar md5 `b4a34621103d58c77641a72a1b181f9d` en AppImage y portable.

## 2.5.11 — 2026-11-19

- **Vista «Responsiva» en la web compartida.** Quinto botón
  «📋 Responsiva» en el selector de Inicio: formulario con Nombre
  Completo, Número de colaborador, Sucursal, Puesto, Jefe Directo y
  Área que se envía por WhatsApp al número configurado (guardado solo
  en el teléfono, en localStorage); sin número abre `wa.me/?text=`
  para elegir el contacto. El envío no guarda nada en la nube. Misma
  web que el teléfono 2.5.11 (bundle Firebase `57fa245b…` sin cambios).
- Tests del detector 473 pasaron / 0 fallaron; smoke-261 VEREDICTO OK
  (wa.me con el número normalizado con 52 y el texto con los 6 datos
  y la fecha; Limpiar conserva el número; sin número abre wa.me/?text=
  y avisa).
- Solo código, tests, smoke y docs en este cambio: los instaladores de
  escritorio 2.5.11 se construyen aparte.

## 2.5.10 — 2026-11-17

- **Compartir un equipo detectado: WhatsApp recortado hasta Impresora,
  correo completo.** El botón «📲 Compartir por WhatsApp» manda el
  texto corto (hasta «Impresora: ...»); «✉️ Compartir por correo»
  sigue mandando el texto completo con políticas, usuario sistemas y
  fecha/quién detectó. Implementado con `detShareText(d, corto)` en la
  web compartida; el panel en pantalla no cambió. Misma web que el
  teléfono 2.5.10 (bundle Firebase `57fa245b…` sin cambios).
- Tests del detector 473 pasaron / 0 fallaron; smoke-260 VEREDICTO OK
  (WhatsApp termina en Impresora, correo con Políticas).
- AppImage 123 313 662 B, md5 `b4687af2358e393c2d86d46562fb46bf`;
  .deb 97 110 312 B, md5 `154d14511a3090e3d781c259a72eb641`;
  portable `.exe` 99 140 236 B, md5 `b59701f8ee2e3f2ab529033ca277e63f`
  en ZIP 99 140 396 B, md5 `8597a02a00ddd5c9e3c3f8f56144592f`;
  app.asar md5 `6c4e9e270c042864102d7e09909d371a` en AppImage y portable.

## 2.5.9 — 2026-11-17

- **Compartir un equipo detectado por WhatsApp y por correo**: cada
  tarjeta de «Equipos detectados» (Por preparar y Mantenimientos) trae
  «📲 Compartir por WhatsApp» (`wa.me/?text=`, sin número fijo) y «✉️
  Compartir por correo» (`mailto:`, asunto «Equipo detectado:
  \<hostname o modelo\>»). El texto reúne las características
  detectadas (hardware, redes, AnyDesk, versiones, políticas,
  impresora, fecha y quién detectó); los campos vacíos se omiten.
  Compartir no marca el equipo como usado ni llama a la nube.
- En escritorio el wa.me lo abre el navegador del sistema: `main.js`
  ya intercepta `window.open` a http(s) con `setWindowOpenHandler`
  (el wrapper de `window.open` del preload corre en su mundo aislado y
  no afecta a la página; el mecanismo real es el handler de `main.js`).
- Misma web que el teléfono 2.5.9 (bundle Firebase `57fa245b…` sin
  cambios).
- Tests del detector 473 pasaron / 0 fallaron; smoke-259 VEREDICTO OK.
- AppImage 123 314 065 B, md5 `e0077f2fb7afc3ed199312b749efbc9f`;
  .deb 97 110 760 B, md5 `40b3d87107c169deaf1427c5d777f477`;
  portable `.exe` 99 125 738 B, md5 `0110d6f474ee16059b67b8ea1f2eb701`
  en ZIP 99 125 896 B, md5 `c8128ac383740027937a5d3e0dfc732c`;
  app.asar md5 `e5125ec60296a3fa413fced8de277533` (igual en AppImage y
  portable).

## 2.5.8 — 2026-11-17

- **Actualizaciones de Windows**: nuevo botón en Por preparar (solo
  escritorio). IPC nuevo en `preload.js` / `main.js`:
  `buscarActualizaciones` (WUA `CreateUpdateSearcher`, sin
  elevación, timeout 15 min) e `instalarActualizaciones` (WUA
  `CreateUpdateInstaller` + `Install()`, conteo por `ResultCode 2`,
  timeout 120 min; con elevación directo, sin ella un `.ps1`
  temporal con UAC cuya salida se captura por archivo temporal y se
  borra al terminar). `runPowerShellLong` (timeout configurable) y
  `runElevatedPsFileOutput` nuevos en `detect.js`. La app nunca
  reinicia sola: solo avisa si `RebootRequired`.
- Misma web que el teléfono 2.5.8 (bundle Firebase `57fa245b…` sin
  cambios).
- Tests del detector 473 pasaron / 0 fallaron; smoke-258 VEREDICTO OK.
- AppImage 123 314 078 B, md5 `ceadd3e11d62b1a717832955d2cd2612`;
  .deb 97 109 416 B, md5 `d5c218ac730cc80ade849fc0e62bc0d1`;
  portable `.exe` 99 128 241 B, md5
  `3100de41b83d34263d052ded99e06de0`, en ZIP
  (`Checklist de Soporte 2.5.8.zip`, 99 128 399 B, md5
  `b6233fe3314f093c3fd768f5ed5f9b6b`). `app.asar` md5
  `79b4ce0a1b7d0cac5764a013e96a2158` (igual en AppImage y portable).

## 2.5.7 — 2026-11-17

- **Contraseña del usuario local Windows «sistemas»**: nuevo botón en
  Por preparar (solo escritorio). IPC nuevo en `preload.js` /
  `main.js`: `verificarPasswordSistemas` (PowerShell
  `ValidateCredentials`) y `cambiarPasswordSistemas`
  (`Set-LocalUser`; con elevación directo, sin ella un `.ps1`
  temporal con UAC que se borra al terminar). Escape PowerShell de
  comillas simples (se duplican) en usuario y contraseñas; la
  contraseña nunca se imprime en stdout/stderr/logs.
- Misma web que el teléfono 2.5.7 (`index.html` md5
  `470df09b8cbb8d0eda96a7bffaf5862b`, bundle Firebase `57fa245b…`).
- Tests del detector 440 pasaron / 0 fallaron; smoke-257 VEREDICTO OK.
- AppImage 123 309 644 B, md5 `a739797c5861e9a6e7cdc02acd69e563`;
  .deb 97 103 784 B, md5 `dd7d7d5ac110522a91fb591feb2f4688`;
  portable `.exe` 99 127 084 B, md5
  `16e409dca0f5000bb7a60d603d4ae717`, en ZIP
  (`Checklist de Soporte 2.5.7.zip`, 99 127 242 B, md5
  `91784c2b59273361add7b8a95eb071f3`). `app.asar` md5
  `c5dcbca71d20a6ed689e801db24eda6d` (igual en AppImage y portable).

## 2.5.6 — 2026-11-17

- Misma web que el teléfono 2.5.6 (`index.html` md5
  `d8ee4bc00e5e4ae547c5420161950e34`, bundle Firebase `57fa245b…`).
  El PDF de mantenimiento quedó en 1 página carta, sin datos
  duplicados y sin hora en la conformidad.
- AppImage 123 301 227 B, md5 `7b929edecf4a3667ac2a73ca57d0a6cc`;
  .deb 97 100 832 B, md5 `f72b23bddf4727fec55044074b60298d`;
  portable `.exe` 99 121 814 B, md5
  `62287f8a2310832a2172f523c3e3731c`, en ZIP
  (`Checklist de Soporte 2.5.6.zip`, md5
  `68690cdd274123fa678cc5077ce3a7c9`). `app.asar` md5
  `1696fa00ac6d6f38cfab925ad808a001` (igual en AppImage y portable).

## 2.5.5 — 2026-11-17

- **Detector: políticas desde gpedit.msc**: lee `Registry.pol`
  (binario PReg, Machine + User) para inactividad y salvapantallas, y
  `secedit /export` para cuentas (con fallback a `net accounts` si
  secedit falla; necesita admin). Cada valor lleva su fuente.
- AppImage 123 301 548 B, md5 `21ff7e6c1d643d54475a2c6bf977c040`;
  .deb 97 100 568 B, md5 `3a037abd79070b499d8d2c8ade5793ab`;
  portable `.exe` 99 122 080 B, md5
  `82319e781eb145999aa8bf3645abc705`. `app.asar` md5
  `0aa5c03c58ffe8456d3b745cb65ae236`.
- El portable de Windows se entrega también en ZIP (preferencia de
  Gerardo desde esta versión).

## 2.5.4 — 2026-11-17

- **Lección del bundle**: la primera compilación de escritorio de
  2.5.4 llevó el bundle Firebase viejo (sin `setMantBloqueado`) y se
  tuvo que reconstruir. Orden correcto desde entonces: parchear
  `firebase.js` → `pnpm build:cloud` (esbuild) → `npx cap sync` →
  compilar; verificar siempre el md5 del bundle en APK y escritorio.
- AppImage 123 297 676 B, md5 `7091d3b943352c99d6f956e21aa89920`;
  .deb 97 095 432 B, md5 `71b27f172912855c6b6682935020a1bf`;
  portable `.exe` 99 117 405 B, md5
  `63f73eaff7769c479b62640a649ec78a`. `app.asar` md5
  `f303ebc08eff88d084b338aca62da686` (bundle `57fa245b…` dentro).

## 2.5.3 — 2026-11-16

- **Primer portable `.exe` único de Windows** (99 113 373 B, md5
  `567e8ab7a0859f8161a458d94b082c4a`): `electron-builder --win
  portable` genera un solo .exe autoextraíble (NSIS SFX con un 7z
  dentro); no necesita Wine ni makensis, a diferencia del instalador
  NSIS, que sigue roto. Al abrirlo se descomprime a una carpeta
  temporal y corre; la primera vez tarda más.
- AppImage 123 293 462 B, md5 `2187a33dc09d4e81443cb18fa2c5d8a6`;
  .deb 97 090 744 B, md5 `d4c05aa780e2913cf394c39be60755ae`;
  ZIP Windows md5 `511647e16c0a0f3c4ad81b810fcbc586` (77 entradas,
  exe 210 165 248 B). `app.asar` md5
  `570a2a39c2e6c2d15f6ed1a1e2e05b70` (igual en Linux y Windows).
- Pendiente de probar: correr el portable en una PC real con Windows.

## 2.5.2 — 2026-11-16

- Botón **«Detectar equipo» en Mantenimientos** (solo escritorio):
  abre solo el panel de equipos detectados; el botón por equipo pasa a
  «Dar mantenimiento a este equipo» y abre el formulario prellenado.
- AppImage 123 293 358 B, md5 `4624f291982ccef8293dbd39033846ad`;
  .deb 97 090 676 B, md5 `c5097462d25f21caf9d57c43bbe3ede4`;
  ZIP Windows 143 165 338 B, md5
  `73df35ee07a63ed0e2a4e7da7f313df9`. `app.asar` md5
  `777082583d85ff5bede1e73f5d8a096b`.

## 2.5.1 — 2026-11-16

- 13 cambios de Mantenimientos en la web (empresa, tipos por defecto,
  diagonales, título+año, firmas en Liberación, admin borra órdenes,
  botón Cerrar en `firma.html`, conformidad al final a la derecha).
- AppImage 123 293 419 B; .deb 97 090 488 B, md5
  `abc37938b751b9e871ad1ee326309e56`; ZIP Windows 143 164 657 B,
  md5 `65123479326ed3d7a65408d40349bb5e`. `app.asar` md5
  `42d4c414e01784e34a932fa7c8987eb8`.
- El «Checklist de Soporte Setup 2.5.1.exe» de 242 KB es el instalador
  NSIS ROTO: nunca compartirlo ni ejecutarlo.

## 2.5.0 — 2026-11-16

- **Mantenimientos Preventivos** en escritorio: el detector reporta
  políticas (`net accounts` + registro), si existe la cuenta/perfil
  Windows «sistemas» y el primer nombre real de impresora.
- AppImage 123 289 414 B, md5 `9d5aed6095c3e87536003a92acbb90db`;
  .deb 97 087 372 B, md5 `daadd05eae389fe7e4575eab4762b3af`;
  ZIP Windows 143 161 170 B, md5
  `d31f8a070377a7ee40e1ca3ee0ba7956` (exe 210 165 248 B).
  `app.asar` md5 `1116e84df55d2b0bd2d01222479675d2`.
- Reglas de Firestore para `mantenimientos` + `config/folios`
  publicadas; `firma.html` desplegado en Hosting.

## 2.4.0 — 2026-11-15

- **Cero diálogos nativos** en toda la app (71 alert → toast, 11
  confirm → modal, 1 prompt → modal); el bug del teclado que moría
  tras «Usar este equipo» se ataca con esto. Línea de diagnóstico de
  foco en Acerca de.
- AppImage 123 264 440 B, md5 `7ae3b2c375e7d5ee7200032db093c2d6`;
  .deb 97 079 904 B, md5 `0e4184e1bd718887053108180d55f6bb`;
  ZIP Windows 143 139 468 B, md5
  `db631a1a313ae63eb93e2a4c68cff603`.
- Pendiente: la prueba de aceptación en una PC real.

## 2.3.9 — 2026-11-15

- Botón «💾 Guardar avance» en las tarjetas propias.
- AppImage md5 `3099a67f04dea5f704b916c8a13a7cf6`; .deb md5
  `a561c3491e75e8bad4ecc3c186bb65a2`; ZIP Windows 143 138 629 B,
  md5 `80b366d0ce64e474a7f7bf28d553d783`.

## 2.3.8 — 2026-11-15

- Detector: Windows 11 por número de build, RAM por módulos
  instalados (`memLayout`), ambas instancias de ESET (Endpoint +
  Management Agent, versión en `versiones.esetAgent`).
- AppImage 123 260 730 B, md5 `d10c806195572b50da43c1ee8c7a365b`;
  .deb 97 068 464 B, md5 `e8552df2127d9dc3da85ed7bbba95422`;
  ZIP Windows 143 138 764 B, md5
  `1e27182465e5fb4ab353c1ae5c961b59`.

## 2.3.7 — 2026-11-14

- Permisos por analista (equipos propios vs. ajenos de solo lectura);
  pestañas Nuevo / Reasignado / Devuelto.

## 2.3.6 — 2026-11-14

- Detector: nombre del SO endurecido, redes con IP por adaptador.
  N/A y quitar por punto; Compartir avance y No listo; entrega con
  < 100 % con panel de Reabrir.

## 2.3.5 — 2026-11-14

- Atajos de escritorio rehechos (registro User Shell Folders, glob
  `OneDrive*`, Escritorio público, Menú Inicio; exclusión `/print/i`).

## 2.3.4 — 2026-11-14

- RAM en GiB corregida; resolver de nombre del SO de Windows.

## 2.3.3 — 2026-11-14

- `machineId` como id del documento en `detectados`; cada detección
  pone `usado=false`; bloqueo por máquina; versión del Agente ESET.

## 2.3.2 — 2026-11-14

- Detector corregido (Invgate, Adobe Acrobat, Alfaweb, atajos hcweb
  y gabinete; versiones de SO/antivirus/Chrome; hardware, IP y
  AnyDesk). **El .exe de escritorio pide login cada vez que se abre**,
  sin sesión recordada ni huella en escritorio.

## 2.3.1 — 2026-11-13

- El detector llena el checklist (`detectChecks()`).

## 2.3.0 — 2026-11-13

- Primera versión de escritorio con detector: lee las características
  reales del equipo (hardware, SO, software, red, AnyDesk) y las manda
  a la nube (colección `detectados`); el teléfono muestra el panel
  «Equipos detectados».
- Windows entregado como ZIP (77 entradas, exe 210 MB). El instalador
  NSIS no funciona (Wine no corre el stub); Mac y iPhone pendientes
  porque necesitan una Mac.
- **Bloqueador resuelto**: electron-builder 26 descarga siempre
  `SHASUMS256.txt` para validar el zip de Electron aunque esté en
  caché, y esa descarga muere por el proxy del sandbox. Con
  `"electronDownload": {"isVerifyChecksum": false}` en `package.json`
  el build no descarga nada (Electron, appimagetool y fpm ya están en
  caché). No quitar esa línea.
