// Smoke test 2.5.40 — procedencia/sucursal en etiquetas de
// Inventarios (290). Electron real con xvfb, modo local:
// arranque 2.5.40, crear inventario «Dr. Vagón», verificar equipo,
// docx de etiquetas con «Procedencia: Dr. Vagón», editar el
// área/sucursal desde la UI y respaldo a ubicación.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-290-procedencia.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE290_TMP || '/home/hatch/workspace/tmp/smoke290/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '31108acea084b9b0cb6f6f6a93b7b671';
const EXPECTED_BUNDLE_MD5 = 'd21ec1a7f37bd370cba5d55a89f39ef0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-290] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.40');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.40\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.40')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.39')===-1};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja) throw new Error('boot/versión mal');
  const flujo = await js(win, `async function(){
    document.getElementById('btnGoInventarios').click();
    var vistaVisible = document.getElementById('viewInventarios').hidden === false;
    var inv = invCrear('Inventario Dr. Vagón', '2026-12-20', 'Dr. Vagón');
    var eq = invAgregarEquipo({ equipo: 'Radio Motorola EP450', tipoHardware: 'Radio',
      serie: 'RAD-001234', ubicacion: 'Oficina 1' });
    invVerificarConSerie(eq.id, 'RAD-001234');
    eq.verificadoPor = 'Gerardo Cruz';
    eq.verificadoEn = new Date(2026, 11, 20, 11, 30).getTime();
    invAsegurarTokenPublico(eq);
    var blob = invEtiquetasDocxBlob(inv, [eq]);
    var zip = await invZipEntradas(await blob.arrayBuffer());
    var xml = new TextDecoder().decode(await invZipLeer(zip, 'word/document.xml'));
    // Editar área/sucursal desde la UI del detalle.
    var campo = document.getElementById('invDetalleArea');
    var campoValor = campo ? campo.value : null;
    campo.value = 'Sucursal Editada';
    document.getElementById('btnInvAreaGuardar').click();
    var areaEditada = invFind(inv.id).area;
    var xml2 = new TextDecoder().decode(await invZipLeer(
      await invZipEntradas(await invEtiquetasDocxBlob(invFind(inv.id), [eq]).arrayBuffer()),
      'word/document.xml'));
    // Respaldo: sin sucursal manda la ubicación; sin ninguna, sin línea.
    var inv2 = invCrear('Sin Sucursal', '2026-12-20', '');
    var eq2 = invAgregarEquipo({ equipo: 'Laptop Dell', serie: 'LAP-001', ubicacion: 'Sucursal Norte' });
    invVerificarConSerie(eq2.id, 'LAP-001');
    eq2.verificadoPor = 'Gerardo Cruz';
    invAsegurarTokenPublico(eq2);
    var xml3 = new TextDecoder().decode(await invZipLeer(
      await invZipEntradas(await invEtiquetasDocxBlob(inv2, [eq2]).arrayBuffer()),
      'word/document.xml'));
    var eq3 = invAgregarEquipo({ equipo: 'Mouse Logitech', tipoHardware: 'Mouse', serie: 'MOU-001' });
    invVerificarConSerie(eq3.id, 'MOU-001');
    eq3.verificadoPor = 'Gerardo Cruz';
    invAsegurarTokenPublico(eq3);
    var xml4 = new TextDecoder().decode(await invZipLeer(
      await invZipEntradas(await invEtiquetasDocxBlob(inv2, [eq3]).arrayBuffer()),
      'word/document.xml'));
    return { vistaVisible: vistaVisible,
      procedencia: xml.indexOf('Procedencia: Dr. Vagón') !== -1,
      revisado: xml.indexOf('REVISADO') !== -1 && xml.indexOf('GERARDO') !== -1,
      pagina: xml.indexOf('<w:pgSz w:w="3175" w:h="1417"') !== -1,
      campoValor: campoValor, areaEditada: areaEditada,
      procedenciaEditada: xml2.indexOf('Procedencia: Sucursal Edi…') !== -1,
      respaldo: xml3.indexOf('Procedencia: Sucursal Nor…') !== -1,
      sinLinea: xml4.indexOf('Procedencia:') === -1 };
  }`);
  log('2-procedencia', flujo);
  const ok = flujo.vistaVisible && flujo.procedencia && flujo.revisado && flujo.pagina &&
    flujo.campoValor === 'Dr. Vagón' && flujo.areaEditada === 'Sucursal Editada' &&
    flujo.procedenciaEditada && flujo.respaldo && flujo.sinLinea;
  console.log('[SMOKE-290] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-290] ERROR', e && e.message); app.exit(1); });
