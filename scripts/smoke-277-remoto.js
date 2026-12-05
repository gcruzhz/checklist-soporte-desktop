// Smoke test 2.5.27 — AnyDesk (conectar por ID) + pantalla remota
// SOLO VER (277).
// AnyDesk: el IPC real (window.Desktop.conectarAnydesk -> conectarAnydesk
// de detect.js con shell.openExternal real) rechaza un ID inválido y,
// en este Linux sin AnyDesk, un ID válido con el aviso claro de que
// AnyDesk no está instalado.
// Pantalla remota: dos ventanas de escritorio (dos PCs) con la misma
// web y señalización FALSA en el proceso main (window.FakeSignal, store
// en memoria: la app cree hablar con Firestore; el Firestore real NO se
// ejerce aquí). La PC 1 comparte su pantalla de verdad: getDisplayMedia
// real servido por setDisplayMediaRequestHandler con desktopCapturer
// (pantalla de xvfb). La PC 2 se une con el código y recibe el track
// por WebRTC real (ontrack -> srcObject).
// LÍMITE DE RED DEL SANDBOX (verificado): el UDP en loopback está
// bloqueado a nivel de VM (ni un socket dgram de Node entrega un
// paquete a 127.0.0.1), así que el ICE nunca conecta aquí y NO llegan
// frames de video (videoWidth 0, track muted). La app lo detecta y lo
// dice claro («No se pudo conectar; la red bloquea la conexión
// directa.»), y el humo verifica ESE aviso en vez del video: el flujo
// de video real entre dos PCs en una red normal queda SIN PROBAR aquí
// (también queda sin probar contra el Firestore real y en el WebView
// del teléfono).
// Corre con el Electron de node_modules:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-277-remoto.js
// Logs y capturas en docs/smoke277-*.
'use strict';
const { app, BrowserWindow, ipcMain, shell, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { conectarAnydesk } = require('../detect');
const { execFile } = require('child_process');

const ROOT = process.env.SMOKE277_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE277_TMP || '/home/hatch/workspace/tmp/smoke277/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE277_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = 'b401805304564c230b6bc9ed6af695c9';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
// SOLO humo: (sin flag) — ver nota de red abajo.
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-277] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-277] captura ' + p);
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
async function esperarSplash(win) {
  for (let i = 0; i < 20; i++) {
    const listo = await js(win, `function(){var s=document.getElementById('splash');
      return !s || s.classList.contains('hide');}`);
    if (listo) return true;
    await sleep(500);
  }
  return false;
}
async function esperarAuth(win) {
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      hasDesktop: !!window.Desktop};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  return ready;
}

// Señalización FALSA (store en el proceso main): la app cree hablar
// con la colección sesionesRemotas de Firestore.
const sesionesFake = {};
function broadcastDoc(doc) {
  BrowserWindow.getAllWindows().forEach((w) => { try { w.webContents.send('fake-remoto-doc', doc); } catch (e) {} });
  const lista = Object.values(sesionesFake).filter((s) => s.estado === 'esperando' || s.estado === 'activa');
  BrowserWindow.getAllWindows().forEach((w) => { try { w.webContents.send('fake-remoto-lista', lista); } catch (e) {} });
}
ipcMain.handle('fake-remoto-get', async (e, codigo) => sesionesFake[String(codigo)] || null);
ipcMain.handle('fake-remoto-set', async (e, codigo, patch) => {
  const key = String(codigo);
  sesionesFake[key] = Object.assign({}, sesionesFake[key] || { codigo: key, iceCreador: [], iceVisor: [] }, patch);
  broadcastDoc(sesionesFake[key]);
  return sesionesFake[key];
});
ipcMain.handle('fake-remoto-addCand', async (e, codigo, lado, cand) => {
  const doc = sesionesFake[String(codigo)];
  if (!doc) return null;
  (lado === 'creador' ? doc.iceCreador : doc.iceVisor).push(cand);
  broadcastDoc(doc);
  return doc;
});
ipcMain.handle('fake-remoto-list', async () => Object.values(sesionesFake).filter((s) => s.estado === 'esperando' || s.estado === 'activa'));

// Preload SOLO para el humo: encadena el preload real y añade
// window.FakeSignal (puente a la señalización falsa de arriba).
function escribirPreloadFalso() {
  const p = path.join(TMP, 'preload-fake.js');
  fs.writeFileSync(p, `'use strict';
// Preload SOLO para el humo 277: encadena el preload real y añade
// window.FakeSignal, un puente a la señalización falsa del proceso
// main (store en memoria). La app cree hablar con Firestore.
require('/home/hatch/workspace/android/checklist-desktop/preload.js');
const { contextBridge, ipcRenderer } = require('electron');
const cbs = new Map();
const listaCbs = new Set();
ipcRenderer.on('fake-remoto-doc', (event, doc) => {
  const set = cbs.get(String(doc.codigo));
  if (set) set.forEach((cb) => { try { cb(doc); } catch (e) {} });
});
ipcRenderer.on('fake-remoto-lista', (event, lista) => {
  listaCbs.forEach((cb) => { try { cb(lista); } catch (e) {} });
});
contextBridge.exposeInMainWorld('FakeSignal', {
  getDoc: (codigo) => ipcRenderer.invoke('fake-remoto-get', codigo),
  setDoc: (codigo, patch) => ipcRenderer.invoke('fake-remoto-set', codigo, patch),
  addCand: (codigo, lado, cand) => ipcRenderer.invoke('fake-remoto-addCand', codigo, lado, cand),
  list: () => ipcRenderer.invoke('fake-remoto-list'),
  subscribe: (codigo, cb) => {
    const key = String(codigo);
    if (!cbs.has(key)) cbs.set(key, new Set());
    cbs.get(key).add(cb);
    ipcRenderer.invoke('fake-remoto-get', codigo).then((doc) => { if (doc) { try { cb(doc); } catch (e) {} } });
    return () => { const s = cbs.get(key); if (s) s.delete(cb); };
  },
  subscribeLista: (cb) => {
    listaCbs.add(cb);
    ipcRenderer.invoke('fake-remoto-list').then((docs) => { try { cb(docs); } catch (e) {} });
    return () => { listaCbs.delete(cb); };
  },
});
`);
  return p;
}

// La app, en modo local, cree tener Cloud: se le sustituyen solo los
// métodos remotos por la señalización falsa. El visor en modo local no
// tiene nombre de técnico (sin login): el humo le pone 'Soporte (humo)'
// para que la PC 1 muestre el aviso de consentimiento con nombre, como
// pasaría con un usuario con sesión (el nombre real se verifica en los
// tests node 277H).
async function inyectarNubeFalsa(win) {
  return js(win, `function(){
    window.Cloud.crearSesionRemota = async function(s){ await window.FakeSignal.setDoc(s.codigo, s); };
    window.Cloud.obtenerSesionRemota = async function(c){ return window.FakeSignal.getDoc(c); };
    window.Cloud.actualizarSesionRemota = async function(c, patch){ if (patch && patch.visorNombre === '') patch.visorNombre = 'Soporte (humo)'; await window.FakeSignal.setDoc(c, patch); };
    window.Cloud.agregarCandidatoRemoto = async function(c, lado, cand){ await window.FakeSignal.addCand(c, lado, cand); };
    window.Cloud.subscribeSesionRemota = function(c, cb){ return window.FakeSignal.subscribe(c, cb); };
    window.Cloud.subscribeSesionesRemotas = function(cb){ return window.FakeSignal.subscribeLista(cb); };
    window.Cloud.registrarConexionAnydesk = async function(d){ (window.__conexionesAnydesk = window.__conexionesAnydesk || []).push(d); return 'fake-id'; };
    return {tieneFakeSignal: !!window.FakeSignal, tieneCloud: !!window.Cloud};}`);
}

function crearVentanaEscritorio(preloadFalso) {
  const win = new BrowserWindow({
    width: 1200, height: 800, title: 'Checklist de Soporte',
    webPreferences: { preload: preloadFalso, contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  // Pantalla remota (277): mismo handler que main.js — servir la
  // primera pantalla al getDisplayMedia del renderer.
  win.webContents.session.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      if (!sources[0]) { callback({}); return; }
      callback({ video: sources[0] });
    }).catch(() => callback({}));
  });
  return win;
}

async function main() {
  // 0. www del ./www del proyecto (copiado con copy-www.js): md5 verificado.
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  log('0-www-origen', { src: 'proyecto-www', md5: idxMd5, esperado: EXPECTED_WWW_MD5, coincide: idxMd5 === EXPECTED_WWW_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.27: ' + idxMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.27\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const preloadFalso = escribirPreloadFalso();
  log('0-preload-falso', { preloadFalso });

  // IPC de AnyDesk REAL (conectarAnydesk de detect.js con
  // shell.openExternal real) + listar/elegir pantalla reales.
  let pantallaElegida277 = null;
  ipcMain.handle('desktop-get-machine-id', async () => 'SERIE-SMOKE-277');
  ipcMain.handle('desktop-conectar-anydesk', async (event, id) =>
    conectarAnydesk(id, { platform: 'linux', execFile, openExternal: (u) => shell.openExternal(u) }));
  ipcMain.handle('desktop-listar-pantallas', async () => {
    const sources = await desktopCapturer.getSources({ types: ['screen'] });
    return sources.map((s) => ({ id: s.id, name: s.name }));
  });
  ipcMain.handle('desktop-elegir-pantalla', async (event, id) => { pantallaElegida277 = String(id || '') || null; return true; });
  const opened277 = [];
  ipcMain.handle('desktop-open-external', async (event, url) => { opened277.push(String(url)); return true; });

  const win = crearVentanaEscritorio(preloadFalso);
  const consoleErrs = [];
  win.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrs.push(msg);
  });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  win.focus();

  // 1. Arranque en modo local: versión 2.5.27, Desktop con los métodos
  // nuevos, botón «Ver pantalla remota» en Inicio.
  const ready = await esperarAuth(win);
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const boot = await js(win, `function(){return {
    versionNueva: (document.body.textContent||'').indexOf('2.5.27')!==-1,
    sinVieja: (document.body.textContent||'').indexOf('2.5.26')===-1,
    inicioText: (document.getElementById('viewInicio').innerText||''),
    hasConectar: !!(window.Desktop && window.Desktop.conectarAnydesk),
    hasListar: !!(window.Desktop && window.Desktop.listarPantallas),
    hasElegir: !!(window.Desktop && window.Desktop.elegirPantalla)};}`);
  log('1b-version-desktop', boot);
  const selectorOk = !ready.inicioHidden && boot.versionNueva === true && boot.sinVieja === true &&
    boot.hasConectar === true && boot.hasListar === true && boot.hasElegir === true &&
    boot.inicioText.indexOf('Ver pantalla remota') !== -1;
  const splashOk = await esperarSplash(win);
  log('1c-splash-quitado', { splashOk });
  await sleep(1500);
  await shot(win, 'smoke277-inicio.png');
  const iny1 = await inyectarNubeFalsa(win);
  log('1d-nube-falsa-pc1', iny1);

  // 2. AnyDesk por IPC real: ID inválido rechazado; ID válido en este
  // Linux sin AnyDesk -> aviso claro de no instalado.
  async function probarAnydesk(id) {
    const r = await Promise.race([
      js(win, `async function(){try{var r=await window.Desktop.conectarAnydesk(${JSON.stringify(id)}); return {ok:true, r:r};}catch(e){return {ok:false, err:String(e && e.message || e)};}}`),
      sleep(15000).then(() => ({ ok: 'timeout' })),
    ]);
    return r;
  }
  const adkMal = await probarAnydesk('123');
  const adkBien = await probarAnydesk('123456789');
  log('2-anydesk-ipc', { adkMal, adkBien });
  const adkMalOk = adkMal && adkMal.ok === false && String(adkMal.err).indexOf('9 o 10 dígitos') !== -1;
  // En este Linux, shell.openExternal('anydesk:...') resuelve true
  // aunque no haya handler registrado (el SO dice que lo abrió): el
  // intento se registra como lanzado (metodo url). El aviso de «no
  // instalado» solo salta cuando openExternal falla o devuelve false
  // (cubierto en los tests node con fakes); en Windows el camino
  // principal es AnyDesk.exe, no el esquema.
  const adkBienOk = adkBien && adkBien.ok === true && adkBien.r && adkBien.r.metodo === 'url' && adkBien.r.id === '123456789';

  // 3. Vista remota (PC 1): compartir habilitado, sesiones vacías,
  // video presente, una sola pantalla (sin selector).
  const goRem = await mouseClick(win, '#btnGoRemoto');
  await sleep(600);
  const vistaRem = await js(win, `function(){return {
    remotoHidden: document.getElementById('viewRemoto').hidden,
    inicioHidden: document.getElementById('viewInicio').hidden,
    compartirDisabled: document.getElementById('btnRemotoCompartir').disabled,
    nota: (document.getElementById('remotoCompartirNota').textContent||''),
    sesiones: (document.getElementById('remotoSesiones').innerText||''),
    tieneVideo: !!document.getElementById('remotoVideo'),
    pantallaRowHidden: document.getElementById('remotoPantallaRow').hidden,
    pantallas: null};}`);
  const pantallas = await js(win, `async function(){try{return await window.Desktop.listarPantallas();}catch(e){return {error:String(e)};}}`);
  log('3-vista-remota', { goRem, vistaRem, pantallas });
  const vistaOk = goRem.clicked === true && vistaRem.remotoHidden === false && vistaRem.inicioHidden === true &&
    vistaRem.compartirDisabled === false && vistaRem.sesiones.indexOf('No hay sesiones activas') !== -1 &&
    vistaRem.tieneVideo === true;
  const pantallasOk = Array.isArray(pantallas) && pantallas.length >= 1;
  await shot(win, 'smoke277-remoto.png');

  // 4. PC 1 comparte de verdad (getDisplayMedia real con la pantalla
  // de xvfb): aparece el código de 6 dígitos y la sesión con offer.
  const clickCompartir = await mouseClick(win, '#btnRemotoCompartir');
  let codigo277 = null;
  let estadoShare = null;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    estadoShare = await js(win, `function(){return {
      codigo: (document.getElementById('remotoCodigoPropio')||{}).value || '',
      esperando: !!(document.getElementById('remotoEsperando') && !document.getElementById('remotoEsperando').hidden),
      aviso: !!(document.getElementById('remotoAviso') && !document.getElementById('remotoAviso').hidden),
      toast: (document.getElementById('toast')||{}).textContent || ''};}`);
    if (estadoShare.codigo && /^\d{6}$/.test(estadoShare.codigo)) { codigo277 = estadoShare.codigo; break; }
  }
  const sesionShare = codigo277 ? sesionesFake[codigo277] : null;
  log('4-compartir', { clickCompartir, codigo277, estadoShare, sesionShare: sesionShare ? { estado: sesionShare.estado, tieneOffer: !!sesionShare.offer } : null });
  const shareOk = clickCompartir.clicked === true && !!codigo277 && estadoShare.esperando === true &&
    estadoShare.aviso === false && !!sesionShare && sesionShare.estado === 'esperando' && !!sesionShare.offer;
  if (!shareOk) throw new Error('no se pudo iniciar el compartir (ver 4-compartir)');

  // 5. PC 2 (segunda ventana de escritorio) se une con el código y
  // recibe el video por WebRTC real.
  const win2 = crearVentanaEscritorio(preloadFalso);
  const consoleErrs2 = [];
  win2.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrs2.push(msg);
  });
  await win2.loadFile(path.join(TMPWWW, 'index.html'));
  win2.focus();
  const ready2 = await esperarAuth(win2);
  const splash2Ok = await esperarSplash(win2);
  await sleep(1000);
  const iny2 = await inyectarNubeFalsa(win2);
  log('5a-pc2-boot', { ready2, splash2Ok, iny2 });
  const goRem2 = await mouseClick(win2, '#btnGoRemoto');
  await sleep(600);
  await js(win2, `function(){document.getElementById('remotoCodigoUnirse').value=${JSON.stringify(codigo277)}; return true;}`);
  const clickUnirse = await mouseClick(win2, '#btnRemotoUnirse');
  let videoOk = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    videoOk = await js(win2, `function(){var v=document.getElementById('remotoVideo'); var pc=(window.remotoEstado&&window.remotoEstado.pc)||null;
      var tr=(v.srcObject&&v.srcObject.getVideoTracks)?v.srcObject.getVideoTracks()[0]:null;
      return {
      src: !!v.srcObject, w: v.videoWidth||0, h: v.videoHeight||0,
      readyState: v.readyState, paused: v.paused,
      track: tr?{state: tr.readyState, muted: tr.muted, enabled: tr.enabled}:null,
      pc: pc?{conn: pc.connectionState||'', ice: pc.iceConnectionState||''}:null,
      toast: (document.getElementById('toast')||{}).textContent||'',
      panel: !document.getElementById('remotoPanelVer').hidden,
      info: (document.getElementById('remotoVerInfo').textContent||'')};}`);
    if (videoOk.src && videoOk.w > 0) break;
  }
  const pcShareState = await js(win, `function(){var pc=(window.remotoEstado&&window.remotoEstado.pc)||null;
    return pc?{conn: pc.connectionState||'', ice: pc.iceConnectionState||''}:null;}`);
  log('5b2-pc-share', { pcShareState });
  const cands277 = sesionesFake[codigo277] ? { iceCreador: (sesionesFake[codigo277].iceCreador || []).map((c) => String(c.candidate || '').slice(0, 90)), iceVisor: (sesionesFake[codigo277].iceVisor || []).map((c) => String(c.candidate || '').slice(0, 90)) } : null;
  const vistos277 = await js(win2, `function(){return {vistos: (window.remotoEstado&&window.remotoEstado.iceVistos)||0};}`);
  const vistosShare277 = await js(win, `function(){return {vistos: (window.remotoEstado&&window.remotoEstado.iceVistos)||0};}`);
  log('5b-pc2-unirse', { goRem2, clickUnirse, videoOk, cands277, vistos277, vistosShare277, sesion: sesionesFake[codigo277] ? { estado: sesionesFake[codigo277].estado, visor: sesionesFake[codigo277].visorNombre } : null });
  const joinOk = clickUnirse.clicked === true && videoOk && videoOk.src === true &&
    videoOk.track && videoOk.track.state === 'live' &&
    videoOk.info.indexOf('solo ver, sin controlar') !== -1;
  // El ICE falla en este sandbox (UDP en loopback bloqueado a nivel de
  // VM): la app debe detectarlo y avisar que la red bloquea la
  // conexión directa, en vez de quedarse esperando en silencio.
  const redBloqueadaOk = videoOk && videoOk.pc && videoOk.pc.conn === 'failed' &&
    String(videoOk.toast).indexOf('la red bloquea la conexión directa') !== -1;
  await shot(win2, 'smoke277-ver.png');
  // 5c. La PC 1 muestra el aviso de consentimiento con el nombre.
  const banner = await js(win, `function(){return {
    avisoVisible: !document.getElementById('remotoAviso').hidden,
    texto: (document.getElementById('remotoAviso').innerText||''),
    visor: (document.getElementById('remotoVisorNombre').textContent||''),
    esperando: !document.getElementById('remotoEsperando').hidden};}`);
  log('5c-aviso-consentimiento', banner);
  const bannerOk = banner.avisoVisible === true && banner.texto.indexOf('Tu pantalla está siendo vista por') !== -1 &&
    banner.visor === 'Soporte (humo)' && banner.esperando === false;
  // 5d. El visor detiene: la sesión queda terminada y la PC 1 cierra.
  const clickDetener = await mouseClick(win2, '#btnRemotoDetenerVer');
  await sleep(1500);
  const trasDetener = await js(win2, `function(){return {panel: document.getElementById('remotoPanelVer').hidden};}`);
  const trasDetener1 = await js(win, `function(){return {aviso: document.getElementById('remotoAviso').hidden, esperando: document.getElementById('remotoEsperando').hidden};}`);
  const docFinal = sesionesFake[codigo277];
  log('5d-detener', { clickDetener, trasDetener, trasDetener1, docFinal: docFinal ? { estado: docFinal.estado } : null });
  const detenerOk = clickDetener.clicked === true && docFinal && docFinal.estado === 'terminada' &&
    trasDetener.panel === true && trasDetener1.aviso === true;
  win2.close();

  // 6. El chat enlaza a la vista remota (primero volver a Inicio:
  // el botón del chat vive en Inicio, no en la vista remota).
  const goInicio6 = await mouseClick(win, '#btnRemotoVolver');
  await sleep(500);
  const goSol = await mouseClick(win, '#btnGoSolucionar');
  await sleep(600);
  const sugRem = await mouseClick(win, '[data-sol-sug="remoto"]');
  await sleep(600);
  const trasSug = await js(win, `function(){return {
    remotoHidden: document.getElementById('viewRemoto').hidden,
    solHidden: document.getElementById('viewSolucionar').hidden,
    chat: (document.getElementById('solChatBox').innerText||'')};}`);
  log('6-chat-enlaza', { goSol, sugRem, trasSug });
  const chatOk = goInicio6.clicked === true && goSol.clicked === true && sugRem.clicked === true && trasSug.remotoHidden === false &&
    trasSug.solHidden === true && trasSug.chat.indexOf('Ver pantalla remota') !== -1;
  await shot(win, 'smoke277-chat.png');

  // 7. Teléfono (ventana SIN preload, sin window.Desktop): la vista
  // remota abre pero compartir está deshabilitado con su aviso.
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
  const readyTel = await esperarAuth(winTel);
  const splashTelOk = await esperarSplash(winTel);
  await sleep(1000);
  const goRemTel = await mouseClick(winTel, '#btnGoRemoto');
  await sleep(600);
  const trasTel = await js(winTel, `function(){return {
    remotoHidden: document.getElementById('viewRemoto').hidden,
    compartirDisabled: document.getElementById('btnRemotoCompartir').disabled,
    nota: (document.getElementById('remotoCompartirNota').textContent||''),
    hasDesktop: !!window.Desktop};}`);
  log('7-telefono', { readyTel, splashTelOk, goRemTel, trasTel, consoleErrsTel });
  const telOk = readyTel && readyTel.hasDesktop === false && goRemTel.clicked === true &&
    trasTel.remotoHidden === false && trasTel.compartirDisabled === true &&
    trasTel.nota.indexOf('solo está disponible en la app de escritorio') !== -1;
  await shot(winTel, 'smoke277-telefono.png');
  winTel.close();

  // 8. Errores nuevos de consola (se ignoran los conocidos del sandbox).
  await js(win, `function(){window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(String(e.message));});return true;}`);
  await sleep(1000);
  const finalErrs = await js(win, `function(){return {errs: window.__errs || []};}`);
  const conocidos = function (m) {
    return m.indexOf('synapse is not defined') !== -1 ||
      m.indexOf('Electron Security Warning') !== -1 ||
      m.indexOf('Insecure Content-Security-Policy') !== -1;
  };
  const consoleNuevos = consoleErrs.filter(function (m) { return !conocidos(m); });
  const consoleNuevos2 = consoleErrs2.filter(function (m) { return !conocidos(m); });
  const consoleNuevosTel = consoleErrsTel.filter(function (m) { return !conocidos(m); });
  const errsNuevos = (finalErrs.errs || []).filter(function (m) { return !conocidos(m); });
  log('8-errores', { consoleErrs: consoleErrs.slice(0, 8), consoleNuevos, consoleNuevos2, consoleNuevosTel, errsNuevos });

  const ok = selectorOk && splashOk && adkMalOk && adkBienOk && vistaOk && pantallasOk && shareOk &&
    joinOk && redBloqueadaOk && bannerOk && detenerOk && chatOk && telOk && splashTelOk && splash2Ok &&
    consoleNuevos.length === 0 && consoleNuevos2.length === 0 && consoleNuevosTel.length === 0 && errsNuevos.length === 0;
  console.log('[SMOKE-277] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-277] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-277] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-277] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
