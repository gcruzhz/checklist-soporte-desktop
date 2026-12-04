// Smoke test 2.5.24 — chat "Solucionar problemas" (274).
// El chat entiende el problema, pregunta lo que falta, corre el
// diagnóstico y ofrece los arreglos como botones; cada arreglo pide
// confirmación (modal) antes de ejecutarse. Desktop simulado por IPC
// en el proceso main de este humo (nunca se toca una PC real); la
// segunda ventana carga el mismo www SIN preload, como un teléfono:
// el chat guía con pasos manuales sin romperse.
// Corre con el Electron de node_modules:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-274-solucionar.js
// El www es el ./www del proyecto (copiado con node scripts/copy-www.js
// desde ../checklist-cloud/www, md5 verificado). firebase-config.js se
// sustituye por placeholder (modo local sin nube): el login real con
// Firebase NO se ejerce aquí; los botones se pulsan con clics reales y
// las aperturas externas / mailto solo se capturan.
// Logs y capturas en docs/smoke274-*.
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = process.env.SMOKE274_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE274_TMP || '/home/hatch/workspace/tmp/smoke274/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE274_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = 'd3f65135b2ddd1ee28d4522901046cc9';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-274] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-274] captura ' + p);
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
function toastOf() {
  return `(document.getElementById('toast').textContent||'')`;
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

// Datos simulados del diagnóstico (los mismos de los tests node).
const LENTA274 = { cpuPct: 92, ramPct: 91, discoLibreGB: 3, discoTotalGB: 256, tempMB: 2400, inicio: [{ nombre: 'OneDrive', habilitado: true }, { nombre: 'Teams', habilitado: true }, { nombre: 'Spotify', habilitado: true }, { nombre: 'Zoom', habilitado: true }, { nombre: 'Adobe', habilitado: true }, { nombre: 'Chrome', habilitado: true }] };
const PROG274 = { nombre: 'Microsoft Word', instalado: true, ruta: 'C:\\Program Files\\Microsoft Office\\root\\Office16', existeRuta: true, procesoAtorado: true, procesoNombre: 'WINWORD' };

async function main() {
  // 0. www del ./www del proyecto (copiado con copy-www.js): md5 verificado.
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  log('0-www-origen', { src: 'proyecto-www', md5: idxMd5, esperado: EXPECTED_WWW_MD5, coincide: idxMd5 === EXPECTED_WWW_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.24: ' + idxMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.24\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const preloadPath = path.join(ROOT, 'preload.js');
  log('0-preload', { preloadPath });

  // IPC simulado (proceso main del smoke): diagnóstico y arreglos
  // NUNCA tocan una PC real; solo se registran las llamadas.
  const diag274 = [];
  const fix274 = [];
  const abrir274 = [];
  const opened274 = [];
  const mailto274 = [];
  ipcMain.handle('desktop-get-machine-id', async () => 'SERIE-SMOKE-274');
  ipcMain.handle('desktop-diagnosticar-problemas', async (event, area, params) => {
    diag274.push({ area, params });
    if (area === 'lenta') return { ok: true, datos: LENTA274 };
    if (area === 'programa') return { ok: true, datos: PROG274 };
    return { ok: true, datos: { colaCorriendo: true, impresoras: [{ nombre: 'HP LaserJet', predeterminada: true, estado: 'Lista' }], trabajosAtorados: 0 } };
  });
  ipcMain.handle('desktop-solucionar-problemas', async (event, area, accion, params) => {
    fix274.push({ area, accion, params });
    return { ok: true, mensaje: 'Arreglo simulado terminado.', detalle: 'Smoke 274: no se tocó nada real.' };
  });
  ipcMain.handle('desktop-abrir-ubicacion', async (event, ruta) => {
    abrir274.push(String(ruta));
    return true;
  });
  ipcMain.handle('desktop-open-external', async (event, url) => { opened274.push(String(url)); return true; });

  const win = new BrowserWindow({
    width: 1200, height: 800, title: 'Checklist de Soporte',
    webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) opened274.push(String(url));
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (String(url).startsWith('mailto:')) { event.preventDefault(); mailto274.push(String(url)); }
  });
  const consoleErrs = [];
  win.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrs.push(msg);
  });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  win.focus();

  // 1. Arranque en modo local: selector de sección al abrir, versión
  // 2.5.24 y la tarjeta nueva de Solucionar problemas.
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      inicioHidden: document.getElementById('viewInicio').hidden,
      inicioText: (document.getElementById('viewInicio').innerText||''),
      versionText: (document.body.textContent||'').indexOf('2.5.24')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.23')===-1,
      hasDesktop: !!window.Desktop,
      hasDiag: !!(window.Desktop && window.Desktop.diagnosticarProblemas),
      hasFix: !!(window.Desktop && window.Desktop.solucionarProblemas),
      hasAbrir: !!(window.Desktop && window.Desktop.abrirUbicacion),
      splashInDom: !!document.getElementById('splash')};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot-selector', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const selectorOk = !ready.inicioHidden && ready.versionText === true && ready.sinVieja === true &&
    ready.hasDesktop === true && ready.hasDiag === true && ready.hasFix === true && ready.hasAbrir === true &&
    ready.inicioText.indexOf('Solucionar problemas') !== -1;
  const splashOk = await esperarSplash(win);
  log('1b-splash-quitado', { splashOk });
  await sleep(1500);
  await shot(win, 'smoke274-inicio.png');

  // 2. Abrir el chat: saludo + 3 sugerencias.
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
    vistaSol.sug.indexOf('No abre un programa') !== -1;

  // 3. Sugerencia "programa": el chat pregunta qué programa no abre.
  const sugProg = await mouseClick(win, '[data-sol-sug="programa"]');
  await sleep(400);
  const trasSugProg = await js(win, `function(){return {chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('3-sugerencia-programa', { sugProg, trasSugProg });
  const sugProgOk = sugProg.clicked === true && trasSugProg.chat.indexOf('¿Qué programa no abre?') !== -1;

  // 4. Responder "Word": diagnóstico simulado del programa con
  // proceso atorado; el chat ofrece cerrar proceso, abrir ubicación
  // y la guía de reparación como botones.
  await js(win, `function(){document.getElementById('solChatInput').value='Word'; return true;}`);
  const sendWord = await mouseClick(win, '#btnSolChatSend');
  await sleep(900);
  const trasWord = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML,
    diag: window.__diag274 || null};}`);
  log('4-diagnostico-programa', { sendWord, trasWord, diag274 });
  const diagProgOk = sendWord.clicked === true && diag274.length === 1 && diag274[0].area === 'programa' &&
    trasWord.chat.indexOf('Revisión del programa terminada:') !== -1 &&
    trasWord.chat.indexOf('proceso atorado') !== -1 &&
    trasWord.html.indexOf('data-sol-fix="cerrarProceso"') !== -1 &&
    trasWord.html.indexOf('data-sol-fix="abrirUbicacion"') !== -1 &&
    trasWord.html.indexOf('data-sol-fix="guiaReparacion"') !== -1;

  // 5. Arreglo con confirmación: cerrar proceso -> modal -> Sí ->
  // se llama al IPC y el chat avisa "Listo".
  const fixProc = await mouseClick(win, '[data-sol-fix="cerrarProceso"]');
  await sleep(400);
  const modalSi = await js(win, `function(){return {
    modalHidden: document.getElementById('confirmModal').hidden,
    msg: (document.getElementById('confirmMsg').textContent||'')};}`);
  const clickSi = await mouseClick(win, '#confirmYes');
  await sleep(700);
  const trasSi = await js(win, `function(){return {chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('5-arreglo-confirmado', { fixProc, modalSi, clickSi, trasSi, fix274 });
  const fixSiOk = fixProc.clicked === true && modalSi.modalHidden === false &&
    modalSi.msg.indexOf('proceso atorado') !== -1 && clickSi.clicked === true &&
    fix274.length === 1 && fix274[0].area === 'programa' && fix274[0].accion === 'cerrarProceso' &&
    trasSi.chat.indexOf('Listo ✓') !== -1;

  // 6. Al decir que no, no se hace ningún cambio: abrir ubicación ->
  // modal -> No -> aviso y sin llamada a abrir.
  const fixAbrir = await mouseClick(win, '[data-sol-fix="abrirUbicacion"]');
  await sleep(400);
  const modalNo = await js(win, `function(){return {modalHidden: document.getElementById('confirmModal').hidden};}`);
  const clickNo = await mouseClick(win, '#confirmNo');
  await sleep(500);
  const trasNo = await js(win, `function(){return {chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('6-arreglo-denegado', { fixAbrir, modalNo, clickNo, trasNo, abrir274, fix274 });
  const fixNoOk = fixAbrir.clicked === true && modalNo.modalHidden === false && clickNo.clicked === true &&
    abrir274.length === 0 && fix274.length === 1 &&
    trasNo.chat.indexOf('no hice ningún cambio') !== -1;

  // 7. Nueva conversación + sugerencia "lenta": diagnóstico simulado
  // con CPU 92% y botón de limpiar temporales.
  const nueva = await mouseClick(win, '#btnSolNueva');
  await sleep(400);
  const sugLenta = await mouseClick(win, '[data-sol-sug="lenta"]');
  await sleep(900);
  const trasLenta = await js(win, `function(){return {
    chat: (document.getElementById('solChatBox').innerText||''),
    html: document.getElementById('solChatBox').innerHTML};}`);
  log('7-sugerencia-lenta', { nueva, sugLenta, trasLenta, diag274 });
  const lentaOk = nueva.clicked === true && sugLenta.clicked === true &&
    diag274.length === 2 && diag274[1].area === 'lenta' &&
    trasLenta.chat.indexOf('Revisión de PC lenta terminada:') !== -1 &&
    trasLenta.chat.indexOf('CPU al 92%') !== -1 &&
    trasLenta.html.indexOf('data-sol-fix="limpiarTemp"') !== -1;
  await shot(win, 'smoke274-chat.png');

  // 8. Compartir resumen: WhatsApp (wa.me capturado) y correo (mailto).
  const waBtn = await mouseClick(win, '#btnSolWa');
  await sleep(400);
  const mailBtn = await mouseClick(win, '#btnSolMail');
  await sleep(400);
  log('8-compartir', { waBtn, mailBtn, opened274, mailto274 });
  const shareOk = waBtn.clicked === true && mailBtn.clicked === true &&
    opened274.some(function (u) { return u.indexOf('https://wa.me/?text=') === 0 && decodeURIComponent(u.split('text=')[1] || '').indexOf('PC lenta') !== -1; }) &&
    mailto274.some(function (u) { return u.indexOf('mailto:?subject=Resumen%3A%20Solucionar%20problemas') === 0; });

  // 9. Teléfono (ventana SIN preload, sin window.Desktop): el chat
  // abre, la sugerencia lenta guía con pasos manuales y nada se rompe.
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
  log('9b-splash-telefono', { splashTelOk });
  const goSolTel = await mouseClick(winTel, '#btnGoSolucionar');
  await sleep(500);
  const sugLentaTel = await mouseClick(winTel, '[data-sol-sug="lenta"]');
  await sleep(600);
  const trasTel = await js(winTel, `function(){return {
    solHidden: document.getElementById('viewSolucionar').hidden,
    chat: (document.getElementById('solChatBox').innerText||''),
    errs: window.__errs || []};}`);
  log('9-telefono', { readyTel, goSolTel, sugLentaTel, trasTel, consoleErrsTel });
  const telOk = readyTel && readyTel.hasDesktop === false && goSolTel.clicked === true &&
    sugLentaTel.clicked === true && trasTel.solHidden === false &&
    trasTel.chat.indexOf('En el teléfono no puedo revisar') !== -1 &&
    trasTel.chat.indexOf('app de escritorio') !== -1;
  await shot(winTel, 'smoke274-telefono.png');
  winTel.close();

  // 10. Errores nuevos de consola (se ignoran los conocidos del sandbox).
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
  log('10-errores', { consoleErrs: consoleErrs.slice(0, 8), consoleNuevos, consoleNuevosTel, errsNuevos });

  const ok = selectorOk && splashOk && vistaSolOk && sugProgOk && diagProgOk && fixSiOk && fixNoOk && lentaOk && shareOk && telOk && splashTelOk &&
    consoleNuevos.length === 0 && consoleNuevosTel.length === 0 && errsNuevos.length === 0;
  console.log('[SMOKE-274] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-274] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-274] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-274] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
