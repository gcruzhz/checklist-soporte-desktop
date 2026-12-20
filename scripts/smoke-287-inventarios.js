// Smoke test 2.5.37 — fuera Técnico IA e Invgate, entra Inventarios (287).
// Electron real con xvfb, modo local (firebase-config placeholder):
// arranque con versión 2.5.37, sin tarjetas/vistas/IPC de Técnico IA
// ni Invgate, tarjeta y vista de Inventarios, crear inventario,
// agregar equipo a mano, parsear un Excel generado en la página,
// verificar con serie, diferencia señalada, reporte Excel/PDF y
// módulo apagable (oculto analista / atenuado admin).
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-287-inventarios.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE287_TMP || '/home/hatch/workspace/tmp/smoke287/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = 'cbd9d4e557239812192b2f258a7853ff';
const EXPECTED_BUNDLE_MD5 = 'ad554877360ba1dbf6b2512316fca1af';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-287] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.37');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.37\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.37')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.36')===-1};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja) throw new Error('boot/versión mal');
  const ui = await js(win, `function(){
    document.getElementById('btnGoInventarios').click();
    var vista = document.getElementById('viewInventarios');
    return { tarjeta: !!document.getElementById('btnGoInventarios'),
      vistaVisible: vista.hidden === false,
      sinTecnicoIA: !document.getElementById('btnGoTecnicoIA') && !document.getElementById('viewTecnicoIA'),
      sinInvgate: !document.getElementById('btnGoInvgate') && !document.getElementById('viewInvgate') &&
        !document.getElementById('fInvgateToken'),
      sinIpc: typeof window.Desktop.tecnicoDiagnosticar === 'undefined' &&
        typeof window.Desktop.invgatePeticion === 'undefined',
      solucionar: !!document.getElementById('btnGoSolucionar') && !!document.getElementById('viewSolucionar'),
      modulos: MODULOS.length,
      modulo: MODULOS.some(function(m){return m.id==='inventarios';}),
      sinModulosViejos: !MODULOS.some(function(m){return m.id==='tecnicoIA'||m.id==='invgate';}) };}`);
  log('2-vista', ui);
  const flujo = await js(win, `async function(){
    var inv = invCrear('Inventario Smoke', '2026-12-20', 'Sucursal Smoke');
    var eq = invAgregarEquipo({ equipo: 'Laptop Dell', serie: 'SMK12345',
      ubicacion: 'Oficina', responsable: 'Ana' });
    var xlsx = buildXlsxFromTable(['Equipo','Serie','Ubicación','Responsable'],
      [['PC HP','SMK98765','Almacén','Luis']], 'Equipos');
    var parsed = invEquiposDesdeFilas(await invParseXlsx(await xlsx.arrayBuffer()));
    var imp = invImportarEquipos(parsed.equipos);
    var items = invItemsDe(inv.id);
    var pc = items.filter(function(x){ return x.serieEsperada === 'SMK98765'; })[0];
    var verif = invVerificarConSerie(eq.id, 'SMK12345');
    var dif = invVerificarConSerie(pc.id, 'OTRA00000');
    var avance = document.getElementById('invAvance').textContent;
    var repXlsx = invReporteXlsxBlob(inv, invItemsDe(inv.id));
    var repPdf = await invReportePdfBlob(inv, invItemsDe(inv.id));
    cloudRole = 'usuario';
    modulosAplicar({ inventarios: false });
    var oculto = document.getElementById('btnGoInventarios').hidden === true;
    cloudRole = 'admin';
    modulosAplicar({ inventarios: false });
    var atenuado = document.getElementById('btnGoInventarios').hidden === false &&
      document.getElementById('btnGoInventarios').classList.contains('modulo-off');
    modulosAplicar({});
    cloudRole = null;
    return { creado: !!inv, equipos: invItemsDe(inv.id).length,
      importados: imp.agregados, verif: verif, dif: dif,
      avance: avance, xlsxSize: repXlsx.size, pdfSize: repPdf.size,
      pdfTipo: repPdf.type, ocultoAnalista: oculto, atenuadoAdmin: atenuado };
  }`);
  log('3-flujo-inventario', flujo);
  const ok = ui.tarjeta && ui.vistaVisible && ui.sinTecnicoIA && ui.sinInvgate &&
    ui.sinIpc && ui.solucionar && ui.modulos === 11 && ui.modulo && ui.sinModulosViejos &&
    flujo.creado && flujo.equipos === 2 && flujo.importados === 1 &&
    flujo.verif === 'verificado' && flujo.dif === 'diferencia' &&
    flujo.avance.indexOf('Verificados 1 de 2') !== -1 &&
    flujo.xlsxSize > 1000 && flujo.pdfSize > 1000 && flujo.pdfTipo === 'application/pdf' &&
    flujo.ocultoAnalista && flujo.atenuadoAdmin;
  console.log('[SMOKE-287] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-287] ERROR', e); app.exit(1); });
