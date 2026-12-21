// Smoke test 2.5.43 — reporte igual al Excel subido + Zebra directo (293).
// Electron real con xvfb, modo local: arranque 2.5.43, importación
// multi-pestaña conservando columnas originales, reporte con las
// mismas pestañas + ESTADO/FOTO (foto incrustada), botón «Imprimir
// en Zebra» visible solo en escritorio, IPC real sin Zebra en el
// sandbox (debe responder zebra-no-encontrada sin imprimir nada) y
// Word de 1/todas intacto.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-293-reporte-zebra.js
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE293_TMP || '/home/hatch/workspace/tmp/smoke293/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '559e84e3d85ac9134913b6117e5a1ea0';
const EXPECTED_BUNDLE_MD5 = 'd21ec1a7f37bd370cba5d55a89f39ef0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-293] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

// IPC real de main.js (misma lógica): ventana oculta, búsqueda de
// la Zebra por nombre e impresión por el driver del sistema.
const { seleccionarImpresoraZebra, construirHtmlEtiquetaZebra,
  opcionesImpresionEtiquetaZebra } = require(path.join(ROOT, 'detect.js'));
ipcMain.handle('desktop-imprimir-etiqueta-zebra', async (event, payload) => {
  const datos = payload || {};
  const usarDialogo = !!datos.usarDialogo;
  const win = new BrowserWindow({
    width: 212, height: 95, show: false, title: 'Etiqueta de inventario',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' +
      encodeURIComponent(construirHtmlEtiquetaZebra(datos)));
    let impresoras = [];
    try { impresoras = await win.webContents.getPrintersAsync(); } catch (e) { impresoras = []; }
    const zebra = seleccionarImpresoraZebra(impresoras);
    if (!zebra && !usarDialogo) {
      return { ok: false, razon: 'zebra-no-encontrada',
        impresoras: impresoras.map((p) => p.displayName || p.name || '').filter(Boolean) };
    }
    const opciones = opcionesImpresionEtiquetaZebra(usarDialogo ? null : zebra, usarDialogo);
    return await new Promise((resolve) => {
      win.webContents.print(opciones, (success, failureReason) => {
        if (success) resolve({ ok: true, impresora: zebra ? (zebra.displayName || zebra.name) : 'la impresora elegida', dialogo: usarDialogo });
        else if (/cancel/i.test(String(failureReason || ''))) resolve({ ok: false, razon: 'cancelado' });
        else resolve({ ok: false, razon: 'error', error: String(failureReason || 'error de impresión') });
      });
    });
  } finally {
    if (!win.isDestroyed()) win.close();
  }
});

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.43');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.43\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.43')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.42')===-1,
      desktopZebra: !!(window.Desktop && window.Desktop.imprimirEtiquetaZebra)};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja || !ready.desktopZebra) throw new Error('boot/versión/Desktop mal');
  const flujo = await js(win, `async function(){
    document.getElementById('btnGoInventarios').click();
    var vistaVisible = document.getElementById('viewInventarios').hidden === false;
    var fuente = buildXlsxWorkbook([
      { nombre: 'EQUIPOS',
        headers: ['#','DEPARTAMENTO','USUARIO','TIPO','EQUIPO','MARCA','MODELO','SERIE','RAM','ALMACENAMIENTO','PROCESADOR','S O','CARGADOR','OBSERVACIONES'],
        rows: [['1','Sistemas','Ana','Laptop','Laptop','Dell','Latitude','000123ABC','16 GB','512 GB','Intel i7','Windows 11','Sí','']] },
      { nombre: 'RADIOS',
        headers: ['#','EQUIPO','MARCA','MODELO','SERIE','AREA','OBSERVACIONES'],
        rows: [['1','Radio','Motorola','R2','RAD-293','Vigilancia','']] }
    ]);
    var parsed = invEquiposDesdeHojas(await invParseXlsxHojas(await fuente.arrayBuffer()));
    var inv = invCrear('Inventario Dr. Vagón', '2026-12-20', 'Dr. Vagón');
    var imp = invImportarEquipos(parsed.equipos, inv.id, parsed.hojas);
    var items = invItemsDe(inv.id);
    var laptop = items.filter(function(x){ return x.serieEsperada === '000123ABC'; })[0];
    var radio = items.filter(function(x){ return x.serieEsperada === 'RAD-293'; })[0];
    var foto = 'data:image/png;base64,' + invBytesBase64(qrPngBytes('foto-smoke-293', 3));
    invVerificarConFoto(laptop.id, foto);
    invVerificarConSerie(radio.id, 'RAD-293');
    laptop.verificadoPor = 'Gerardo Cruz'; radio.verificadoPor = 'Gerardo Cruz';
    invRenderDetalle();
    var botonesZebra = document.querySelectorAll('[data-inv-etiqueta-zebra]').length;
    var botonesWord = document.querySelectorAll('[data-inv-etiqueta]').length;
    var hojas = invReporteHojas(inv, invItemsDe(inv.id));
    var xlsx = invReporteXlsxBlob(inv, invItemsDe(inv.id));
    var zip = await invZipEntradas(await xlsx.arrayBuffer());
    var nombresZip = Object.keys(zip.entradas);
    var publicos = {};
    cloudUser = { uid: 'smoke293', email: 'smoke@checklist.local', nombre: 'Gerardo Cruz' };
    window.Cloud = window.Cloud || {};
    window.Cloud.upsertInventario = async function(){};
    window.Cloud.upsertInventarioItem = async function(){};
    window.Cloud.upsertInventarioPublico = async function(token, datos){ publicos[token] = datos; };
    CLOUD_ENABLED = true;
    var sinZebra = await invImprimirEtiquetaZebra(radio.id, {
      confirmarDialogo: async function(){ return false; } });
    window.__descargas293 = [];
    HTMLAnchorElement.prototype.click = function(){ window.__descargas293.push(this.download); };
    var una = await invGenerarEtiquetas(radio.id);
    document.getElementById('invEtiquetasAlcance').value = 'verificados';
    var todas = await invGenerarEtiquetas();
    return { vistaVisible: vistaVisible, agregados: imp.agregados,
      estructura: inv.excelHojas.map(function(h){ return h.nombre; }),
      botonesZebra: botonesZebra, botonesWord: botonesWord,
      hojasReporte: hojas.map(function(h){ return h.nombre; }),
      encabezadosEquipos: hojas[0].headers.length,
      estadoFoto: hojas[0].headers[14] === 'ESTADO' && hojas[0].headers[15] === 'FOTO',
      ramConservada: hojas[0].rows[0][8] === '16 GB',
      serieConCeros: hojas[0].rows[0][7] === '000123ABC',
      fotoIncrustada: nombresZip.indexOf('xl/media/image1.png') !== -1 &&
        nombresZip.indexOf('xl/drawings/drawing1.xml') !== -1,
      sinZebra: sinZebra,
      registroPublico: !!(radio.publicToken && publicos[radio.publicToken]),
      una: una.etiquetas, todas: todas.etiquetas,
      descargas: window.__descargas293 };
  }`);
  log('2-reporte-zebra', flujo);
  const ok = flujo.vistaVisible && flujo.agregados === 2 &&
    flujo.estructura.join(',') === 'EQUIPOS,RADIOS' &&
    flujo.botonesZebra === 2 && flujo.botonesWord === 2 &&
    flujo.hojasReporte.join(',') === 'EQUIPOS,RADIOS' &&
    flujo.encabezadosEquipos === 16 && flujo.estadoFoto &&
    flujo.ramConservada && flujo.serieConCeros && flujo.fotoIncrustada &&
    flujo.sinZebra && flujo.sinZebra.ok === false &&
    flujo.sinZebra.razon === 'zebra-no-encontrada' &&
    flujo.registroPublico && flujo.una === 1 && flujo.todas === 2;
  console.log('[SMOKE-293] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-293] ERROR', e && e.message); app.exit(1); });
