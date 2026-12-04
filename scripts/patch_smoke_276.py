# Parche smoke 2.5.26: scripts/smoke-275-solucionar.js ->
# scripts/smoke-276-solucionar.js. Lo nuevo en 2.5.26: la revisión
# EN VIVO del chat (bucle decidir -> revisar -> leer -> seguir):
# mock IPC desktop-revisar-en-vivo (procesosTop chrome 68% ->
# procesoDetalle -> disco), verificación del progreso visible, del
# resumen "Revisión en vivo terminada (3 lectura(s)", del botón
# cerrarProceso chrome y del refresco a pedido (botón Revisa ahora
# mismo re-diagnostica sin repetir las revisiones ya hechas).
# Uso: python3 scripts/patch_smoke_276.py (corre desde scripts/)
import os
import shutil

BASE = '/home/hatch/workspace/android/checklist-desktop'
SCRIPTS = os.path.join(BASE, 'scripts')
SRC = os.path.join(SCRIPTS, 'smoke-275-solucionar.js')
P = os.path.join(SCRIPTS, 'smoke-276-solucionar.js')

shutil.copyfile(SRC, P)
s = open(P, encoding='utf-8').read()


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, 'NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    s = s.replace(old, new)


def repall(old, new):
    global s
    s = s.replace(old, new)


# --- Cabecera y nombres 275 -> 276.
rep("// Smoke test 2.5.25 — chat \"Solucionar problemas\" mejorado (275).",
    "// Smoke test 2.5.26 — chat \"Solucionar problemas\" con revisión EN VIVO (276).")
rep("""// Lo nuevo en 2.5.25: 3 sugerencias más (Sin internet, Sin sonido,
// Pantalla azul), 6 áreas nuevas en el diagnóstico de escritorio
// (internet, sonido, pantallaAzul, inicioLento, virus, pantallaNegra)
// y la escalera que nunca repite un arreglo ya intentado en la
// conversación ("sigue igual" ofrece el siguiente paso, no el mismo).""",
    """// Lo nuevo en 2.5.26: revisión EN VIVO estilo Claude Code. Tras el
// diagnóstico, el chat sigue revisando solo lo que hace falta (CPU
// 92% -> procesos top -> detalle del proceso -> disco), muestra el
// progreso ("Revisando los procesos que más consumen…"), resume con
// valores actuales y ofrece cerrar el proceso culpable. El usuario
// puede refrescar a pedido con "Revisa ahora mismo". La IA no se
// ejerce aquí (sin clave en el humo): decide el decisor por reglas.
// La lista de revisiones es fija y de solo lectura; un id fuera de
// ella se rechaza sin ejecutar nada.""")
repall('SMOKE275', 'SMOKE276')
repall('SMOKE-275', 'SMOKE-276')
repall('smoke275', 'smoke276')
repall('2.5.25', '2.5.26')
repall('2.5.24', '2.5.25')
rep("const EXPECTED_WWW_MD5 = '881d2a60c4b9fec0220876931e5f184f';",
    "const EXPECTED_WWW_MD5 = '6a80d983f3455da4ba8c1347f03e892d';")

# --- Mock IPC de revisiones en vivo (tras el mock de solucionar).
rep("""  ipcMain.handle('desktop-abrir-ubicacion', async (event, ruta) => {
    abrir275.push(String(ruta));
    return true;
  });""",
    """  ipcMain.handle('desktop-abrir-ubicacion', async (event, ruta) => {
    abrir275.push(String(ruta));
    return true;
  });
  // (276) Revisiones en vivo simuladas: nunca tocan una PC real.
  const vivo276 = [];
  ipcMain.handle('desktop-revisar-en-vivo', async (event, checkId, params) => {
    vivo276.push({ check: checkId, params });
    if (checkId === 'procesosTop') return { ok: true, check: checkId, datos: { procesos: [{ nombre: 'chrome', cpuPct: 68, memMB: 512 }, { nombre: 'Teams', cpuPct: 12, memMB: 300 }] }, texto: 'El proceso que más CPU usa es chrome (68%).' };
    if (checkId === 'procesoDetalle') return { ok: true, check: checkId, datos: { nombre: 'chrome', pid: 1234, cpuSeg: 42.5, memMB: 512, iniciado: '2026-12-04 08:00', corriendo: true }, texto: 'chrome (PID 1234): 512 MB de memoria, 42.5 s de CPU, iniciado 2026-12-04 08:00.' };
    if (checkId === 'disco') return { ok: true, check: checkId, datos: { discos: [{ letra: 'C', usadoGB: 253, libreGB: 3, totalGB: 256 }] }, texto: 'Disco C: 3 GB libres de 256 GB.' };
    if (checkId === 'servicios') return { ok: true, check: checkId, datos: { servicios: [{ nombre: 'Spooler', estado: 'Stopped' }] }, texto: 'Servicios detenidos: Spooler.' };
    if (checkId === 'red') return { ok: true, check: checkId, datos: NET275, texto: 'Adaptador conectado: Wi-Fi. No llega a internet.' };
    if (checkId === 'metricas') return { ok: true, check: checkId, datos: LENTA275, texto: 'Ahora mismo: CPU al 92%, RAM al 91%, disco libre 3 GB.' };
    if (checkId === 'eventosError') return { ok: true, check: checkId, datos: { eventos: [{ fecha: '2026-12-03 10:15', origen: 'BugCheck', id: '1001' }] }, texto: 'Errores recientes (1): 2026-12-03 10:15 BugCheck (id 1001).' };
    if (checkId === 'colaImpresion') return { ok: true, check: checkId, datos: { colaCorriendo: true, impresoras: [], trabajosAtorados: 0 }, texto: 'Cola de impresión: corriendo.' };
    if (checkId === 'inicio') return { ok: true, check: checkId, datos: { arranqueSeg: 150, inicio: LENTA275.inicio }, texto: '6 programa(s) se inician con Windows.' };
    return { ok: false, error: 'Revisión no permitida.' };
  });""")

# --- Paso 1: window.Desktop.revisarEnVivo existe.
rep("""      hasAbrir: !!(window.Desktop && window.Desktop.abrirUbicacion),""",
    """      hasAbrir: !!(window.Desktop && window.Desktop.abrirUbicacion),
      hasVivo: !!(window.Desktop && window.Desktop.revisarEnVivo),""")
rep("""  const selectorOk = !ready.inicioHidden && ready.versionText === true && ready.sinVieja === true &&
    ready.hasDesktop === true && ready.hasDiag === true && ready.hasFix === true && ready.hasAbrir === true &&
    ready.inicioText.indexOf('Solucionar problemas') !== -1;""",
    """  const selectorOk = !ready.inicioHidden && ready.versionText === true && ready.sinVieja === true &&
    ready.hasDesktop === true && ready.hasDiag === true && ready.hasFix === true && ready.hasAbrir === true && ready.hasVivo === true &&
    ready.inicioText.indexOf('Solucionar problemas') !== -1;""")

# --- Paso 7a: más espera (el bucle en vivo suma 3 rondas IPC) y
# verificación del bucle + refresco a pedido, antes de "sigue igual".
rep("""  const sugLenta = await mouseClick(win, '[data-sol-sug="lenta"]');
  await sleep(1200);
  const trasLenta = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);""",
    """  const sugLenta = await mouseClick(win, '[data-sol-sug="lenta"]');
  await sleep(2500);
  const trasLenta = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);""")
rep("""  const lentaOk = sugLenta.clicked === true && diag275.length === 5 && diag275[4].area === 'lenta' &&
    trasLenta.chat.indexOf('Revisión de PC lenta terminada:') !== -1 &&
    trasLenta.chat.indexOf('CPU al 92%') !== -1 &&
    trasLenta.html.indexOf('data-sol-fix="limpiarTemp"') !== -1;""",
    """  const lentaOk = sugLenta.clicked === true && diag275.length === 5 && diag275[4].area === 'lenta' &&
    trasLenta.chat.indexOf('Revisión de PC lenta terminada:') !== -1 &&
    trasLenta.chat.indexOf('CPU al 92%') !== -1 &&
    trasLenta.html.indexOf('data-sol-fix="limpiarTemp"') !== -1;
  // 7a2. (276) Bucle en vivo: CPU 92% -> procesosTop -> detalle del
  // proceso chrome -> disco; progreso visible, resumen con 3 lecturas
  // y botón para cerrar el proceso culpable.
  log('7a2-bucle-en-vivo', { trasLenta, vivo276 });
  const vivoOk = vivo276.length === 7 &&
    vivo276[0].check === 'red' && vivo276[1].check === 'red' && vivo276[2].check === 'servicios' && vivo276[3].check === 'eventosError' &&
    vivo276[4].check === 'procesosTop' && vivo276[5].check === 'procesoDetalle' && vivo276[5].params && vivo276[5].params.param === 'chrome' && vivo276[6].check === 'disco' &&
    trasLenta.chat.indexOf('El proceso que más CPU usa es chrome (68%)') !== -1 &&
    trasLenta.chat.indexOf('Revisión en vivo terminada (3 lectura(s)') !== -1 &&
    trasLenta.html.indexOf('data-sol-fix="cerrarProceso"') !== -1 &&
    trasLenta.html.indexOf('data-sol-param="chrome"') !== -1;
  // 7a3. (276) Refresco a pedido: el botón re-diagnostica con valores
  // actuales sin repetir las revisiones en vivo ya hechas.
  const diagAntesRefresco = diag275.length;
  const vivoAntesRefresco = vivo276.length;
  const clickRefresco = await mouseClick(win, '#btnSolRefrescar');
  await sleep(1500);
  const trasRefresco = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('7a3-refresco', { clickRefresco, trasRefresco, diag275, vivo276 });
  const refrescoOk = clickRefresco.clicked === true && diag275.length === diagAntesRefresco + 1 &&
    diag275[diag275.length - 1].area === 'lenta' && vivo276.length === vivoAntesRefresco &&
    trasRefresco.chat.indexOf('CPU al 92%') !== -1;""")

# --- Veredicto: incluir vivoOk y refrescoOk.
rep("""  const ok = selectorOk && splashOk && vistaSolOk && netOk && clasificaOk && sonOk && fixSonOk &&
    azulOk && lentaOk && tempOk && esc1Ok && oneOk && esc2Ok && quedoOk && telOk && splashTelOk &&""",
    """  const ok = selectorOk && splashOk && vistaSolOk && netOk && clasificaOk && sonOk && fixSonOk &&
    azulOk && lentaOk && vivoOk && refrescoOk && tempOk && esc1Ok && oneOk && esc2Ok && quedoOk && telOk && splashTelOk &&""")

# --- Paso 6: el último mensaje ya no es el diagnóstico (el bucle en
# vivo añade sus lecturas y su resumen después): se lee todo el chat.
rep("""  const sugAzu = await mouseClick(win, '[data-sol-sug="pantallaAzul"]');
  await sleep(1200);
  const trasAzu = await ultimoBot(win);
  log('6-sugerencia-pantalla-azul', { nueva3, sugAzu, trasAzu, diag275 });
  const azulOk = sugAzu.clicked === true && diag275.length === 4 && diag275[3].area === 'pantallaAzul' &&
    trasAzu && trasAzu.txt.indexOf('Revisión de Pantalla azul / reinicios terminada:') !== -1 &&
    trasAzu.txt.indexOf('0x0000001a') !== -1 &&
    trasAzu.txt.indexOf('minidump') !== -1 &&
    trasAzu.txt.indexOf('mdsched') !== -1 &&
    trasAzu.html.indexOf('data-sol-fix=') === -1;""",
    """  const sugAzu = await mouseClick(win, '[data-sol-sug="pantallaAzul"]');
  await sleep(1200);
  const trasAzu = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);
  log('6-sugerencia-pantalla-azul', { nueva3, sugAzu, trasAzu, diag275 });
  const azulOk = sugAzu.clicked === true && diag275.length === 4 && diag275[3].area === 'pantallaAzul' &&
    trasAzu.chat.indexOf('Revisión de Pantalla azul / reinicios terminada:') !== -1 &&
    trasAzu.chat.indexOf('0x0000001a') !== -1 &&
    trasAzu.chat.indexOf('minidump') !== -1 &&
    trasAzu.chat.indexOf('mdsched') !== -1 &&
    trasAzu.chat.indexOf('Errores recientes (1)') !== -1 &&
    trasAzu.chat.indexOf('Revisión en vivo terminada (1 lectura(s)') !== -1 &&
    trasAzu.html.indexOf('data-sol-fix=') === -1;""")

open(P, 'w', encoding='utf-8').write(s)
print('OK smoke 2.5.26')
