// Smoke test 2.5.49 — Mochila de proyecto (299): módulo nuevo en
// Inicio, mochila precargada con los 6 materiales base, check y
// avance, editar/agregar/borrar material, Excel CANTIDAD|UMB|
// DESCRIPCION y texto WhatsApp exacto.
// Electron real con xvfb:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-299-mochila.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE299_TMP || '/home/hatch/workspace/tmp/smoke299/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '37709ffb3744495cc305aebe8a0c8e6e';
const EXPECTED_BUNDLE_MD5 = '529aad898d1a86b5180220da1d2f4a7c';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-299] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }
async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.49');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.49\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.49')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.48')===-1,
      boton: !!document.getElementById('btnGoMochilas')};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja || !ready.boton) {
    throw new Error('boot/versión/botón mal');
  }
  const flujo = await js(win, `async function(){
    document.getElementById('btnGoMochilas').click();
    CLOUD_ENABLED = false;
    cloudUser = { uid: 'smoke299', email: 'g@checklist.local', nombre: 'Gerardo' };
    cloudRole = 'analista';
    mochilas = []; mochilaSeleccionada = null;
    mochilaRenderLista(); mochilaRenderDetalle();
    var vistaOk = !document.getElementById('viewMochilas').hidden;
    // Crear desde el formulario real: nace con los 6 materiales base.
    document.getElementById('fMochilaNombre').value = 'Proyecto Saltillo';
    document.getElementById('fMochilaFecha').value = '2026-12-24';
    document.getElementById('btnMochilaCrear').click();
    var m = mochilas[0];
    var creadaOk = !!m && mochilas.length === 1 && m.materiales.length === 6 &&
      m.materiales[0].descripcion.includes('X004SLKZET') &&
      m.materiales[4].cantidad === 2 &&
      document.getElementById('mochilaMateriales').innerHTML.includes('COMPUKLIN') &&
      document.getElementById('mochilaAvance').textContent === '0 de 6 en la mochila · faltan 6';
    // Marcar 4 con el check real de la tarjeta.
    for (var i = 0; i < 4; i++) {
      var chk = document.querySelector('[data-mochila-check="' + m.materiales[i].id + '"]');
      chk.checked = true;
      chk.dispatchEvent(new Event('change', { bubbles: true }));
    }
    var checkOk = mochilaResumen(m).enMochila === 4 &&
      document.getElementById('mochilaAvance').textContent === '4 de 6 en la mochila · faltan 2' &&
      document.getElementById('mochilaLista').innerHTML.includes('4/6 en la mochila');
    // Editar un material con el panel real.
    document.querySelector('[data-mochila-editar="' + m.materiales[4].id + '"]').click();
    document.getElementById('mochilaEditCantidad-' + m.materiales[4].id).value = '3';
    document.querySelector('[data-mochila-editar-guardar="' + m.materiales[4].id + '"]').click();
    var editarOk = m.materiales[4].cantidad === 3;
    // Agregar y borrar material desde el formulario.
    document.getElementById('fMochilaMatCantidad').value = '4';
    document.getElementById('fMochilaMatDescripcion').value = 'Guantes de nitrilo talla M';
    document.getElementById('btnMochilaMatAgregar').click();
    var agregarOk = m.materiales.length === 7 &&
      m.materiales[6].umb === 'PIEZA';
    mochilaEliminarMaterial(m.materiales[6].id);
    var borrarOk = m.materiales.length === 6;
    // Excel y WhatsApp exactos.
    var hojas = await invParseXlsxHojas(await mochilaReporteXlsxBlob(m).arrayBuffer());
    var blob299 = mochilaReporteXlsxBlob(m);
    var crudo299 = '';
    var bytes299 = new Uint8Array(await blob299.arrayBuffer());
    for (var i299 = 0; i299 < bytes299.length; i299++) crudo299 += String.fromCharCode(bytes299[i299]);
    var excelOk = hojas.length === 1 && hojas[0].filas.length === 10 &&
      hojas[0].filas[0][0] === '🎒 Mochila de proyecto: Proyecto Saltillo' &&
      hojas[0].filas[2].join('|') === 'CANTIDAD|UMB|DESCRIPCION' &&
      hojas[0].filas[9][0] === '4 de 6 en la mochila · faltan 2' &&
      crudo299.indexOf('FF0F766E') !== -1 &&
      crudo299.indexOf('mergeCell ref="A1:C1"') !== -1 &&
      crudo299.indexOf('fitToWidth="1"') !== -1 &&
      mochilaReporteNombre(m) === 'mochila-proyecto-saltillo.xlsx';
    var texto = mochilaTextoWhatsApp(m);
    var waOk = texto.indexOf('🎒 Mochila de proyecto: Proyecto Saltillo\\n📅 Fecha: 24/12/2026\\n\\n✅ 1 PIEZA — Sopladora') === 0 &&
      texto.endsWith('4 de 6 en la mochila · faltan 2');
    return { vistaOk: vistaOk, creadaOk: creadaOk, checkOk: checkOk,
      editarOk: editarOk, agregarOk: agregarOk, borrarOk: borrarOk,
      excelOk: excelOk, waOk: waOk };
  }`);
  log('2-mochila', flujo);
  const ok = flujo.vistaOk && flujo.creadaOk && flujo.checkOk &&
    flujo.editarOk && flujo.agregarOk && flujo.borrarOk &&
    flujo.excelOk && flujo.waOk;
  console.log('[SMOKE-299] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-299] ERROR', e && e.message); app.exit(1); });
