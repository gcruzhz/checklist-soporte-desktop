// Smoke test 2.5.42 — sigue el rollo, imprimir 1 o todas (292).
// Electron real con xvfb, modo local: arranque 2.5.42, sin selector
// de formato hoja, botón individual por equipo, Word de 1 etiqueta y
// Word de todas (una página 56 × 25 mm por etiqueta), QR alineado a
// la Zebra GC420t de 203 dpi (135 puntos) y registro público creado.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-291-etiqueta-individual.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE292_TMP || '/home/hatch/workspace/tmp/smoke292/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '28e0b5794a67a4ab365d2e9cb768ed77';
const EXPECTED_BUNDLE_MD5 = 'd21ec1a7f37bd370cba5d55a89f39ef0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-292] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.42');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.42\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.42')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.40')===-1};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja) throw new Error('boot/versión mal');
  const flujo = await js(win, `async function(){
    document.getElementById('btnGoInventarios').click();
    var vistaVisible = document.getElementById('viewInventarios').hidden === false;
    var sinSelectorHoja = !document.getElementById('invEtiquetasFormato');
    var inv = invCrear('Inventario Dr. Vagón', '2026-12-20', 'Dr. Vagón');
    var eq1 = invAgregarEquipo({ equipo: 'Radio Motorola EP450', tipoHardware: 'Radio',
      serie: 'RAD-001234', ubicacion: 'Oficina 1' });
    invVerificarConSerie(eq1.id, 'RAD-001234');
    eq1.verificadoPor = 'Gerardo Cruz';
    eq1.verificadoEn = new Date(2026, 11, 20, 12, 30).getTime();
    delete eq1.publicToken;
    var eq2 = invAgregarEquipo({ equipo: 'Laptop HP ProBook 440', tipoHardware: 'Computadora/Laptop',
      serie: 'LAP-001', ubicacion: 'Oficina 2' });
    invVerificarConSerie(eq2.id, 'LAP-001');
    eq2.verificadoPor = 'Gerardo Cruz';
    eq2.verificadoEn = new Date(2026, 11, 20, 12, 35).getTime();
    invRenderDetalle();
    var botonesIndividuales = document.querySelectorAll('[data-inv-etiqueta]').length;
    var publicos = {};
    cloudUser = { uid: 'smoke292', email: 'smoke@checklist.local', nombre: 'Gerardo Cruz' };
    window.Cloud = window.Cloud || {};
    window.Cloud.upsertInventario = async function(){};
    window.Cloud.upsertInventarioItem = async function(){};
    window.Cloud.upsertInventarioPublico = async function(token, datos){ publicos[token] = datos; };
    CLOUD_ENABLED = true;
    window.__descargas291 = [];
    HTMLAnchorElement.prototype.click = function(){ window.__descargas291.push(this.download); };
    var una = await invGenerarEtiquetas(eq1.id);
    var zipUna = await invZipEntradas(await una.blob.arrayBuffer());
    var xmlUna = new TextDecoder().decode(await invZipLeer(zipUna, 'word/document.xml'));
    var pngUna = await invZipLeer(zipUna, 'word/media/qr1.png');
    function u32(b, o){ return ((b[o]<<24)|(b[o+1]<<16)|(b[o+2]<<8)|b[o+3])>>>0; }
    document.getElementById('invEtiquetasAlcance').value = 'verificados';
    var todas = await invGenerarEtiquetas();
    var zipTodas = await invZipEntradas(await todas.blob.arrayBuffer());
    var xmlTodas = new TextDecoder().decode(await invZipLeer(zipTodas, 'word/document.xml'));
    var mediaTodas = Object.keys(zipTodas.entradas).filter(function(k){ return k.indexOf('word/media/qr') === 0; });
    return { vistaVisible: vistaVisible, sinSelectorHoja: sinSelectorHoja,
      botonesIndividuales: botonesIndividuales,
      una: una.etiquetas, unaIndividual: una.individual, unaNombre: una.name,
      unaSincronizados: una.sincronizados,
      registroPublico: !!(eq1.publicToken && publicos[eq1.publicToken] &&
        publicos[eq1.publicToken].serieCapturada === 'RAD-001234'),
      unaPaginas: (xmlUna.match(/<w:pageBreakBefore\\/>/g) || []).length + 1,
      geometria: xmlUna.indexOf('<w:pgSz w:w="3175" w:h="1417"') !== -1 &&
        xmlUna.indexOf('<w:pgMar w:top="30" w:right="50" w:bottom="30" w:left="50"') !== -1 &&
        xmlUna.indexOf('<wp:extent cx="608099" cy="608099"/>') !== -1 &&
        xmlUna.indexOf('<w:color w:val="000000"/>') !== -1,
      png135: u32(pngUna, 16) === 135 && u32(pngUna, 20) === 135 && pngUna[24] === 1,
      contenido: xmlUna.indexOf('REVISADO') !== -1 && xmlUna.indexOf('GERARDO') !== -1 &&
        xmlUna.indexOf('Procedencia: Dr. Vagón') !== -1,
      todas: todas.etiquetas, todasIndividual: todas.individual,
      todasPaginas: (xmlTodas.match(/<w:pageBreakBefore\\/>/g) || []).length + 1,
      mediaTodas: mediaTodas.length,
      descargas: window.__descargas291 };
  }`);
  log('2-etiqueta-individual', flujo);
  const ok = flujo.vistaVisible && flujo.sinSelectorHoja && flujo.botonesIndividuales === 2 &&
    flujo.una === 1 && flujo.unaIndividual && flujo.unaNombre === 'etiqueta-rad-001234.docx' &&
    flujo.unaSincronizados === 1 && flujo.registroPublico && flujo.unaPaginas === 1 &&
    flujo.geometria && flujo.png135 && flujo.contenido &&
    flujo.todas === 2 && !flujo.todasIndividual && flujo.todasPaginas === 2 && flujo.mediaTodas === 2;
  console.log('[SMOKE-292] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-292] ERROR', e && e.message); app.exit(1); });
