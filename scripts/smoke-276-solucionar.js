// Smoke test 2.5.26 — chat "Solucionar problemas" con revisión EN VIVO (276).
// Lo nuevo en 2.5.26: revisión EN VIVO estilo Claude Code. Tras el
// diagnóstico, el chat sigue revisando solo lo que hace falta (CPU
// 92% -> procesos top -> detalle del proceso -> disco), muestra el
// progreso ("Revisando los procesos que más consumen…"), resume con
// valores actuales y ofrece cerrar el proceso culpable. El usuario
// puede refrescar a pedido con "Revisa ahora mismo". La IA no se
// ejerce aquí (sin clave en el humo): decide el decisor por reglas.
// La lista de revisiones es fija y de solo lectura; un id fuera de
// ella se rechaza sin ejecutar nada.
// Desktop simulado por IPC en el proceso main de este humo (nunca se
// toca una PC real); la segunda ventana carga el mismo www SIN
// preload, como un teléfono: el chat guía con pasos manuales.
// Corre con el Electron de node_modules:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-275-solucionar.js
// El www es el ./www del proyecto (copiado con node scripts/copy-www.js
// desde ../checklist-cloud/www, md5 verificado). firebase-config.js se
// sustituye por placeholder (modo local sin nube): el login real con
// Firebase NO se ejerce aquí; los botones se pulsan con clics reales y
// las aperturas externas / mailto solo se capturan.
// Logs y capturas en docs/smoke276-*.
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = process.env.SMOKE276_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE276_TMP || '/home/hatch/workspace/tmp/smoke276/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE276_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = '6a80d983f3455da4ba8c1347f03e892d';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-276] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-276] captura ' + p);
  return p;
}
async function js(win, fnString) {
  return win.webContents.executeJavaScript('(' + fnString + ')()', true);
}
async function scrollIntoView(win, selector) {
  return js(win, `function(){var el=document.querySelector('${selector}');
    if(!el) return null; el.scrollIntoView({block:'center'}); window.scrollTo(0, window.scrollY);
    var b=el.getBoundingClientRect();
    return {x: Math.round(b.left+b.width/2), y: Math.round(b.top+b.height/2), w: Math.round(b.width), h: Math.round(b.height),
      inViewport: b.top>=0 && b.bottom<=window.innerHeight && b.left>=0 && b.right<=window.innerWidth};}`);
}
async function mouseClick(win, selector) {
  const vis = await scrollIntoView(win, selector);
  if (!vis || !vis.w || !vis.h || !vis.inViewport) return { clicked: false, reason: 'sin rect/fuera de viewport', vis };
  win.webContents.sendInputEvent({ type: 'mouseDown', x: vis.x, y: vis.y, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: vis.x, y: vis.y, button: 'left', clickCount: 1 });
  await sleep(250);
  return { clicked: true, rect: vis };
}
// Clic real en el botón de arreglo del ÚLTIMO mensaje del bot
// (el chat acumula mensajes: un selector global agarraría el botón
// del diagnóstico viejo, no el de la escalera).
async function mouseClickLastFix(win, fixId, param) {
  const sel = '[data-sol-fix="' + fixId + '"]' + (param ? '[data-sol-param="' + param + '"]' : '');
  const pos = await js(win, `function(){var ms=document.querySelectorAll('#solChatBox .msg.bot');
    var m=ms[ms.length-1]; if(!m) return null;
    var b=m.querySelector('${sel}'); if(!b) return null;
    b.scrollIntoView({block:'center'});
    var r=b.getBoundingClientRect();
    return {x: Math.round(r.left+r.width/2), y: Math.round(r.top+r.height/2), w: Math.round(r.width), h: Math.round(r.height),
      inViewport: r.top>=0 && r.bottom<=window.innerHeight && r.left>=0 && r.right<=window.innerWidth};}`);
  if (!pos || !pos.w || !pos.h || !pos.inViewport) return { clicked: false, reason: 'sin boton en ultimo mensaje', pos };
  win.webContents.sendInputEvent({ type: 'mouseDown', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
  await sleep(250);
  return { clicked: true, rect: pos };
}
async function ultimoBot(win) {
  return js(win, `function(){var ms=document.querySelectorAll('#solChatBox .msg.bot');
    var m=ms[ms.length-1]; if(!m) return null;
    return {txt: m.innerText||'', html: m.innerHTML||''};}`);
}
async function escribirYEnviar(win, texto) {
  await js(win, `function(){document.getElementById('solChatInput').value=${JSON.stringify(texto)}; return true;}`);
  const send = await mouseClick(win, '#btnSolChatSend');
  await sleep(1200);
  return send;
}
// El splash cubre toda la pantalla (z-index 50) hasta que la app
// decide qué mostrar: los clics reales se los traga él si se pulsa
// antes de que se quite (lección 274). Se espera a que desaparezca
// o quede con .hide (opacity 0, pointer-events none).
async function esperarSplash(win) {
  for (let i = 0; i < 20; i++) {
    const listo = await js(win, `function(){var s=document.getElementById('splash');
      return !s || s.classList.contains('hide');}`);
    if (listo) return true;
    await sleep(500);
  }
  return false;
}

// Datos simulados del diagnóstico (los mismos de los tests node 275).
const LENTA275 = { cpuPct: 92, ramPct: 91, discoLibreGB: 3, discoTotalGB: 256, tempMB: 2400, inicio: [{ nombre: 'OneDrive', habilitado: true }, { nombre: 'Teams', habilitado: true }, { nombre: 'Spotify', habilitado: true }, { nombre: 'Zoom', habilitado: true }, { nombre: 'Adobe', habilitado: true }, { nombre: 'Chrome', habilitado: true }] };
const NET275 = { adaptadores: [{ nombre: 'Wi-Fi', estado: 'Up', conectado: true }], puertaEnlace: '192.168.1.1', pingPuerta: true, pingInternet: false, dnsOk: false };
const SON275 = { dispositivos: [{ nombre: 'Altavoces (Realtek Audio)', estado: 'OK', predeterminado: true }], servicioAudio: 'Stopped', silenciado: false, volumen: 50 };
const AZUL275 = { eventos: [{ fecha: '2026-12-03', codigo: '0x0000001a' }, { fecha: '2026-12-01', codigo: '0x0000003b' }], minidumps: 2 };

async function main() {
  // 0. www del ./www del proyecto (copiado con copy-www.js): md5 verificado.
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  log('0-www-origen', { src: 'proyecto-www', md5: idxMd5, esperado: EXPECTED_WWW_MD5, coincide: idxMd5 === EXPECTED_WWW_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.26: ' + idxMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.26\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const preloadPath = path.join(ROOT, 'preload.js');
  log('0-preload', { preloadPath });

  // IPC simulado (proceso main del smoke): diagnóstico y arreglos
  // NUNCA tocan una PC real; solo se registran las llamadas.
  const diag275 = [];
  const fix275 = [];
  const abrir275 = [];
  const opened275 = [];
  const mailto275 = [];
  ipcMain.handle('desktop-get-machine-id', async () => 'SERIE-SMOKE-276');
  ipcMain.handle('desktop-diagnosticar-problemas', async (event, area, params) => {
    diag275.push({ area, params });
    if (area === 'lenta') return { ok: true, datos: LENTA275 };
    if (area === 'internet') return { ok: true, datos: NET275 };
    if (area === 'sonido') return { ok: true, datos: SON275 };
    if (area === 'pantallaAzul') return { ok: true, datos: AZUL275 };
    return { ok: true, datos: {} };
  });
  ipcMain.handle('desktop-solucionar-problemas', async (event, area, accion, params) => {
    fix275.push({ area, accion, params });
    return { ok: true, mensaje: 'Arreglo simulado terminado.', detalle: 'Smoke 275: no se tocó nada real.' };
  });
  ipcMain.handle('desktop-abrir-ubicacion', async (event, ruta) => {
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
  });
  ipcMain.handle('desktop-open-external', async (event, url) => { opened275.push(String(url)); return true; });

  const win = new BrowserWindow({
    width: 1200, height: 800, title: 'Checklist de Soporte',
    webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) opened275.push(String(url));
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (String(url).startsWith('mailto:')) { event.preventDefault(); mailto275.push(String(url)); }
  });
  const consoleErrs = [];
  win.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrs.push(msg);
  });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  win.focus();

  // 1. Arranque en modo local: selector de sección al abrir, versión
  // 2.5.26 y la tarjeta nueva de Solucionar problemas.
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      inicioHidden: document.getElementById('viewInicio').hidden,
      inicioText: (document.getElementById('viewInicio').innerText||''),
      versionText: (document.body.textContent||'').indexOf('2.5.26')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.25')===-1,
      hasDesktop: !!window.Desktop,
      hasDiag: !!(window.Desktop && window.Desktop.diagnosticarProblemas),
      hasFix: !!(window.Desktop && window.Desktop.solucionarProblemas),
      hasAbrir: !!(window.Desktop && window.Desktop.abrirUbicacion),
      hasVivo: !!(window.Desktop && window.Desktop.revisarEnVivo),
      splashInDom: !!document.getElementById('splash')};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot-selector', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const selectorOk = !ready.inicioHidden && ready.versionText === true && ready.sinVieja === true &&
    ready.hasDesktop === true && ready.hasDiag === true && ready.hasFix === true && ready.hasAbrir === true && ready.hasVivo === true &&
    ready.inicioText.indexOf('Solucionar problemas') !== -1;
  const splashOk = await esperarSplash(win);
  log('1b-splash-quitado', { splashOk });
  await sleep(1500);
  await shot(win, 'smoke276-inicio.png');

  // 2. Abrir el chat: saludo + las 6 sugerencias (3 viejas + 3 nuevas).
  const goSol = await mouseClick(win, '#btnGoSolucionar');
  await sleep(500);
  const vistaSol = await js(win, `function(){return {
    solHidden: document.getElementById('viewSolucionar').hidden,
    inicioHidden: document.getElementById('viewInicio').hidden,
    chat: (document.getElementById('solChatBox').innerText||''),
    sug: (document.getElementById('solSugRow').innerText||'')};}`);
  log('2-vista-chat', { goSol, vistaSol });
  const vistaSolOk = goSol.clicked === true && vistaSol.solHidden === false && vistaSol.inicioHidden === true &&
    vistaSol.chat.indexOf('Hola') !== -1 &&
    vistaSol.sug.indexOf('Mi PC está lenta') !== -1 &&
    vistaSol.sug.indexOf('No funciona la impresora') !== -1 &&
    vistaSol.sug.indexOf('No abre un programa') !== -1 &&
    vistaSol.sug.indexOf('Sin internet') !== -1 &&
    vistaSol.sug.indexOf('Sin sonido') !== -1 &&
    vistaSol.sug.indexOf('Pantalla azul') !== -1;

  // 3. Sugerencia nueva "Sin internet": diagnóstico simulado sin IP
  // y con DNS fallando; el chat ofrece renovar IP y limpiar DNS.
  const sugNet = await mouseClick(win, '[data-sol-sug="internet"]');
  await sleep(1200);
  const trasNet = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);
  log('3-sugerencia-internet', { sugNet, trasNet, diag275 });
  const netOk = sugNet.clicked === true && diag275.length === 1 && diag275[0].area === 'internet' &&
    trasNet.chat.indexOf('Revisión de Sin internet terminada:') !== -1 &&
    trasNet.chat.indexOf('no tiene dirección IP') !== -1 &&
    trasNet.chat.indexOf('El DNS no resuelve') !== -1 &&
    trasNet.html.indexOf('data-sol-fix="renovarIp"') !== -1 &&
    trasNet.html.indexOf('data-sol-fix="limpiarDns"') !== -1;

  // 4. Clasificación de texto nuevo: escribir "no tengo internet"
  // (sin sugerencia) clasifica a internet y vuelve a diagnosticar.
  const nueva1 = await mouseClick(win, '#btnSolNueva');
  await sleep(400);
  const sendNet = await escribirYEnviar(win, 'no tengo internet');
  const trasTxtNet = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('4-clasifica-texto-internet', { nueva1, sendNet, trasTxtNet, diag275 });
  const clasificaOk = nueva1.clicked === true && sendNet.clicked === true &&
    diag275.length === 2 && diag275[1].area === 'internet' &&
    trasTxtNet.chat.indexOf('Revisión de Sin internet terminada:') !== -1;

  // 5. Sugerencia nueva "Sin sonido": servicio de audio detenido;
  // el arreglo reiniciarAudio pide confirmación y se ejecuta.
  const nueva2 = await mouseClick(win, '#btnSolNueva');
  await sleep(400);
  const sugSon = await mouseClick(win, '[data-sol-sug="sonido"]');
  await sleep(1200);
  const trasSon = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);
  log('5a-sugerencia-sonido', { nueva2, sugSon, trasSon, diag275 });
  const sonOk = sugSon.clicked === true && diag275.length === 3 && diag275[2].area === 'sonido' &&
    trasSon.chat.indexOf('Revisión de Sin sonido terminada:') !== -1 &&
    trasSon.chat.indexOf('servicio de audio de Windows está detenido') !== -1 &&
    trasSon.html.indexOf('data-sol-fix="reiniciarAudio"') !== -1;
  const fixSon = await mouseClickLastFix(win, 'reiniciarAudio');
  await sleep(400);
  const modalSon = await js(win, `function(){return {
    modalHidden: document.getElementById('confirmModal').hidden,
    msg: (document.getElementById('confirmMsg').textContent||'')};}`);
  const clickSiSon = await mouseClick(win, '#confirmYes');
  await sleep(700);
  const trasSiSon = await ultimoBot(win);
  log('5b-arreglo-sonido', { fixSon, modalSon, clickSiSon, trasSiSon, fix275 });
  const fixSonOk = fixSon.clicked === true && modalSon.modalHidden === false &&
    modalSon.msg.indexOf('reiniciar el servicio de audio') !== -1 && clickSiSon.clicked === true &&
    fix275.length === 1 && fix275[0].area === 'sonido' && fix275[0].accion === 'reiniciarAudio' &&
    trasSiSon && trasSiSon.txt.indexOf('Listo ✓') !== -1 && trasSiSon.txt.indexOf('¿Ya quedó?') !== -1;

  // 6. Sugerencia nueva "Pantalla azul": muestra códigos y minidumps
  // con los pasos manuales (mdsched); no hay arreglo automático.
  const nueva3 = await mouseClick(win, '#btnSolNueva');
  await sleep(400);
  const sugAzu = await mouseClick(win, '[data-sol-sug="pantallaAzul"]');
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
    trasAzu.html.indexOf('data-sol-fix=') === -1;
  await shot(win, 'smoke276-chat.png');

  // 7. Escalera sin repetición (PC lenta): limpiarTemp -> "sigue
  // igual" -> desactivar OneDrive (no limpiarTemp) -> "sigue igual"
  // -> desactivar Teams (no limpiarTemp ni OneDrive) -> "ya quedó".
  const nueva4 = await mouseClick(win, '#btnSolNueva');
  await sleep(400);
  const sugLenta = await mouseClick(win, '[data-sol-sug="lenta"]');
  await sleep(2500);
  const trasLenta = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);
  log('7a-sugerencia-lenta', { nueva4, sugLenta, trasLenta, diag275 });
  const lentaOk = sugLenta.clicked === true && diag275.length === 5 && diag275[4].area === 'lenta' &&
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
    trasRefresco.chat.indexOf('CPU al 92%') !== -1;
  const fixTemp = await mouseClickLastFix(win, 'limpiarTemp');
  await sleep(400);
  const modalTemp = await js(win, `function(){return {
    modalHidden: document.getElementById('confirmModal').hidden,
    msg: (document.getElementById('confirmMsg').textContent||'')};}`);
  const clickSiTemp = await mouseClick(win, '#confirmYes');
  await sleep(700);
  const trasSiTemp = await ultimoBot(win);
  log('7b-arreglo-limpiarTemp', { fixTemp, modalTemp, clickSiTemp, trasSiTemp, fix275 });
  const tempOk = fixTemp.clicked === true && modalTemp.modalHidden === false &&
    modalTemp.msg.indexOf('temporales') !== -1 && clickSiTemp.clicked === true &&
    fix275.length === 2 && fix275[1].area === 'lenta' && fix275[1].accion === 'limpiarTemp' &&
    trasSiTemp && trasSiTemp.txt.indexOf('Listo ✓') !== -1 && trasSiTemp.txt.indexOf('¿Ya quedó?') !== -1;
  // "sigue igual" -> siguiente paso: OneDrive, sin repetir limpiarTemp.
  const sendSigue1 = await escribirYEnviar(win, 'sigue igual');
  const esc1 = await ultimoBot(win);
  log('7c-escalera-1', { sendSigue1, esc1 });
  const esc1Ok = sendSigue1.clicked === true && esc1 &&
    esc1.txt.indexOf('Probemos el siguiente') !== -1 &&
    esc1.txt.indexOf('OneDrive') !== -1 &&
    esc1.html.indexOf('data-sol-fix="desactivarInicio"') !== -1 &&
    esc1.html.indexOf('data-sol-param="OneDrive"') !== -1 &&
    esc1.html.indexOf('data-sol-fix="limpiarTemp"') === -1;
  const fixOne = await mouseClickLastFix(win, 'desactivarInicio', 'OneDrive');
  await sleep(400);
  const clickSiOne = await mouseClick(win, '#confirmYes');
  await sleep(700);
  const trasSiOne = await ultimoBot(win);
  log('7d-arreglo-OneDrive', { fixOne, clickSiOne, trasSiOne, fix275 });
  const oneOk = fixOne.clicked === true && clickSiOne.clicked === true &&
    fix275.length === 3 && fix275[2].accion === 'desactivarInicio' &&
    fix275[2].params && fix275[2].params.param === 'OneDrive' &&
    trasSiOne && trasSiOne.txt.indexOf('Listo ✓') !== -1;
  // "sigue igual" otra vez -> Teams, sin repetir limpiarTemp ni OneDrive.
  const sendSigue2 = await escribirYEnviar(win, 'sigue igual');
  const esc2 = await ultimoBot(win);
  log('7e-escalera-2', { sendSigue2, esc2 });
  const esc2Ok = sendSigue2.clicked === true && esc2 &&
    esc2.txt.indexOf('Probemos el siguiente') !== -1 &&
    esc2.txt.indexOf('Teams') !== -1 &&
    esc2.html.indexOf('data-sol-fix="desactivarInicio"') !== -1 &&
    esc2.html.indexOf('data-sol-param="Teams"') !== -1 &&
    esc2.html.indexOf('data-sol-fix="limpiarTemp"') === -1 &&
    esc2.html.indexOf('data-sol-param="OneDrive"') === -1;
  const sendQuedo = await escribirYEnviar(win, 'ya quedó');
  const trasQuedo = await ultimoBot(win);
  log('7f-cierre-ya-quedo', { sendQuedo, trasQuedo });
  const quedoOk = sendQuedo.clicked === true && trasQuedo && trasQuedo.txt.indexOf('¡Qué bueno!') !== -1;

  // 8. Teléfono (ventana SIN preload, sin window.Desktop): el chat
  // abre, la sugerencia internet guía con pasos manuales.
  const winTel = new BrowserWindow({
    width: 900, height: 700, title: 'Checklist de Soporte (teléfono)',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  const consoleErrsTel = [];
  winTel.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrsTel.push(msg);
  });
  await winTel.loadFile(path.join(TMPWWW, 'index.html'));
  winTel.focus();
  let readyTel = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    readyTel = await js(winTel, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      hasDesktop: !!window.Desktop};}`);
    if (readyTel.authReady && !readyTel.mainHidden) break;
  }
  const splashTelOk = await esperarSplash(winTel);
  log('8b-splash-telefono', { splashTelOk });
  const goSolTel = await mouseClick(winTel, '#btnGoSolucionar');
  await sleep(500);
  const sugNetTel = await mouseClick(winTel, '[data-sol-sug="internet"]');
  await sleep(600);
  const trasTel = await js(winTel, `function(){return {
    solHidden: document.getElementById('viewSolucionar').hidden,
    chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('8-telefono', { readyTel, goSolTel, sugNetTel, trasTel, consoleErrsTel });
  const telOk = readyTel && readyTel.hasDesktop === false && goSolTel.clicked === true &&
    sugNetTel.clicked === true && trasTel.solHidden === false &&
    trasTel.chat.indexOf('En el teléfono no puedo revisar la red') !== -1 &&
    trasTel.chat.indexOf('módem/router') !== -1;
  await shot(winTel, 'smoke276-telefono.png');
  winTel.close();

  // 9. Errores nuevos de consola (se ignoran los conocidos del sandbox).
  await js(win, `function(){window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(String(e.message));});return true;}`);
  await sleep(1000);
  const finalErrs = await js(win, `function(){return {errs: window.__errs || []};}`);
  const conocidos = function (m) {
    return m.indexOf('synapse is not defined') !== -1 ||
      m.indexOf('Electron Security Warning') !== -1 ||
      m.indexOf('Insecure Content-Security-Policy') !== -1;
  };
  const consoleNuevos = consoleErrs.filter(function (m) { return !conocidos(m); });
  const consoleNuevosTel = consoleErrsTel.filter(function (m) { return !conocidos(m); });
  const errsNuevos = (finalErrs.errs || []).filter(function (m) { return !conocidos(m); });
  log('9-errores', { consoleErrs: consoleErrs.slice(0, 8), consoleNuevos, consoleNuevosTel, errsNuevos });

  const ok = selectorOk && splashOk && vistaSolOk && netOk && clasificaOk && sonOk && fixSonOk &&
    azulOk && lentaOk && vivoOk && refrescoOk && tempOk && esc1Ok && oneOk && esc2Ok && quedoOk && telOk && splashTelOk &&
    consoleNuevos.length === 0 && consoleNuevosTel.length === 0 && errsNuevos.length === 0;
  console.log('[SMOKE-276] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-276] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-276] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-276] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
