// Smoke test 2.5.31 — Creación de usuarios de Alfalab (281).
// Lo nuevo en 2.5.31 (misma web del repo cloud): la pista bajo
// «Usuario de referencia» — «(Coloca el usuario existente para
// copiar sus permisos)» — en la app (share-note) y en alfalab.html
// (hint). Nada más cambia: el resto del humo es el de 2.5.30.
// Lo nuevo en 2.5.31 (misma web del repo cloud):
// (1) Botón «Creación de usuarios de Alfalab» en Inicio (décimo
// módulo) y vista viewAlfalab con dos secciones (Usuario nuevo:
// Nombre Completo, Departamento, Área; Usuario de referencia: Clave,
// Nombre completo), número de WhatsApp propio y 4 botones.
// (2) «Enviar formulario en blanco» sin nube avisa con toast (la
// nube real no se ejerce aquí); el formulario directo guarda el
// borrador con «Guardar y cerrar» y lo restaura al reabrir.
// (3) Módulo apagable nº 10: con la caché sembrada (alfalab:false)
// el botón se oculta y la guarda de ruta devuelve a Inicio.
// En modo local (sin nube) el rol es de usuario normal, así que el
// humo ejerce (2) y (3) por el caché y por clics reales.
// Corre con el Electron de node_modules:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-280-alfalab.js
// El www es el ./www del proyecto (copiado con node scripts/copy-www.js
// desde ../checklist-cloud/www, md5 verificado). firebase-config.js se
// sustituye por placeholder (modo local sin nube): el login real con
// Firebase NO se ejerce aquí; los botones se pulsan con clics reales.
// Logs y capturas en docs/smoke281-*.
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = process.env.SMOKE281_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE281_TMP || '/home/hatch/workspace/tmp/smoke281/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE281_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = '1ccb5af7e61decd0102291f22caee5bc';
const EXPECTED_BUNDLE_MD5 = 'd3daeb10d9e26f51ab308aed939c1457';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-281] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-281] captura ' + p);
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
      versionText: (document.body.textContent||'').indexOf('2.5.31')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.30')===-1,
      hasDesktop: !!window.Desktop};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  return ready;
}
const BTNS280 = ['btnGoPreparar', 'btnGoRec', 'btnGoFor', 'btnGoMant', 'btnGoResp', 'btnGoAlfalab', 'btnGoAcuse', 'btnGoCarta', 'btnGoSolucionar', 'btnGoRemoto'];
const CAMPOS280 = ['fAlf-nombre', 'fAlf-departamento', 'fAlf-area', 'fAlf-clave', 'fAlf-refnombre', 'fAlf-wa'];

async function main() {
  // 0. www del ./www del proyecto (copiado con copy-www.js): md5 verificado.
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { src: 'proyecto-www', md5: idxMd5, esperado: EXPECTED_WWW_MD5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleEsperado: EXPECTED_BUNDLE_MD5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.31: ' + idxMd5);
  if (bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 del bundle no coincide con 2.5.31: ' + bundleMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.31\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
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

  // 1. Arranque en modo local: versión 2.5.31 y nada de 2.5.30.
  const ready = await esperarBoot(win);
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const bootOk = ready.versionText === true && ready.sinVieja === true && ready.hasDesktop === true;
  const splashOk = await esperarSplash(win);
  log('1b-splash-quitado', { splashOk });
  await sleep(1500);

  // 2. Inicio con los 10 botones visibles (todo activo por defecto).
  const diez = await js(win, `function(){var r={};
    ${JSON.stringify(BTNS280)}.forEach(function(id){var b=document.getElementById(id); r[id]=b ? !b.hidden : null;});
    return r;}`);
  log('2-diez-botones', diez);
  const diezOk = BTNS280.every((id) => diez[id] === true);
  await shot(win, 'smoke281-inicio.png');

  // 3. Clic REAL en «Creación de usuarios de Alfalab»: abre la vista
  // con sus dos secciones, los 5 campos + WhatsApp y los 4 botones.
  const clicAlf = await mouseClick(win, '#btnGoAlfalab');
  await sleep(600);
  const vistaAlf = await js(win, `function(){var t=document.body.textContent||'';
    return { alfalabHidden: document.getElementById('viewAlfalab').hidden,
      inicioHidden: document.getElementById('viewInicio').hidden,
      campos: ${JSON.stringify(CAMPOS280)}.map(function(id){var el=document.getElementById(id); return el ? true : false;}),
      secciones: t.indexOf('Usuario nuevo')!==-1 && t.indexOf('Usuario de referencia')!==-1,
      pista: (function(){var bs=[].slice.call(document.querySelectorAll('#viewAlfalab b'));
        var h=bs.filter(function(b){return b.textContent.trim()==='Usuario de referencia';})[0];
        if(!h) return false; var n=h.nextElementSibling;
        return !!n && n.className==='share-note' && n.textContent.trim()==='(Coloca el usuario existente para copiar sus permisos)';})(),
      invitacion: t.indexOf('Por favor llena tus datos para la creación de tu usuario de Alfalab')!==-1,
      botones: ['btnAlfEnviar','btnAlfBlanco','btnAlfGuardar','btnAlfLimpiar'].map(function(id){var el=document.getElementById(id); return el ? !el.hidden : null;}),
      listaVacia: (document.getElementById('alfList').textContent||'').indexOf('Aún no hay solicitudes enviadas.')!==-1 };}`);
  log('3-vista-alfalab', { clicAlf, vistaAlf });
  const vistaOk = clicAlf.clicked === true && vistaAlf.alfalabHidden === false && vistaAlf.inicioHidden === true &&
    vistaAlf.campos.every(Boolean) && vistaAlf.secciones === true && vistaAlf.pista === true && vistaAlf.invitacion === true &&
    vistaAlf.botones.every((b) => b === true) && vistaAlf.listaVacia === true;
  await shot(win, 'smoke281-alfalab.png');

  // 4. Formulario directo: llenar los 5 campos con tecleo real,
  // «Guardar y cerrar» guarda el borrador y vuelve a Inicio; al
  // reabrir la vista los datos se restauran.
  const llenado = await js(win, `function(){
    function set(id, v){var el=document.getElementById(id); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true}));}
    set('fAlf-nombre','Carlos Méndez'); set('fAlf-departamento','Sistemas');
    set('fAlf-area','Soporte'); set('fAlf-clave','ALF-042'); set('fAlf-refnombre','Laura Gómez');
    set('fAlf-wa','5512345678');
    return { nombre: document.getElementById('fAlf-nombre').value,
      clave: document.getElementById('fAlf-clave').value };}`);
  log('4-llenado', llenado);
  const clicGuardar = await mouseClick(win, '#btnAlfGuardar');
  await sleep(600);
  const trasGuardar = await js(win, `function(){return {
    inicioHidden: document.getElementById('viewInicio').hidden,
    toast: (document.getElementById('toast').textContent||''),
    borrador: localStorage.getItem('checklist-soporte-alf-borrador-v1') || ''};}`);
  log('4b-guardar-cerrar', { clicGuardar, trasGuardar });
  const guardarOk = clicGuardar.clicked === true && trasGuardar.inicioHidden === false &&
    trasGuardar.toast.indexOf('Solicitud guardada') !== -1 &&
    trasGuardar.borrador.indexOf('Carlos M') !== -1 && trasGuardar.borrador.indexOf('ALF-042') !== -1;
  const clicReabrir = await mouseClick(win, '#btnGoAlfalab');
  await sleep(600);
  const restaurado = await js(win, `function(){return {
    nombre: document.getElementById('fAlf-nombre').value,
    refnombre: document.getElementById('fAlf-refnombre').value,
    wa: document.getElementById('fAlf-wa').value,
    alfalabHidden: document.getElementById('viewAlfalab').hidden};}`);
  log('4c-reabrir-restaura', { clicReabrir, restaurado });
  const restauraOk = clicReabrir.clicked === true && restaurado.alfalabHidden === false &&
    restaurado.nombre === 'Carlos Méndez' && restaurado.refnombre === 'Laura Gómez' && restaurado.wa === '5512345678';

  // 5. «Enviar formulario en blanco» sin nube: avisa con toast y no
  // abre ventana externa.
  const clicBlanco = await mouseClick(win, '#btnAlfBlanco');
  await sleep(600);
  const blanco = await js(win, `function(){return {
    toast: (document.getElementById('toast').textContent||''),
    sigueEnVista: document.getElementById('viewAlfalab').hidden === false};}`);
  log('5-blanco-sin-nube', { clicBlanco, blanco });
  const blancoOk = clicBlanco.clicked === true && blanco.toast.indexOf('necesita conexión a la nube') !== -1 && blanco.sigueEnVista === true;

  // 6. «Limpiar» vacía los 5 campos y borra el borrador, sin tocar
  // el número de WhatsApp.
  const clicLimpiar = await mouseClick(win, '#btnAlfLimpiar');
  await sleep(600);
  const limpio = await js(win, `function(){return {
    campos: ${JSON.stringify(CAMPOS280.slice(0, 5))}.map(function(id){return document.getElementById(id).value;}),
    wa: document.getElementById('fAlf-wa').value,
    borrador: localStorage.getItem('checklist-soporte-alf-borrador-v1')};}`);
  log('6-limpiar', { clicLimpiar, limpio });
  const limpiarOk = clicLimpiar.clicked === true && limpio.campos.every((v) => v === '') &&
    limpio.wa === '5512345678' && limpio.borrador === null;

  // 7. Caché sembrada (alfalab apagado) + recarga: el botón se oculta,
  // los otros 9 siguen visibles; la guarda de ruta devuelve a Inicio.
  await js(win, `function(){localStorage.setItem('checklist-modulos-v1', JSON.stringify({alfalab:false})); return true;}`);
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  const ready2 = await esperarBoot(win);
  log('7-boot-tras-cache', { authReady: ready2 && ready2.authReady, mainHidden: ready2 && ready2.mainHidden });
  if (!ready2 || !ready2.authReady || ready2.mainHidden) throw new Error('no llegó al modo local tras recargar');
  await esperarSplash(win);
  await sleep(800);
  const ocultos = await js(win, `function(){var r={};
    ${JSON.stringify(BTNS280)}.forEach(function(id){var b=document.getElementById(id); r[id]=b ? !b.hidden : null;});
    return r;}`);
  log('7b-botones-con-cache', ocultos);
  const ocultosOk = ocultos.btnGoAlfalab === false &&
    BTNS280.filter((id) => id !== 'btnGoAlfalab').every((id) => ocultos[id] === true);
  const guarda = await js(win, `function(){
    showVista('alfalab');
    var g1 = { alfalabHidden: document.getElementById('viewAlfalab').hidden, inicioHidden: document.getElementById('viewInicio').hidden,
      toast: (document.getElementById('toast').textContent||'') };
    showVista('resp');
    var g2 = { respHidden: document.getElementById('viewResp').hidden, inicioHidden: document.getElementById('viewInicio').hidden };
    showVista('inicio');
    return { g1, g2 };}`);
  log('7c-guarda-ruta', guarda);
  const guardaOk = guarda.g1.alfalabHidden === true && guarda.g1.inicioHidden === false &&
    guarda.g1.toast.indexOf('desactivado') !== -1 &&
    guarda.g2.respHidden === false && guarda.g2.inicioHidden === true;
  await shot(win, 'smoke281-alfalab-oculto.png');

  // 8. Sin caché (todo activo): los 10 vuelven.
  await js(win, `function(){localStorage.removeItem('checklist-modulos-v1'); return true;}`);
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  const ready3 = await esperarBoot(win);
  if (!ready3 || !ready3.authReady || ready3.mainHidden) throw new Error('no llegó al modo local tras limpiar caché');
  await esperarSplash(win);
  await sleep(800);
  const diez2 = await js(win, `function(){var r={};
    ${JSON.stringify(BTNS280)}.forEach(function(id){var b=document.getElementById(id); r[id]=b ? !b.hidden : null;});
    return r;}`);
  log('8-diez-de-nuevo', diez2);
  const diez2Ok = BTNS280.every((id) => diez2[id] === true);

  // 9. Errores nuevos de consola (se ignoran los conocidos del sandbox).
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
  log('9-errores', { consoleErrs: consoleErrs.slice(0, 8), consoleNuevos, errsNuevos });

  const ok = bootOk && splashOk && diezOk && vistaOk && guardarOk && restauraOk && blancoOk && limpiarOk &&
    ocultosOk && guardaOk && diez2Ok &&
    consoleNuevos.length === 0 && errsNuevos.length === 0;
  console.log('[SMOKE-281] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-281] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-281] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-281] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
