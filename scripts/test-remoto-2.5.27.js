// Prueba de AnyDesk + pantalla remota (277) en node, sin Electron.
// Cubre: validarAnydeskId() y conectarAnydesk() de detect.js con
// dependencias inyectadas (Windows con AnyDesk.exe, Windows sin él con
// caída al esquema, Linux con/sin handler, IDs inválidos sin llamar a
// nada); los parsers viejos de AnyDesk siguen igual; main.js/preload.js
// exponen el IPC nuevo y el handler de pantalla; la web de escritorio
// trae la vista remota sin canal de control.
// Corre con: node scripts/test-remoto-2.5.27.js
'use strict';
const fs = require('fs');
const path = require('path');
const d = require('../detect');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('OK  ' + name); }
  else { failed++; console.log('FAIL ' + name); }
}

(async () => {
  // 1. validarAnydeskId: 9-10 dígitos exactos (se ignoran espacios).
  check('valido 9 digitos', d.validarAnydeskId('123456789') === true);
  check('valido 10 digitos', d.validarAnydeskId('1234567890') === true);
  check('valido con espacios', d.validarAnydeskId('123 456 789') === true);
  check('invalido 8 digitos', d.validarAnydeskId('12345678') === false);
  check('invalido 11 digitos', d.validarAnydeskId('12345678901') === false);
  check('invalido con letra', d.validarAnydeskId('12345678a') === false);
  check('invalido vacio', d.validarAnydeskId('') === false);
  check('invalido null', d.validarAnydeskId(null) === false);

  // 2. conectarAnydesk en Windows: AnyDesk.exe funciona.
  let exeCalls = [];
  let urlCalls = [];
  const fakeExeOk = (cmd, args, opts, cb) => { exeCalls.push([cmd, args]); cb(null); };
  const fakeExeFalla = (cmd, args, opts, cb) => { exeCalls.push([cmd, args]); cb(new Error('ENOENT')); };
  const fakeUrlOk = async (u) => { urlCalls.push(u); return true; };
  const fakeUrlFalse = async (u) => { urlCalls.push(u); return false; };
  const fakeUrlThrow = async (u) => { urlCalls.push(u); throw new Error('no handler'); };
  let r = await d.conectarAnydesk('123456789', { platform: 'win32', execFile: fakeExeOk, openExternal: fakeUrlOk });
  check('win32 exe ok -> metodo exe', r && r.metodo === 'exe' && r.id === '123456789');
  check('win32 exe ok usa AnyDesk.exe con el id', exeCalls.length === 1 && exeCalls[0][0] === 'AnyDesk.exe' && exeCalls[0][1][0] === '123456789' && urlCalls.length === 0);

  // 3. Windows sin AnyDesk.exe: cae al esquema anydesk:<id>.
  exeCalls = []; urlCalls = [];
  r = await d.conectarAnydesk('123456789', { platform: 'win32', execFile: fakeExeFalla, openExternal: fakeUrlOk });
  check('win32 sin exe -> cae al esquema', r && r.metodo === 'url' && r.id === '123456789');
  check('win32 sin exe abre anydesk:123456789', urlCalls.length === 1 && urlCalls[0] === 'anydesk:123456789');

  // 4. Windows sin exe y sin esquema: error claro de no instalado.
  exeCalls = []; urlCalls = [];
  let errWin = null;
  try { await d.conectarAnydesk('123456789', { platform: 'win32', execFile: fakeExeFalla, openExternal: fakeUrlThrow }); } catch (e) { errWin = e; }
  check('win32 sin exe ni esquema -> error no instalado', !!errWin && errWin.message.indexOf('AnyDesk no está instalado') !== -1);

  // 5. Linux: va directo al esquema (nunca intenta AnyDesk.exe).
  exeCalls = []; urlCalls = [];
  r = await d.conectarAnydesk('1234567890', { platform: 'linux', execFile: fakeExeOk, openExternal: fakeUrlOk });
  check('linux -> metodo url', r && r.metodo === 'url' && r.id === '1234567890');
  check('linux no llama a AnyDesk.exe', exeCalls.length === 0 && urlCalls.length === 1 && urlCalls[0] === 'anydesk:1234567890');

  // 6. Linux sin handler: openExternal false o error -> no instalado.
  let errLin1 = null, errLin2 = null;
  try { await d.conectarAnydesk('123456789', { platform: 'linux', execFile: fakeExeOk, openExternal: fakeUrlFalse }); } catch (e) { errLin1 = e; }
  try { await d.conectarAnydesk('123456789', { platform: 'linux', execFile: fakeExeOk, openExternal: fakeUrlThrow }); } catch (e) { errLin2 = e; }
  check('linux openExternal false -> error no instalado', !!errLin1 && errLin1.message.indexOf('AnyDesk no está instalado') !== -1);
  check('linux openExternal error -> error no instalado', !!errLin2 && errLin2.message.indexOf('AnyDesk no está instalado') !== -1);

  // 7. ID inválido: rechaza sin llamar a exe ni a url.
  exeCalls = []; urlCalls = [];
  let errId = null;
  try { await d.conectarAnydesk('123', { platform: 'win32', execFile: fakeExeOk, openExternal: fakeUrlOk }); } catch (e) { errId = e; }
  check('id invalido -> error 9 o 10 digitos', !!errId && errId.message.indexOf('9 o 10 dígitos') !== -1);
  check('id invalido no llama a nada', exeCalls.length === 0 && urlCalls.length === 0);
  let errId2 = null;
  try { await d.conectarAnydesk('abcdefghi', { platform: 'linux', execFile: fakeExeOk, openExternal: fakeUrlOk }); } catch (e) { errId2 = e; }
  check('id con letras -> error sin llamar a nada', !!errId2 && exeCalls.length === 0 && urlCalls.length === 0);

  // 8. Parsers viejos de AnyDesk siguen igual (no se tocaron).
  check('parseAnydeskId puro', d.parseAnydeskId('123456789\n') === '123456789');
  check('parseAnydeskId 10 digitos', d.parseAnydeskId('ID: 1234567890') === '1234567890');
  check('parseAnydeskId sin numero', d.parseAnydeskId('sin id') === '');
  check('parseAnydeskConf id+alias', (() => { const r = d.parseAnydeskConf('ad.anynet.id=123456789\nad.anynet.alias=pc@ad\n'); return r.id === '123456789' && r.alias === 'pc@ad'; })());
  check('parseAnydeskAlias', d.parseAnydeskAlias('pc@ad\n') === 'pc@ad');

  // 9. main.js: IPC nuevo + handler de pantalla; preload expone los 3.
  const mainJs = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  check('main: handler desktop-conectar-anydesk', mainJs.indexOf("ipcMain.handle('desktop-conectar-anydesk'") !== -1);
  check('main: valida el id antes de lanzar', mainJs.indexOf('validarAnydeskId(id)') !== -1);
  check('main: setDisplayMediaRequestHandler', mainJs.indexOf('setDisplayMediaRequestHandler') !== -1);
  check('main: desktopCapturer importado', mainJs.indexOf('desktopCapturer') !== -1);
  check('main: sirve solo video (sin audio)', mainJs.indexOf('callback({ video: elegida })') !== -1);
  check('main: listar pantallas', mainJs.indexOf("ipcMain.handle('desktop-listar-pantallas'") !== -1);
  check('main: elegir pantalla', mainJs.indexOf("ipcMain.handle('desktop-elegir-pantalla'") !== -1);
  check('main: sin canal de control', mainJs.indexOf('createDataChannel') === -1);
  const preJs = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  check('preload: conectarAnydesk', preJs.indexOf('conectarAnydesk') !== -1 && preJs.indexOf("'desktop-conectar-anydesk'") !== -1);
  check('preload: listarPantallas', preJs.indexOf('listarPantallas') !== -1 && preJs.indexOf("'desktop-listar-pantallas'") !== -1);
  check('preload: elegirPantalla', preJs.indexOf('elegirPantalla') !== -1 && preJs.indexOf("'desktop-elegir-pantalla'") !== -1);
  check('preload: sin canal de control', preJs.indexOf('createDataChannel') === -1);

  // 10. Web de escritorio (copia de cloud): vista remota + AnyDesk,
  // sin canal de control en ningún sitio.
  const idx = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
  check('web: vista viewRemoto', idx.indexOf('id="viewRemoto"') !== -1);
  check('web: boton Inicio Ver pantalla remota', idx.indexOf('id="btnGoRemoto"') !== -1);
  check('web: video del visor', idx.indexOf('id="remotoVideo"') !== -1);
  check('web: aviso de consentimiento', idx.indexOf('Tu pantalla está siendo vista por') !== -1);
  check('web: boton Conectar por AnyDesk en detectados', idx.indexOf('data-det-anydesk') !== -1);
  check('web: conectarAnydesk usa IPC o esquema', idx.indexOf('window.Desktop.conectarAnydesk') !== -1 && idx.indexOf('anydesk:') !== -1);
  check('web: sin createDataChannel', idx.indexOf('createDataChannel') === -1);
  check('web: version 2.5.27 sin 2.5.26', idx.indexOf('2.5.27') !== -1 && idx.indexOf('2.5.26') === -1);

  console.log('---');
  console.log('test-remoto-2.5.27: ' + passed + ' OK / ' + failed + ' FAIL');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('FALLO:', e && e.message ? e.message : e); process.exit(2); });
