// Smoke test 2.5.28 — PDF de la Carta Responsiva JUSTIFICADO +
// pase Responsiva → Carta Responsiva (278).
// Lo nuevo en 2.5.28 (misma web del repo cloud):
// (1) El texto legal de la página 2 del PDF de la Carta ahora va
// JUSTIFICADO: wrap por ancho real (528 pt) con operador Tw de PDF
// (31 líneas con Tw 0–2,5), contenido verbatim, 2 páginas y el hueco
// de firma de 75 pt intacto. El Acuse no cambia (1 página, sin Tw).
// (2) Botón "📑 Crear Carta Responsiva" en el formulario de
// Responsiva (visible solo con los 6 datos llenos) y en cada
// responsiva guardada llenada: abre la Carta prellenada con los 6
// campos y folio asignado al abrir, como siempre.
// Corre con el Electron de node_modules:
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-278-resp-carta.js
// El www es el ./www del proyecto (copiado con node scripts/copy-www.js
// desde ../checklist-cloud/www, md5 verificado). firebase-config.js se
// sustituye por placeholder (modo local sin nube): el login real con
// Firebase NO se ejerce aquí; los botones se pulsan con clics reales.
// Logs y capturas en docs/smoke278-*.
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = process.env.SMOKE278_ROOT || path.join(__dirname, '..');
const TMP = process.env.SMOKE278_TMP || '/home/hatch/workspace/tmp/smoke278/run';
const TMPWWW = path.join(TMP, 'www');
const SHOTDIR = process.env.SMOKE278_SHOTS || path.join(ROOT, 'docs');
const EXPECTED_WWW_MD5 = 'b58748ba4ab5ce0c703cc13bff4ca28d';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));

const results = {};
function log(step, obj) {
  results[step] = obj;
  console.log('[SMOKE-278] ' + step + ' ' + JSON.stringify(obj));
}
async function shot(win, name) {
  const p = path.join(SHOTDIR, name);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(p, image.toPNG());
  console.log('[SMOKE-278] captura ' + p);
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

const SEIS = [
  ['fResp-nombre', 'Juan Pérez López'],
  ['fResp-colaborador', '12345'],
  ['fResp-sucursal', 'Polanco'],
  ['fResp-puesto', 'Técnico'],
  ['fResp-jefe', 'María García'],
  ['fResp-area', 'Sistemas'],
];

async function main() {
  // 0. www del ./www del proyecto (copiado con copy-www.js): md5 verificado.
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  log('0-www-origen', { src: 'proyecto-www', md5: idxMd5, esperado: EXPECTED_WWW_MD5, coincide: idxMd5 === EXPECTED_WWW_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5) throw new Error('md5 del www no coincide con 2.5.28: ' + idxMd5);
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.28\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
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

  // 1. Arranque en modo local: versión 2.5.28 y nada de 2.5.27.
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {
      authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden,
      versionText: (document.body.textContent||'').indexOf('2.5.28')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.27')===-1,
      hasDesktop: !!window.Desktop};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden) throw new Error('no llegó al modo local');
  const bootOk = ready.versionText === true && ready.sinVieja === true && ready.hasDesktop === true;
  const splashOk = await esperarSplash(win);
  log('1b-splash-quitado', { splashOk });
  await sleep(1500);
  await shot(win, 'smoke278-inicio.png');

  // 2. Ir a Responsiva: botón de pase OCULTO con datos incompletos,
  // VISIBLE al llenar los 6 campos (escribiendo de verdad).
  const goResp = await mouseClick(win, '#btnGoResp');
  await sleep(500);
  const vistaResp = await js(win, `function(){return {
    respHidden: document.getElementById('viewResp').hidden,
    inicioHidden: document.getElementById('viewInicio').hidden,
    btnHidden: document.getElementById('btnRespACarta').hidden};}`);
  log('2-vista-resp', { goResp, vistaResp });
  const vistaRespOk = goResp.clicked === true && vistaResp.respHidden === false && vistaResp.inicioHidden === true &&
    vistaResp.btnHidden === true;
  for (const [id, val] of SEIS) {
    await js(win, `function(){var el=document.getElementById('${id}'); el.value=${JSON.stringify(val)};
      el.dispatchEvent(new Event('input',{bubbles:true})); return true;}`);
    await sleep(120);
  }
  const btnVisible = await js(win, `function(){var b=document.getElementById('btnRespACarta');
    return {hidden: b.hidden, texto: (b.textContent||'')};}`);
  log('2b-boton-visible', btnVisible);
  const btnVisibleOk = btnVisible.hidden === false && btnVisible.texto.indexOf('Crear Carta Responsiva') !== -1;
  // Y se vuelve a ocultar si se vacía un campo.
  await js(win, `function(){var el=document.getElementById('fResp-area'); el.value='';
    el.dispatchEvent(new Event('input',{bubbles:true})); return true;}`);
  await sleep(200);
  const btnOculto2 = await js(win, `function(){return document.getElementById('btnRespACarta').hidden;}`);
  await js(win, `function(){var el=document.getElementById('fResp-area'); el.value='Sistemas';
    el.dispatchEvent(new Event('input',{bubbles:true})); return true;}`);
  await sleep(200);
  const btnVisible2 = await js(win, `function(){return document.getElementById('btnRespACarta').hidden;}`);
  log('2c-boton-se-oculta-y-vuelve', { btnOculto2, btnVisible2 });
  const btnToggleOk = btnOculto2 === true && btnVisible2 === false;
  await shot(win, 'smoke278-resp.png');

  // 3. Pase con CLIC REAL en el botón: folio 00040 (contador
  // sembrado en 40), los 6 campos prellenados, vista Carta abierta.
  await js(win, `function(){localStorage.setItem('checklist-soporte-folios-carta-local-v1','40'); return true;}`);
  const clicPase = await mouseClick(win, '#btnRespACarta');
  await sleep(600);
  const pase = await js(win, `function(){return {
    cartaHidden: document.getElementById('viewCarta').hidden,
    respHidden: document.getElementById('viewResp').hidden,
    folio: document.getElementById('fCa-folio').value,
    contador: localStorage.getItem('checklist-soporte-folios-carta-local-v1'),
    nombre: document.getElementById('fCa-nombre').value,
    colaborador: document.getElementById('fCa-colaborador').value,
    sucursal: document.getElementById('fCa-sucursal').value,
    puesto: document.getElementById('fCa-puesto').value,
    jefe: document.getElementById('fCa-jefe').value,
    area: document.getElementById('fCa-area').value,
    ip: document.getElementById('fCa-ip').value,
    obs: document.getElementById('fCa-observaciones').value};}`);
  log('3-pase-formulario', { clicPase, pase });
  const paseOk = clicPase.clicked === true && pase.cartaHidden === false && pase.respHidden === true &&
    pase.folio === '00040' && pase.contador === '41' &&
    pase.nombre === 'Juan Pérez López' && pase.colaborador === '12345' && pase.sucursal === 'Polanco' &&
    pase.puesto === 'Técnico' && pase.jefe === 'María García' && pase.area === 'Sistemas' &&
    pase.ip === '' && pase.obs === '';
  await shot(win, 'smoke278-carta.png');

  // 4. Guardar esa Carta (con un equipo, llenado en el DOM: el
  // formulario re-lee las filas desde el DOM al guardar) y revisar
  // su PDF: 2 páginas, Tw x31 (texto legal justificado), folio y
  // nombre dentro, y la firma en la página 2; el Acuse sigue intacto
  // (1 pág, sin Tw).
  const eqLleno = await js(win, `function(){
    var vals = { modelo: 'Latitude 5420', marca: 'Dell', serie: 'ABC123', concepto: 'Laptop' };
    var ok = true;
    Object.keys(vals).forEach(function (f) {
      var inp = document.querySelector('[data-eq-row="0"][data-eq-field="' + f + '"]');
      if (!inp) { ok = false; return; }
      inp.value = vals[f];
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return { ok: ok };}`);
  log('4a-equipo-dom', eqLleno);
  const pdf = await js(win, `async function(){
    var okSave = await cartaGuardar();
    var c = cartas[cartas.length - 1];
    if (!c) return { okSave: okSave, saved: null };
    var blob = buildPdfCarta(c);
    var ab = await blob.arrayBuffer();
    var u8 = new Uint8Array(ab);
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    var paginas = (s.match(/\\/Type \\/Page[^s]/g) || []).length;
    var tws = (s.match(/[\\d.]+ Tw BT/g) || []).length;
    var twResets = (s.match(/0 Tw\\n/g) || []).length;
    var idxP2 = s.indexOf('/Type /Page', s.indexOf('/Type /Page') + 1);
    var idxFirma = s.indexOf('NOMBRE Y FIRMA DEL USUARIO', idxP2);
    var aBlob = buildPdfAcuse({ id: 'ac278', creadoEn: Date.now(), creadoPor: 'u1', creadoPorNombre: 'Smoke',
      datos: { fecha: '2026-09-01', para: 'Beatriz Garduño RH - Revolución', de: 'SISTEMAS', anexo: 'Documentacion' } });
    var aAb = await aBlob.arrayBuffer();
    var aU8 = new Uint8Array(aAb);
    var aS = '';
    for (var i2 = 0; i2 < aU8.length; i2++) aS += String.fromCharCode(aU8[i2]);
    return { okSave: okSave,
      folio: c.folio, nombre: c.datos.nombre, serie: (c.datos.equipos[0] || {}).serie,
      paginas: paginas, tws: tws, twResets: twResets,
      tieneFolio: s.indexOf('FOLIO: 00040') !== -1,
      tieneNombre: s.indexOf('Juan P') !== -1,
      tieneLegal: s.indexOf('RESPONSABILIDADES') !== -1,
      firmaEnP2: idxFirma !== -1,
      acusePaginas: (aS.match(/\\/Type \\/Page[^s]/g) || []).length,
      acuseTw: (aS.match(/[\\d.]+ Tw BT/g) || []).length,
      acuseSinFolio: aS.indexOf('FOLIO:') === -1,
      acuseRecibe: aS.indexOf('RECIBE:') !== -1 };}`);
  log('4-pdf-justificado', pdf);
  const pdfOk = eqLleno.ok === true && pdf.okSave === true && pdf.folio === '00040' && pdf.nombre === 'Juan Pérez López' &&
    pdf.serie === 'ABC123' && pdf.paginas === 2 && pdf.tws === 31 && pdf.twResets === 31 &&
    pdf.tieneFolio === true && pdf.tieneNombre === true && pdf.tieneLegal === true && pdf.firmaEnP2 === true &&
    pdf.acusePaginas === 1 && pdf.acuseTw === 0 && pdf.acuseSinFolio === true && pdf.acuseRecibe === true;

  // 5. Pase desde una responsiva GUARDADA llenada: sembrar una en la
  // lista, clic real en su botón y Carta prellenada con folio nuevo.
  // (278G: el pase conserva el folio que ya trae el formulario, así
  // que se vacía antes para simular la apertura en limpio, como en
  // el test node 278D.)
  await js(win, `function(){
    document.getElementById('fCa-folio').value = '';
    responsivas = [{ id: 'r278smoke', estado: 'llenada', creadoEn: Date.now(), creadoPorNombre: 'Smoke',
      datos: { nombre: 'Beatriz Garduño', colaborador: '67890', sucursal: 'Revolución',
        puesto: 'Analista', jefe: 'Carlos Ruiz', area: 'RH' } }];
    renderRespList(); showVista('resp'); return true;}`);
  await sleep(500);
  const btnGuardada = await js(win, `function(){var b=document.querySelector('[data-resp-carta="r278smoke"]');
    return {existe: !!b, texto: b ? (b.textContent||'') : ''};}`);
  log('5-boton-guardada', btnGuardada);
  const clicGuardada = await mouseClick(win, '[data-resp-carta="r278smoke"]');
  await sleep(600);
  const pase2 = await js(win, `function(){return {
    cartaHidden: document.getElementById('viewCarta').hidden,
    folio: document.getElementById('fCa-folio').value,
    contador: localStorage.getItem('checklist-soporte-folios-carta-local-v1'),
    nombre: document.getElementById('fCa-nombre').value,
    colaborador: document.getElementById('fCa-colaborador').value,
    sucursal: document.getElementById('fCa-sucursal').value,
    puesto: document.getElementById('fCa-puesto').value,
    jefe: document.getElementById('fCa-jefe').value,
    area: document.getElementById('fCa-area').value};}`);
  log('5b-pase-guardada', { clicGuardada, pase2 });
  const pase2Ok = btnGuardada.existe === true && btnGuardada.texto.indexOf('Crear Carta Responsiva') !== -1 &&
    clicGuardada.clicked === true && pase2.cartaHidden === false &&
    pase2.folio === '00041' && pase2.contador === '42' &&
    pase2.nombre === 'Beatriz Garduño' && pase2.colaborador === '67890' && pase2.sucursal === 'Revolución' &&
    pase2.puesto === 'Analista' && pase2.jefe === 'Carlos Ruiz' && pase2.area === 'RH';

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

  const ok = bootOk && splashOk && vistaRespOk && btnVisibleOk && btnToggleOk && paseOk && pdfOk && pase2Ok &&
    consoleNuevos.length === 0 && errsNuevos.length === 0;
  console.log('[SMOKE-278] RESULTADO ' + JSON.stringify(results, null, 2));
  console.log('[SMOKE-278] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => {
  console.error('[SMOKE-278] FALLO:', e && e.message ? e.message : e);
  console.log('[SMOKE-278] RESULTADO-PARCIAL ' + JSON.stringify(results, null, 2));
  app.exit(2);
});
