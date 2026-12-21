// Smoke test 2.5.44 — botón manual «🔄 Sincronizar» en Inventarios (294).
// Electron real con xvfb, modo local + nube simulada: arranque
// 2.5.44, botones en lista/detalle, conteo de pendientes, clic
// sincroniza equipo+inventario y reporta; sin conexión reporta el
// pendiente sin dar éxito falso.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-294-sincronizar.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE294_TMP || '/home/hatch/workspace/tmp/smoke294/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '658a6f3f2904fddeba710b4fab07acd1';
const EXPECTED_BUNDLE_MD5 = 'd21ec1a7f37bd370cba5d55a89f39ef0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-294] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.44');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.44\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.44')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.43')===-1,
      botonDetalle: !!document.getElementById('btnInvSincronizar'),
      botonLista: !!document.getElementById('btnInvSincronizarLista')};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version ||
      !ready.sinVieja || !ready.botonDetalle || !ready.botonLista) {
    throw new Error('boot/versión/botones mal');
  }
  const flujo = await js(win, `async function(){
    var dormir = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    document.getElementById('btnGoInventarios').click();
    var vistaVisible = document.getElementById('viewInventarios').hidden === false;
    var llamadas = { inventarios: 0, items: 0, suscripciones: 0, suscripcionesItems: 0 };
    cloudUser = { uid: 'smoke294', email: 'smoke@checklist.local', nombre: 'Gerardo Cruz' };
    cloudRole = 'admin';
    window.Cloud = window.Cloud || {};
    window.Cloud.upsertInventario = async function(){ llamadas.inventarios++; };
    window.Cloud.upsertInventarioItem = async function(){ llamadas.items++; };
    window.Cloud.upsertInventarioPublico = async function(){};
    window.Cloud.subscribeInventarios = function(cb){
      llamadas.suscripciones++; cb([]);
      return function(){};
    };
    window.Cloud.subscribeInventarioItems = function(invId, cb){
      llamadas.suscripcionesItems++; cb([]);
      return function(){};
    };
    CLOUD_ENABLED = true;
    var inv = invCrear('Inventario sync smoke', '2026-12-20', 'Dr. Vagón');
    var item = invAgregarEquipo({ equipo: 'Laptop smoke sync',
      tipoHardware: 'Computadora/Laptop', serieEsperada: 'SYNC-SMOKE' }, inv.id);
    await dormir(50);
    var autoOk = !inv.pendienteSync && !item.pendienteSync &&
      document.getElementById('btnInvSincronizar').textContent === '🔄 Sincronizar';
    inv.pendienteSync = true;
    item.pendienteSync = true;
    invGuardarLocal();
    invRenderLista();
    invRenderDetalle();
    var textoPendientes = document.getElementById('btnInvSincronizar').textContent;
    var textoPendientesLista = document.getElementById('btnInvSincronizarLista').textContent;
    document.getElementById('btnInvSincronizar').click();
    await dormir(100);
    var estadoSync = document.getElementById('invSyncStatus').textContent;
    var pendientesTrasSync = invPendientesSync().total;
    item.pendienteSync = true;
    invGuardarLocal();
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });
    document.getElementById('btnInvSincronizarLista').click();
    await dormir(100);
    var estadoOffline = document.getElementById('invSyncStatusLista').textContent;
    var pendientesOffline = invPendientesSync().total;
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
    document.getElementById('btnInvSincronizar').click();
    await dormir(100);
    return { vistaVisible: vistaVisible, autoOk: autoOk,
      textoPendientes: textoPendientes,
      textoPendientesLista: textoPendientesLista,
      estadoSync: estadoSync, pendientesTrasSync: pendientesTrasSync,
      estadoOffline: estadoOffline, pendientesOffline: pendientesOffline,
      pendientesFinal: invPendientesSync().total,
      estadoFinal: document.getElementById('invSyncStatus').textContent,
      botonFinal: document.getElementById('btnInvSincronizar').textContent,
      llamadas: llamadas };
  }`);
  log('2-sincronizar', flujo);
  const ok = flujo.vistaVisible && flujo.autoOk &&
    flujo.textoPendientes === '🔄 Sincronizar (2 pendientes)' &&
    flujo.textoPendientesLista === '🔄 Sincronizar (2 pendientes)' &&
    flujo.estadoSync.includes('1 equipo sincronizado') &&
    flujo.estadoSync.includes('1 inventario sincronizado') &&
    flujo.estadoSync.includes('Todo quedó al día') &&
    flujo.pendientesTrasSync === 0 &&
    flujo.estadoOffline.includes('quedan 1 equipo pendiente') &&
    flujo.estadoOffline.includes('no hay conexión a internet') &&
    !flujo.estadoOffline.includes('✅') &&
    flujo.pendientesOffline === 1 && flujo.pendientesFinal === 0 &&
    flujo.estadoFinal.includes('Todo quedó al día') &&
    flujo.botonFinal === '🔄 Sincronizar' &&
    flujo.llamadas.suscripciones >= 1 && flujo.llamadas.suscripcionesItems >= 1;
  console.log('[SMOKE-294] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-294] ERROR', e && e.message); app.exit(1); });
