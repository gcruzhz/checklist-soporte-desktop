// Smoke test 2.5.45 — compartir inventario con otros usuarios (295).
// Electron real con xvfb, nube simulada de dos usuarios: dueño crea y
// comparte; otro usuario lo ve, marca y recibe equipos nuevos en vivo
// al sincronizar el dueño; al apagar, desaparece.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-295-compartir.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE295_TMP || '/home/hatch/workspace/tmp/smoke295/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = 'a6ae60bd1fa135600f884f7610e95fab';
const EXPECTED_BUNDLE_MD5 = 'c3f077603f44af47e8cb7bd9eef54474';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-295] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }
async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.45');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.45\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.45')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.44')===-1,
      toggle: !!document.getElementById('invCompartirToggle')};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja || !ready.toggle) {
    throw new Error('boot/versión/toggle mal');
  }
  const flujo = await js(win, `async function(){
    var dormir = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    document.getElementById('btnGoInventarios').click();
    var nube = { inventarios: {}, items: {} };
    var subs = { inventarios: [], items: [] };
    function docsInv(uid){ return Object.values(nube.inventarios).filter(function(d){
      return !uid || d.creadoPor === uid || d.compartido === true;
    }).map(function(d){ return JSON.parse(JSON.stringify(d)); }); }
    function avisarInv(){ subs.inventarios.slice().forEach(function(s){ s.cb(docsInv(s.uid)); }); }
    function avisarItems(id){ var docs = Object.values(nube.items[id] || {})
      .map(function(d){ return JSON.parse(JSON.stringify(d)); });
      subs.items.slice().forEach(function(s){ if (s.invId === id) s.cb(JSON.parse(JSON.stringify(docs))); }); }
    window.Cloud = window.Cloud || {};
    window.Cloud.upsertInventario = async function(inv){
      nube.inventarios[inv.id] = JSON.parse(JSON.stringify(inv)); avisarInv(); };
    window.Cloud.upsertInventarioItem = async function(id, item){
      if (!nube.items[id]) nube.items[id] = {};
      nube.items[id][item.id] = JSON.parse(JSON.stringify(item)); avisarItems(id); };
    window.Cloud.upsertInventarioPublico = async function(){};
    window.Cloud.deleteInventario = async function(id){
      delete nube.inventarios[id]; delete nube.items[id]; avisarInv(); };
    window.Cloud.deleteInventarioItem = async function(id, itemId){
      if (nube.items[id]) delete nube.items[id][itemId]; avisarItems(id); };
    window.Cloud.deleteInventarioPublico = async function(){};
    window.Cloud.subscribeInventarios = function(cb, uid){
      var sub = { cb: cb, uid: uid || null }; subs.inventarios.push(sub);
      cb(docsInv(sub.uid));
      return function(){ subs.inventarios = subs.inventarios.filter(function(x){ return x !== sub; }); };
    };
    window.Cloud.subscribeInventarioItems = function(id, cb){
      var sub = { cb: cb, invId: id }; subs.items.push(sub);
      cb(Object.values(nube.items[id] || {}).map(function(d){ return JSON.parse(JSON.stringify(d)); }));
      return function(){ subs.items = subs.items.filter(function(x){ return x !== sub; }); };
    };
    CLOUD_ENABLED = true;
    cloudUser = { uid: 'dueno295', email: 'g@checklist.local', nombre: 'Gerardo' };
    cloudRole = 'analista';
    invSuscribir();
    var inv = invCrear('Inventario smoke 295', '2026-12-21', 'Dr. Vagón');
    var item = invAgregarEquipo({ equipo: 'Laptop smoke 295',
      tipoHardware: 'Computadora/Laptop', serieEsperada: 'SMOKE-295' }, inv.id);
    await dormir(50);
    var apagadoDefecto = inv.compartido === false &&
      document.getElementById('invCompartirToggle').checked === false;
    document.getElementById('invCompartirToggle').click();
    await dormir(50);
    var encendido = inv.compartido === true &&
      nube.inventarios[inv.id].compartido === true &&
      document.getElementById('invLista').innerHTML.includes('👥 Compartido');
    var invId = inv.id, itemId = item.id;
    // Teléfono del otro usuario: caché limpia, su suscripción.
    inventarios = []; invItemsPorInv = {}; invSeleccionado = null;
    cloudInvUnsub = null; cloudInvItemsUnsub = null;
    cloudUser = { uid: 'otro295', email: 'a@checklist.local', nombre: 'Ana' };
    cloudRole = 'analista';
    invSuscribir(); invRenderLista();
    var visibleOtro = inventarios.length === 1 &&
      document.getElementById('invLista').innerHTML.includes('de Gerardo') &&
      !document.getElementById('invLista').innerHTML.includes('data-inv-eliminar');
    invSeleccionar(invId);
    await dormir(50);
    var toggleBloqueado = document.getElementById('invCompartirToggle').disabled === true &&
      document.getElementById('invCompartirToggle').checked === true;
    var estado = invVerificarConSerie(itemId, 'SMOKE-295', invId, 'OK Ana');
    await dormir(50);
    var marcado = estado === 'verificado' &&
      nube.items[invId][itemId].verificadoPor === 'Ana';
    // El dueño sincroniza un equipo nuevo: aparece en vivo al otro.
    nube.items[invId]['nuevo295'] = { id: 'nuevo295', equipo: 'Radio nuevo 295',
      tipoHardware: 'Radio', serieEsperada: 'NUEVO-295', ubicacion: '',
      responsable: '', inventario: '', marca: '', modelo: '',
      observaciones: '', estado: 'pendiente', serieCapturada: '', foto: '',
      verificadoPor: '', verificadoEn: null, origenExcel: null,
      hojaOrigen: '', creadoPor: 'dueno295', creadoPorNombre: 'Gerardo',
      createdAt: Date.now() + 1000, updatedAt: Date.now() + 1000 };
    var invNube = JSON.parse(JSON.stringify(nube.inventarios[invId]));
    invNube.resumen = { total: 2, verificados: 1, diferencias: 0,
      noEncontrados: 0, pendientes: 1, revisados: 1 };
    nube.inventarios[invId] = invNube;
    avisarItems(invId); avisarInv();
    await dormir(50);
    invRenderLista();
    var enVivo = document.getElementById('invItems').innerHTML.includes('Radio nuevo 295') &&
      document.getElementById('invLista').innerHTML.includes('1/2 verificados');
    nube.inventarios[invId].compartido = false;
    avisarInv();
    await dormir(50);
    invRenderLista();
    var desaparece = inventarios.length === 0 && invSeleccionado === null &&
      document.getElementById('invDetallePanel').hidden === true;
    return { apagadoDefecto: apagadoDefecto, encendido: encendido,
      visibleOtro: visibleOtro, toggleBloqueado: toggleBloqueado,
      marcado: marcado, enVivo: enVivo, desaparece: desaparece };
  }`);
  log('2-compartir', flujo);
  const ok = flujo.apagadoDefecto && flujo.encendido && flujo.visibleOtro &&
    flujo.toggleBloqueado && flujo.marcado && flujo.enVivo && flujo.desaparece;
  console.log('[SMOKE-295] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-295] ERROR', e && e.message); app.exit(1); });
