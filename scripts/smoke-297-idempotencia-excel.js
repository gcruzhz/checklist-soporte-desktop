// Smoke test 2.5.47 — idempotencia al crear desde Excel (297):
// doble disparo concurrente y eco de la misma selección crean UN
// solo inventario (bug reportado por Gerardo en su teléfono).
// Electron real con xvfb: botón en «Mis inventarios», archivo inválido
// y cancelar el nombre no dejan huérfano, y crear desde CSV con el
// prompt real (nombre por defecto = archivo, editable) deja el
// inventario abierto con sus equipos y el resumen.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-297-crear-excel.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE297_TMP || '/home/hatch/workspace/tmp/smoke297/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '6df1fbe4c974aa5fa674147b6de292ed';
const EXPECTED_BUNDLE_MD5 = 'c3f077603f44af47e8cb7bd9eef54474';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-297] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }
async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.47');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.47\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.47')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.46')===-1,
      boton: !!document.getElementById('btnInvCrearExcel')};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja || !ready.boton) {
    throw new Error('boot/versión/botón mal');
  }
  const flujo = await js(win, `async function(){
    var dormir = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
    document.getElementById('btnGoInventarios').click();
    CLOUD_ENABLED = false;
    cloudUser = { uid: 'smoke297', email: 'g@checklist.local', nombre: 'Gerardo' };
    cloudRole = 'analista';
    inventarios = []; invItemsPorInv = {}; invSeleccionado = null;
    invRenderLista(); invRenderDetalle();
    var btn = document.getElementById('btnInvCrearExcel');
    var botonVisible = !!btn && btn.textContent.includes('Crear inventario desde Excel') &&
      !document.getElementById('viewInventarios').hidden;
    // Archivo inválido: aviso y cero inventarios.
    var invalido = await invCrearInventarioDesdeExcelArchivo({
      name: 'roto.xlsx',
      arrayBuffer: async function(){ return new TextEncoder().encode('no es zip').buffer; }
    });
    var sinHuerfanoInvalido = invalido === null && inventarios.length === 0 &&
      document.getElementById('invCrearExcelStatus').textContent
        .includes('No se creó ningún inventario');
    // Cancelar en el prompt del nombre (prompt real de la app):
    // el defecto es el nombre del archivo y no se crea nada.
    var promesaCancel = invCrearInventarioDesdeExcelArchivo({
      name: 'INVENTARIO_SMOKE_297.csv',
      text: async function(){ return 'Serie,Equipo\\nSMK-001,Laptop smoke\\nSMK-002,Radio smoke\\n'; }
    });
    await dormir(100);
    var promptDefecto = document.getElementById('promptInput').value;
    var promptVisible = document.getElementById('promptModal').hidden === false;
    document.getElementById('promptCancel').click();
    var cancelado = await promesaCancel;
    var sinHuerfanoCancel = cancelado === null && inventarios.length === 0 &&
      promptVisible && promptDefecto === 'INVENTARIO_SMOKE_297';
    // Crear de verdad editando el nombre en el prompt real.
    document.getElementById('fInvArea').value = 'Dr. Vagón';
    var promesaCrear = invCrearInventarioDesdeExcelArchivo({
      name: 'INVENTARIO_SMOKE_297.csv',
      text: async function(){ return 'Serie,Equipo\\nSMK-001,Laptop smoke\\nSMK-002,Radio smoke\\n'; }
    });
    await dormir(100);
    document.getElementById('promptInput').value = 'Inventario smoke 297';
    document.getElementById('promptOk').click();
    var creado = await promesaCrear;
    await dormir(50);
    var inv = creado && creado.inventario;
    var creadoOk = !!inv && inventarios.length === 1 &&
      inv.nombre === 'Inventario smoke 297' && inv.area === 'Dr. Vagón' &&
      inv.fecha === hoyISO() && creado.agregados === 2 &&
      invItemsDe(inv.id).length === 2 && invSeleccionado === inv.id &&
      document.getElementById('invDetallePanel').hidden === false &&
      document.getElementById('invLista').innerHTML.includes('Inventario smoke 297') &&
      document.getElementById('invItems').innerHTML.includes('SMK-001');
    var resumenOk = !!creado &&
      creado.mensaje.includes('2 equipo(s) de 1 pestaña (CSV: 2)') &&
      document.getElementById('invCrearExcelStatus').textContent === creado.mensaje;

    // Eco de la misma selección justo al terminar (297): no crea otro.
    var eco = await invCrearInventarioDesdeExcelArchivo({
      name: 'INVENTARIO_SMOKE_297.csv',
      text: async function(){ return 'Serie,Equipo\\nSMK-001,Laptop smoke\\nSMK-002,Radio smoke\\n'; }
    });
    var ecoOk = eco === null && inventarios.length === 1;
    // Doble disparo concurrente con prompt real (297): un solo
    // inventario nuevo aunque el handler corra dos veces.
    var archivoDoble = { name: 'DOBLE_SMOKE_297.csv', size: 50, lastModified: 777,
      text: async function(){ return 'Serie,Equipo\\nSMK-010,Monitor smoke\\n'; } };
    var promesaA = invCrearInventarioDesdeExcelArchivo(archivoDoble);
    var promesaB = invCrearInventarioDesdeExcelArchivo(archivoDoble);
    await dormir(100);
    var botonOcupado = document.getElementById('btnInvCrearExcel').disabled === true;
    document.getElementById('promptOk').click();
    var doble = await Promise.all([promesaA, promesaB]);
    var dobleOk = doble.filter(Boolean).length === 1 &&
      inventarios.length === 2 && botonOcupado &&
      document.getElementById('btnInvCrearExcel').disabled === false;
    // Flujo anterior intacto: crear vacío + subir Excel adentro.
    var vacio = invCrear('Vacío smoke 297', hoyISO(), '');
    var subida = await invSubirExcelArchivo({
      name: 'extra.csv',
      text: async function(){ return 'Serie,Equipo\\nSMK-003,Mouse smoke\\n'; }
    });
    var anteriorOk = !!vacio && subida.agregados === 1 &&
      invItemsDe(vacio.id).length === 1;
    return { botonVisible: botonVisible,
      sinHuerfanoInvalido: sinHuerfanoInvalido,
      sinHuerfanoCancel: sinHuerfanoCancel, promptDefecto: promptDefecto,
      creadoOk: creadoOk, resumenOk: resumenOk, ecoOk: ecoOk, dobleOk: dobleOk, anteriorOk: anteriorOk,
      mensaje: creado && creado.mensaje };
  }`);
  log('2-crear-desde-excel', flujo);
  const ok = flujo.botonVisible && flujo.sinHuerfanoInvalido &&
    flujo.sinHuerfanoCancel && flujo.creadoOk && flujo.resumenOk &&
    flujo.ecoOk && flujo.dobleOk &&
    flujo.anteriorOk;
  console.log('[SMOKE-297] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-297] ERROR', e && e.message); app.exit(1); });
