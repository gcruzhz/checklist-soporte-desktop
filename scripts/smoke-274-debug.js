// Debug puntual smoke-274: ¿por qué no abre viewSolucionar?
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (typeof process.getuid === 'function' && process.getuid() === 0) app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.setPath('userData', '/home/hatch/workspace/tmp/smoke274/run/userData');
const TMPWWW = '/home/hatch/workspace/tmp/smoke274/run/www';
async function js(win, s) { return win.webContents.executeJavaScript('(' + s + ')()', true); }
async function main() {
  ipcMain.handle('desktop-get-machine-id', async () => 'X');
  const win = new BrowserWindow({ width: 1200, height: 800, webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  win.webContents.on('console-message', (e, level, msg) => { if (level === 2) console.log('[CONSOLE-ERR]', msg); });
  await win.loadFile(path.join(TMPWWW, 'index.html'));
  let ready = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    ready = await js(win, `function(){return {authReady: window._authReady, mainHidden: document.getElementById('mainApp').hidden};}`);
    if (ready.authReady && !ready.mainHidden) break;
  }
  console.log('READY', JSON.stringify(ready));
  const r1 = await js(win, `function(){
    window.__errs = [];
    window.addEventListener('error', function(e){ window.__errs.push(String(e.message)); });
    try {
      var el = document.getElementById('btnGoSolucionar');
      el.scrollIntoView({block:'center'});
      var b = el.getBoundingClientRect();
      var cx = Math.round(b.left + b.width/2), cy = Math.round(b.top + b.height/2);
      var at = document.elementFromPoint(cx, cy);
      return {ok: true, rect: {x: cx, y: cy, w: Math.round(b.width), h: Math.round(b.height)}, atPoint: at ? (at.id || at.tagName + '.' + (at.className||'')) : null, atBtn: at ? !!at.closest('#btnGoSolucionar') : false};
    } catch (e) { return {ok: false, err: String(e && e.message || e)}; }
  }`);
  console.log('ELEMENTO-EN-PUNTO', JSON.stringify(r1));
  const r1b = await js(win, `function(){
    try {
      showVista('solucionar');
      return {ok: true, solHidden: document.getElementById('viewSolucionar').hidden, inicioHidden: document.getElementById('viewInicio').hidden, chat: (document.getElementById('solChatBox').innerText||'').slice(0,80), errs: window.__errs};
    } catch (e) { return {ok: false, err: String(e && e.message || e), errs: window.__errs}; }
  }`);
  console.log('SHOWVISTA-DIRECTO', JSON.stringify(r1b));
  const r2 = await js(win, `function(){
    try {
      document.getElementById('btnGoSolucionar').click();
      return {ok: true, solHidden: document.getElementById('viewSolucionar').hidden, inicioHidden: document.getElementById('viewInicio').hidden, errs: window.__errs};
    } catch (e) { return {ok: false, err: String(e && e.message || e)}; }
  }`);
  console.log('CLICK-JS', JSON.stringify(r2));
  app.exit(0);
}
app.whenReady().then(main).catch((e) => { console.error('FALLO', e); app.exit(2); });
