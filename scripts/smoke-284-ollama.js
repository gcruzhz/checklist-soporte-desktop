// Smoke test 2.5.34 — Ollama en un servidor como opción de IA (284).
// Electron real con xvfb, modo local (firebase-config placeholder):
// arranque con versión 2.5.34, panel admin con la config de Ollama
// (selector, dirección, modelo, probar conexión, instrucciones y
// aviso de seguridad) y flujo askAI con servidor simulado en la
// página: responde Ollama y, si cae, respaldo Gemini con aviso.
//   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/smoke-284-ollama.js
'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const TMP = process.env.SMOKE284_TMP || '/home/hatch/workspace/tmp/smoke284/run';
const TMPWWW = path.join(TMP, 'www');
const EXPECTED_WWW_MD5 = '3ae1d1182aee8aeac41797cd3a6c3603';
const EXPECTED_BUNDLE_MD5 = '9833f580a6992b5a606ef9030a4acc49';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', path.join(TMP, 'userData'));
function log(step, obj) { console.log('[SMOKE-284] ' + step + ' ' + JSON.stringify(obj)); }
async function js(win, fnString) { return win.webContents.executeJavaScript('(' + fnString + ')()', true); }

async function main() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'www'), TMPWWW, { recursive: true });
  const idxMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'index.html'))).digest('hex');
  const bundleMd5 = crypto.createHash('md5').update(fs.readFileSync(path.join(TMPWWW, 'cloud', 'firebase.bundle.js'))).digest('hex');
  log('0-www-origen', { md5: idxMd5, coincide: idxMd5 === EXPECTED_WWW_MD5, bundle: bundleMd5, bundleCoincide: bundleMd5 === EXPECTED_BUNDLE_MD5 });
  if (idxMd5 !== EXPECTED_WWW_MD5 || bundleMd5 !== EXPECTED_BUNDLE_MD5) throw new Error('md5 www/bundle no coincide con 2.5.34');
  fs.writeFileSync(path.join(TMPWWW, 'firebase-config.js'),
    "// placeholder SOLO para el smoke test local 2.5.34\nwindow.FIREBASE_CONFIG = { apiKey: 'TU_API_KEY' };\n");
  const win = new BrowserWindow({ width: 1200, height: 900, title: 'Checklist de Soporte',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady,
      mainHidden: document.getElementById('mainApp').hidden,
      version: (document.body.textContent||'').indexOf('2.5.34')!==-1,
      sinVieja: (document.body.textContent||'').indexOf('2.5.33')===-1};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  log('1-boot', ready);
  if (!ready || !ready.authReady || ready.mainHidden || !ready.version || !ready.sinVieja) throw new Error('boot/versión mal');
  const ui = await js(win, `function(){
    var ids=['fAiProvider','fOllamaUrl','fOllamaModel','fOllamaModelSel','btnOllamaProbar','btnOllamaGuardar','ollamaStatus'];
    var txt=document.getElementById('viewUsuarios').textContent;
    return { ids: ids.every(function(id){return !!document.getElementById(id);}),
      instrucciones: txt.indexOf('ollama pull llama3.2')!==-1 && txt.indexOf('OLLAMA_HOST=0.0.0.0:11434')!==-1,
      seguridad: txt.indexOf('No lo expongas a internet')!==-1,
      funciones: typeof askOllama==='function' && typeof ollamaListModels==='function' && typeof aiDisponible==='function' };}`);
  log('2-ui-ollama', ui);
  const flujo = await js(win, `async function(){
    var caido=false;
    window.fetch = async function(url){
      url=String(url);
      if (url.indexOf('/api/tags')!==-1) return {ok:true,status:200,json:async function(){return {models:[{name:'llama3.2:latest'}]};}};
      if (url.indexOf('/api/chat')!==-1) { if (caido) throw new Error('ECONNREFUSED');
        return {ok:true,status:200,json:async function(){return {message:{content:'Respuesta Ollama smoke'}};}}; }
      return {ok:true,status:200,json:async function(){return {candidates:[{content:{parts:[{text:'Respuesta Gemini smoke'}]}}]};}};
    };
    aiProvider='ollama'; ollamaUrl='http://192.168.1.50:11434'; ollamaModel='llama3.2';
    aiKey='clave'; aiKeyDs='';
    var modelos = await ollamaListModels(ollamaUrl);
    var r1 = await askAI('pregunta');
    caido=true;
    var r2 = await askAI('pregunta');
    aiProvider='nube';
    var r3 = await askAI('pregunta');
    return { modelos: modelos.join(','), ollama: r1,
      respaldoConAviso: r2.indexOf('⚠️ El servidor Ollama no respondió')===0 && r2.indexOf('Respuesta Gemini smoke')!==-1,
      nubeDirecta: r3==='Respuesta Gemini smoke' };
  }`);
  log('3-flujo', flujo);
  const ok = ui.ids && ui.instrucciones && ui.seguridad && ui.funciones &&
    flujo.modelos === 'llama3.2:latest' && flujo.ollama === 'Respuesta Ollama smoke' &&
    flujo.respaldoConAviso && flujo.nubeDirecta;
  console.log('[SMOKE-284] VEREDICTO ' + (ok ? 'OK' : 'FALLO'));
  app.exit(ok ? 0 : 1);
}
app.whenReady().then(main).catch((e) => { console.error('[SMOKE-284] ERROR', e); app.exit(1); });
