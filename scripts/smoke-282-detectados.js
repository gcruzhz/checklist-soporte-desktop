// Smoke test 2.5.32 — Equipos detectados por estado + BitLocker +
// Limpiar menú Inicio (282).
// Electron real con xvfb, modo local (firebase-config placeholder):
// arranque con versión 2.5.32, panel Equipos detectados con principal
// «Recién detectado» único y grupos Pendientes/Guardados/Entregados
// con contadores, línea BitLocker en la tarjeta, cambio de estado con
// clic real y botón «Limpiar menú Inicio» deshabilitado en Linux con
// su explicación (solo Windows).
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-282-detectados.js
// El www es el ./www del proyecto (copiado con node scripts/copy-www.js
// desde ../checklist-cloud/www, md5 verificado).
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = process.env.SMOKE282_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE282_TMP || '/home/hatch/workspace/tmp/smoke282/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE282_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = '27fb1b60a1e921f495f31296ae9427ac';
const EXPECTED_BUNDLE_MD5 = '128ddd2eb5d84df1cc8736347abcdf97';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-282] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-282] captura ' + p);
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
  await sleep(300);
  return { clicked: true, rect: vis };
}
async function esperarBoot(win) {
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      versionText: (document.body.textContent||'').indexOf('2.5.32')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.31')===-1,
      hasDesktop: !!window.Desktop,
      platform: window.Desktop && window.Desktop.platform,
      hasLimpiar: !!(window.Desktop && window.Desktop.limpiarMenuInicio)};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  return ready;
}

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.32: ' + idxMd5);
  if (bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 del bundle no coincide con 2.5.32: ' + bundleMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.32\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");

  const win = new BrowserWindow({
    width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  const consoleErrs = [];
  win.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrs.push(msg);
  });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  win.focus();

  const ready = await esperarBoot(win);
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const bootOk = ready.versionText === true && ready.sinVieja === true && ready.hasDesktop === true && ready.hasLimpiar === true;
  for (let i = 0; i < 20; i++) {
    const listo = await js(win, `function(){var s=document.getElementById('splash'); return !s || s.classList.contains('hide');}`);
    if (listo) break;
    await sleep(500);
  }
  await sleep(1500);

  // Sembrar detectados (como llegarían por suscripción) y abrir el panel.
  const sembrado = await js(win, `function(){
    var ahora = Date.now();
    function d(id, host, mins, estado, extra){ return Object.assign({id:id, hostname:host, marca:'Dell', modelo:'Pro 14', serie:id, tipo:'Laptop', cpu:'i7', ramGB:16, discoGB:512, so:'Windows 11 Pro', usado:false, detectadoEn:ahora-mins*60000, detectadoPor:'Gerardo'}, estado?{estado:estado}:{}, extra||{}); }
    detectados = [
      d('D-SIN','PC-SIN-ESTADO',50,null),
      d('D-GUARD','PC-GUARDADA',40,'guardado'),
      d('D-ENTR','PC-ENTREGADA',30,'entregado'),
      d('D-PEND','PC-PENDIENTE',20,'pendiente'),
      d('D-NUEVO','PC-NUEVA-282',1,'pendiente',{detalles:{bitlocker:{disponible:true,activado:true,estadoProteccion:'activada',estadoVolumen:'cifrado',porcentajeCifrado:100,volumen:'C:'}}})
    ];
    renderDetectados();
    return { n: detectados.length };
  }`);
  log('2-sembrado', sembrado);
  const clicPrep = await mouseClick(win, '#btnGoPreparar');
  await sleep(500);
  const clicDet = await mouseClick(win, '#btnShowDet');
  await sleep(600);
  const panel = await js(win, `function(){
    var html = document.getElementById('detList').innerHTML;
    return {
      detBoxHidden: document.getElementById('detBox').hidden,
      principal: html.indexOf('Recién detectado') !== -1,
      principalUnico: (html.match(/PC-NUEVA-282/g)||[]).length === 1,
      pendientes2: html.indexOf('Pendientes (2)') !== -1,
      guardados1: html.indexOf('Guardados (1)') !== -1,
      entregados1: html.indexOf('Entregados (1)') !== -1,
      bitlocker: html.indexOf('BitLocker: Activado · Protección activada · 100% cifrado · C:') !== -1,
      estadoBtns: !!document.querySelector('[data-det-estado="D-NUEVO"][data-estado="guardado"]'),
      limpiarDisabled: document.getElementById('btnLimpiarInicio').disabled,
      limpiarNota: document.getElementById('inicioCleanNote').textContent,
      limpiarTexto: document.getElementById('btnLimpiarInicio').textContent.trim()
    };}`);
  log('3-panel', { clicPrep, clicDet, panel });
  const panelOk = clicPrep.clicked === true && clicDet.clicked === true && panel.detBoxHidden === false &&
    panel.principal === true && panel.principalUnico === true && panel.pendientes2 === true &&
    panel.guardados1 === true && panel.entregados1 === true && panel.bitlocker === true && panel.estadoBtns === true;
  const limpiarOk = panel.limpiarDisabled === true && panel.limpiarTexto.indexOf('Limpiar menú Inicio') !== -1 &&
    (panel.limpiarNota.indexOf('no aplica') !== -1 || panel.limpiarNota.indexOf('solo') !== -1 || panel.limpiarNota.indexOf('Solo') !== -1);
  await shot(win, 'smoke282-detectados.png');

  // Clic real: principal pendiente -> guardado (local, sin nube).
  const clicEstado = await mouseClick(win, '[data-det-estado="D-NUEVO"][data-estado="guardado"]');
  await sleep(600);
  const trasEstado = await js(win, `function(){
    var d = detectados.find(function(x){return x.id==='D-NUEVO';});
    var html = document.getElementById('detList').innerHTML;
    return { estado: d && d.estado, principalUnico: (html.match(/PC-NUEVA-282/g)||[]).length === 1,
      guardadoMarcado: (function(){var b=document.querySelector('[data-det-estado="D-NUEVO"][data-estado="guardado"]'); return !!b && b.getAttribute('aria-pressed')==='true';})(),
      toast: document.getElementById('toast').textContent || '' };
  }`);
  log('4-cambio-estado', { clicEstado, trasEstado });
  const estadoOk = clicEstado.clicked === true && trasEstado.estado === 'guardado' &&
    trasEstado.principalUnico === true && trasEstado.guardadoMarcado === true;
  await shot(win, 'smoke282-estado-guardado.png');

  const conocidos = function (m) {
    return m.indexOf('synapse is not defined') !== -1 ||
      m.indexOf('Electron Security Warning') !== -1 ||
      m.indexOf('Insecure Content-Security-Policy') !== -1;
  };
  const consoleNuevos = consoleErrs.filter(function (m) { return !conocidos(m); });
  log('5-errores', { consoleErrs: consoleErrs.slice(0, 8), consoleNuevos });

  const ok = bootOk && panelOk && limpiarOk && estadoOk && consoleNuevos.length === 0;
  console.log('[SMOKE-282] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-282] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-282] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-282] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
