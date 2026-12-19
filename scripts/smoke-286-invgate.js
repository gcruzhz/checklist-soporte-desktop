// Smoke test 2.5.36 — módulo Técnico IA (286).
// Electron real con xvfb, modo local (firebase-config placeholder):
// arranque con versión 2.5.36, tarjeta y vista #viewTecnicoIA, motor
// www/tecnico-ia cargado (13 diagnósticos / 10 reparaciones), métodos
// Desktop.tecnico* del preload real y aprobación simulada con nube
// falsa (riesgo/admin visibles, Aprobar registra la decisión).
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-286-tecnico-ia.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE286_TMP || '/home/hatch/workspace/tmp/smoke286/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = 'f1ea6d3a00948d9c43e51f6c63d5131e';
const EXPECTED_BUNDLE_MD5 = 'f80f5ed13da867bd494b9fc8e0664816';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-286] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.36');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.36\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.36')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.35')===-1};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja) throw new Error('boot/versión mal');
  const ui = await js(win, `function(){
    document.getElementById('btnGoTecnicoIA').click();
    var vista = document.getElementById('viewTecnicoIA');
    return { tarjeta: !!document.getElementById('btnGoTecnicoIA'),
      vistaVisible: vista.hidden === false,
      panelPC: !!document.getElementById('tecnicoIAPanelPC'),
      problema: !!document.getElementById('tecnicoIAProblema'),
      iniciar: !!document.getElementById('btnTecnicoIAIniciar'),
      nota: vista.textContent.indexOf('necesita sesión iniciada') !== -1,
      modulos: MODULOS.length,
      modulo: MODULOS.some(function(m){return m.id==='tecnicoIA';}),
      motor: !!(window.MotorTecnicoIA && window.MotorTecnicoIA.catalogo),
      diagnosticos: window.MotorTecnicoIA.catalogo.listarDiagnosticos().length,
      reparaciones: window.MotorTecnicoIA.catalogo.listarReparaciones().length,
      prompt: !!(window.TecnicoIA && window.TecnicoIA.prompt),
      sesion: !!(window.TecnicoIA && window.TecnicoIA.sesion),
      desktop: typeof window.Desktop.tecnicoDiagnosticar === 'function' &&
        typeof window.Desktop.tecnicoReparar === 'function' &&
        typeof window.Desktop.tecnicoCatalogo === 'function' &&
        typeof window.Desktop.tecnicoEstado === 'function',
      esPC: tecnicoIAEsPC(),
      tarjetaInvgate: !!document.getElementById('btnGoInvgate'),
      vistaInvgate: !!document.getElementById('viewInvgate'),
      campoTicket: !!document.getElementById('tecnicoIATicket'),
      clienteInvgate: !!(window.InvgateCliente && window.InvgateCliente.crearCliente),
      ipcInvgate: typeof window.Desktop.invgatePeticion === 'function',
      moduloInvgate: MODULOS.some(function(m){return m.id==='invgate';}) };}`);
  log('2-vista', ui);
  const flujo = await js(win, `async function(){
    var decisiones = [], eventos = [];
    CLOUD_ENABLED = true;
    cloudUser = { uid: 'uid-smoke', email: 'smoke@checklist.local' };
    cloudRole = 'usuario';
    window.Cloud = Object.assign({}, window.Cloud, {
      crearSesionTecnicoIA: async function(){ return 'sesion-smoke'; },
      subscribeSesionesTecnicoIA: function(cb, uid){ cb([]); return function(){}; },
      aprobarSesionTecnicoIA: async function(id, decision, nota, nombre){
        decisiones.push({ id: id, decision: decision, nombre: nombre }); return true; },
      registrarEventoTecnicoIA: async function(id, tipo){ eventos.push(tipo); }
    });
    showConfirm = async function(){ return true; };
    tecnicoIASesiones = [{ id: 'sesion-smoke', creadoPor: 'uid-smoke',
      estado: 'esperandoAprobacion', problema: 'No imprime', creadoEn: Date.now(),
      expiraEn: Date.now() + 600000, equipo: { hostname: 'PC-SMOKE', machineId: 'machine-smoke' },
      propuesta: { accionId: 'limpiar_cola_impresion_reiniciar_spooler',
        etiqueta: 'Limpiar cola de impresión y reiniciar el servicio',
        riesgo: 'medio', requiereAdmin: true, reinicio: 'no', nonce: 'nonce-smoke-123456' } }];
    tecnicoIARenderLista();
    var lista = document.getElementById('tecnicoIALista').innerHTML;
    var visible = lista.indexOf('data-tia-aprobar="sesion-smoke"') !== -1 &&
      lista.indexOf('data-tia-rechazar="sesion-smoke"') !== -1 &&
      lista.indexOf('Riesgo') !== -1 &&
      lista.indexOf('permiso de administrador') !== -1;
    await tecnicoIADecidir('sesion-smoke', 'aprobada');
    return { visible: visible, decisiones: decisiones, eventos: eventos };
  }`);
  log('3-aprobacion-simulada', flujo);
  const ok = ui.tarjeta && ui.vistaVisible && ui.panelPC && ui.problema && ui.iniciar &&
    ui.nota && ui.modulos === 12 && ui.modulo && ui.motor &&
    ui.diagnosticos === 13 && ui.reparaciones === 10 && ui.prompt && ui.sesion &&
    ui.desktop && ui.esPC && ui.tarjetaInvgate && ui.vistaInvgate &&
    ui.campoTicket && ui.clienteInvgate && ui.ipcInvgate && ui.moduloInvgate &&
    flujo.visible &&
    flujo.decisiones.length === 1 && flujo.decisiones[0].decision === 'aprobada' &&
    flujo.eventos.join(',') === 'aprobada';
  console.log('[SMOKE-286] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-286] ERROR', e); app.exit(1); });
