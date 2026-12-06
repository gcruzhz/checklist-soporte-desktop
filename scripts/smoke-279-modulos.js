// Smoke test 2.5.29 — Módulos activables por el admin (279).
// Lo nuevo en 2.5.29 (misma web del repo cloud):
// (1) Panel «🧩 Módulos» en Usuarios con interruptor por cada una de
// las 9 secciones de Inicio (remoto es el noveno módulo).
// (2) Módulo apagado: botón oculto para el analista + guarda de ruta
// en showVista (aviso «desactivado»); el admin lo ve atenuado.
// (3) Sin conexión, el último estado conocido en localStorage manda.
// En modo local (sin nube) el rol es de usuario normal, así que el
// humo ejerce (2) y (3) por el caché: con la caché sembrada, mant y
// remoto se ocultan; al limpiarla, vuelven los 9 botones.
// Corre con el Electron de node_modules:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-279-modulos.js
// El www es el ./www del proyecto (copiado con node scripts/copy-www.js
// desde ../checklist-cloud/www, md5 verificado). firebase-config.js se
// sustituye por placeholder (modo local sin nube): el login real con
// Firebase NO se ejerce aquí; los botones se pulsan con clics reales.
// Logs y capturas en docs/smoke279-*.
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = process.env.SMOKE279_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE279_TMP || '/home/hatch/workspace/tmp/smoke279/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE279_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = '0414be902bcf022a2e11a1563ccaf9df';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-279] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-279] captura ' + p);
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
async function esperarBoot(win) {
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      versionText: (document.body.textContent||'').indexOf('2.5.29')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.28')===-1,
      hasDesktop: !!window.Desktop};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  return ready;
}
const BTNS279 = ['btnGoPreparar', 'btnGoRec', 'btnGoFor', 'btnGoMant', 'btnGoResp', 'btnGoAcuse', 'btnGoCarta', 'btnGoSolucionar', 'btnGoRemoto'];

async function main() {
  // 0. www del ./www del proyecto (copiado con copy-www.js): md5 verificado.
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  log('0-www-origen', { src: 'proyecto-www', md5: idxMd5, esperado: EXPECTED_WWW_MD5, coincide: idxMd5 === EXPECTED_WWW_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.29: ' + idxMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.29\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const preloadPath = path.join(ROOT, 'preload.js');
  log('0-preload', { preloadPath });

  const win = new BrowserWindow({
    width: 1200, height: 800, title: 'Checklist de Soporte',
    webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  const consoleErrs = [];
  win.webContents.on('console-message', (e, level, msg) => {
    if (level === 2 || /error/i.test(msg)) consoleErrs.push(msg);
  });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  win.focus();

  // 1. Arranque en modo local: versión 2.5.29 y nada de 2.5.28.
  const ready = await esperarBoot(win);
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const bootOk = ready.versionText === true && ready.sinVieja === true && ready.hasDesktop === true;
  const splashOk = await esperarSplash(win);
  log('1b-splash-quitado', { splashOk });
  await sleep(1500);

  // 2. Inicio con los 9 botones visibles (todo activo por defecto).
  const nueve = await js(win, `function(){var r={};
    ${JSON.stringify(BTNS279)}.forEach(function(id){var b=document.getElementById(id); r[id]=b ? !b.hidden : null;});
    return r;}`);
  log('2-nueve-botones', nueve);
  const nueveOk = BTNS279.every((id) => nueve[id] === true);
  await shot(win, 'smoke279-inicio.png');

  // 3. Caché sembrada (mant + remoto apagados) + recarga: esos dos
  // botones se ocultan, los otros 7 siguen visibles.
  await js(win, `function(){localStorage.setItem('checklist-modulos-v1', JSON.stringify({mant:false,remoto:false})); return true;}`);
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  const ready2 = await esperarBoot(win);
  log('3-boot-tras-cache', { authReady: ready2 && ready2.authReady, mainHidden: ready2 && ready2.mainHidden });
  if (!ready2 || !ready2.authReady || ready2.mainHidden) throw new Error('no llegó al modo local tras recargar');
  await esperarSplash(win);
  await sleep(800);
  const ocultos = await js(win, `function(){var r={};
    ${JSON.stringify(BTNS279)}.forEach(function(id){var b=document.getElementById(id); r[id]=b ? !b.hidden : null;});
    return r;}`);
  log('3b-botones-con-cache', ocultos);
  const ocultosOk = ocultos.btnGoMant === false && ocultos.btnGoRemoto === false &&
    ['btnGoPreparar', 'btnGoRec', 'btnGoFor', 'btnGoResp', 'btnGoAcuse', 'btnGoCarta', 'btnGoSolucionar'].every((id) => ocultos[id] === true);
  await shot(win, 'smoke279-modulos-ocultos.png');

  // 4. Entrada directa a un módulo apagado: showVista('mant') vuelve
  // a Inicio con el aviso; entrar a uno activo sí abre su vista.
  const guarda = await js(win, `function(){
    showVista('mant');
    var g1 = { mantHidden: document.getElementById('viewMant').hidden, inicioHidden: document.getElementById('viewInicio').hidden,
      toast: (document.getElementById('toast').textContent||'') };
    showVista('resp');
    var g2 = { respHidden: document.getElementById('viewResp').hidden, inicioHidden: document.getElementById('viewInicio').hidden };
    showVista('inicio');
    return { g1, g2 };}`);
  log('4-guarda-ruta', guarda);
  const guardaOk = guarda.g1.mantHidden === true && guarda.g1.inicioHidden === false &&
    guarda.g1.toast.indexOf('desactivado') !== -1 &&
    guarda.g2.respHidden === false && guarda.g2.inicioHidden === true;

  // 5. Sin caché (todo activo): los 9 vuelven; clic REAL en
  // «Ver pantalla remota» abre su vista.
  await js(win, `function(){localStorage.removeItem('checklist-modulos-v1'); return true;}`);
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  const ready3 = await esperarBoot(win);
  if (!ready3 || !ready3.authReady || ready3.mainHidden) throw new Error('no llegó al modo local tras limpiar caché');
  await esperarSplash(win);
  await sleep(800);
  const nueve2 = await js(win, `function(){var r={};
    ${JSON.stringify(BTNS279)}.forEach(function(id){var b=document.getElementById(id); r[id]=b ? !b.hidden : null;});
    return r;}`);
  log('5-nueve-de-nuevo', nueve2);
  const nueve2Ok = BTNS279.every((id) => nueve2[id] === true);
  const clicRemoto = await mouseClick(win, '#btnGoRemoto');
  await sleep(600);
  const vistaRemoto = await js(win, `function(){return {
    remotoHidden: document.getElementById('viewRemoto').hidden,
    inicioHidden: document.getElementById('viewInicio').hidden};}`);
  log('5b-clic-remoto', { clicRemoto, vistaRemoto });
  const remotoOk = clicRemoto.clicked === true && vistaRemoto.remotoHidden === false && vistaRemoto.inicioHidden === true;
  await shot(win, 'smoke279-remoto.png');

  // 6. Errores nuevos de consola (se ignoran los conocidos del sandbox).
  await js(win, `function(){window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(String(e.message));});return true;}`);
  await sleep(1000);
  const finalErrs = await js(win, `function(){return {errs: window.__errs || []};}`);
  const conocidos = function (m) {
    return m.indexOf('synapse is not defined') !== -1 ||
      m.indexOf('Electron Security Warning') !== -1 ||
      m.indexOf('Insecure Content-Security-Policy') !== -1;
  };
  const consoleNuevos = consoleErrs.filter(function (m) { return !conocidos(m); });
  const errsNuevos = (finalErrs.errs || []).filter(function (m) { return !conocidos(m); });
  log('6-errores', { consoleErrs: consoleErrs.slice(0, 8), consoleNuevos, errsNuevos });

  const ok = bootOk && splashOk && nueveOk && ocultosOk && guardaOk && nueve2Ok && remotoOk &&
    consoleNuevos.length === 0 && errsNuevos.length === 0;
  console.log('[SMOKE-279] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-279] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-279] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-279] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
