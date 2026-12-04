// Prueba de Solucionar problemas (274) con salidas SIMULADAS de
// PowerShell (no hay PC Windows real en esta VM Linux: todo Windows se
// verifica aquí con salidas falsas; lo real en Linux — revisión de PC
// lenta con systeminformation — se verifica con la máquina real).
// Cubre: parsers, diagnosticarProblemas() en las 3 áreas, cada arreglo
// seguro (con confirmación en el chat, aquí solo la ejecución),
// UAC (directo si elevado, .ps1 elevado si no) y los casos que solo
// pueden resolverse a mano (HKLM, Linux).
'use strict';
const d = require('../detect');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('OK  ' + name); }
  else { failed++; console.log('FAIL ' + name); }
}

// Salidas simuladas de PowerShell (Windows).
const PS = {
  cpu: '92\r\n',
  ram: '16777216|1468006',
  disco: '253000000000|3000000000',
  inicio: 'OneDrive|C:\\Users\\Ana\\OneDrive.exe|HKCU|Ana\r\nTeams|C:\\Program Files\\Teams.exe|HKLM|Ana\r\nSpotify|spotify.exe|HKCU|Ana',
  temp: '2516582400',
  colaParada: 'Stopped\r\n',
  colaOk: 'Running\r\n',
  impresoras: 'HP LaserJet|True|Sin conexión|5\r\nMicrosoft Print to PDF|False|Lista|0',
  programas: 'Microsoft Word|16.0.1234|C:\\Program Files\\Microsoft Office\\root\\Office16\r\nGoogle Chrome|141.0.7390.65|C:\\Program Files\\Google\\Chrome\\Application',
  procesos: 'WINWORD\r\nchrome\r\nexplorer',
  accesos: 'Word.lnk|C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE|False',
  adminTrue: 'True\r\n',
  adminFalse: 'False\r\n',
};

// runPs simulado: distingue cada script por su contenido.
function makeRunPs(opts) {
  opts = opts || {};
  return async (script) => {
    // Los scripts de arreglo contienen su propio token SOL-*-OK en el
    // texto: se revisan ANTES que los patrones de diagnóstico (p. ej.
    // el de limpiarTemp contiene 'Get-ChildItem $env:TEMP').
    if (script.indexOf('SOL-TEMP-OK') !== -1) return 'SOL-TEMP-OK:12|2516582400\r\n';
    if (script.indexOf('SOL-INICIO-OK') !== -1) return opts.inicio || 'SOL-INICIO-OK:OneDrive\r\n';
    if (script.indexOf('SOL-PAPELERA-OK') !== -1) return 'SOL-PAPELERA-OK\r\n';
    if (script.indexOf('SOL-COLA-OK') !== -1) return 'SOL-COLA-OK\r\n';
    if (script.indexOf('SOL-PRED-OK') !== -1) return 'SOL-PRED-OK\r\n';
    if (script.indexOf('SOL-TRABAJOS-OK') !== -1) return 'SOL-TRABAJOS-OK\r\n';
    if (script.indexOf('SOL-PRUEBA-OK') !== -1) return 'SOL-PRUEBA-OK\r\n';
    if (script.indexOf('SOL-PROCESO-OK') !== -1) return opts.proceso || 'SOL-PROCESO-OK\r\n';
    if (script.indexOf('Win32_Processor') !== -1) return PS.cpu;
    if (script.indexOf('Win32_OperatingSystem') !== -1) return PS.ram;
    if (script.indexOf('Get-PSDrive C') !== -1) return PS.disco;
    if (script.indexOf('Win32_StartupCommand') !== -1) return PS.inicio;
    if (script.indexOf('Get-ChildItem $env:TEMP') !== -1) return PS.temp;
    if (script.indexOf('Get-Service Spooler') !== -1) return opts.cola || PS.colaOk;
    if (script.indexOf('Get-Printer') !== -1) return PS.impresoras;
    if (script.indexOf('InstallLocation') !== -1) return PS.programas;
    if (script.indexOf('Get-Process') !== -1 && script.indexOf('Stop-Process') === -1) return PS.procesos;
    if (script.indexOf('WScript.Shell') !== -1) return PS.accesos;
    if (script.indexOf("Test-Path") !== -1) return opts.existeRuta === false ? 'False\r\n' : 'True\r\n';
    if (script.indexOf('IsInRole') !== -1) return opts.admin === false ? PS.adminFalse : PS.adminTrue;
    return '';
  };
}

async function main() {
  // --- Parsers ---
  check('parseSolCpu 92', d.parseSolCpu(PS.cpu) === 92);
  check('parseSolCpu vacío -> null', d.parseSolCpu('') === null);
  const ram = d.parseSolRam(PS.ram);
  check('parseSolRam total 16 GB', ram && ram.totalGB === 16);
  check('parseSolRam libre ~1 GB', ram && ram.libreGB === 1);
  check('parseSolRam usado 91%', ram && ram.usadoPct === 91);
  const disco = d.parseSolDisco(PS.disco);
  check('parseSolDisco total 256 GB', disco && disco.totalGB === 256);
  check('parseSolDisco libre 3 GB', disco && disco.libreGB === 3);
  const inicio = d.parseSolInicio(PS.inicio);
  check('parseSolInicio 3 programas', inicio.length === 3 && inicio[0].nombre === 'OneDrive' && inicio[0].habilitado === true);
  check('parseSolTempMB 2400', d.parseSolTempMB(PS.temp) === 2400);
  check('parseSolCola Running -> true', d.parseSolCola(PS.colaOk) === true);
  check('parseSolCola Stopped -> false', d.parseSolCola(PS.colaParada) === false);
  check('parseSolCola vacío -> null', d.parseSolCola('') === null);
  const imp = d.parseSolImpresoras(PS.impresoras);
  check('parseSolImpresoras 2, HP predeterminada con 5 trabajos', imp.length === 2 && imp[0].nombre === 'HP LaserJet' && imp[0].predeterminada === true && imp[0].trabajos === 5 && imp[0].estado === 'Sin conexión');
  const prog = d.parseSolProgramas(PS.programas);
  check('parseSolProgramas 2 con ubicación', prog.length === 2 && prog[0].installLocation.indexOf('Office16') !== -1);
  check('matchProgramName Word/word', d.matchProgramName('Microsoft Word', 'word') === true);
  check('matchProgramName WINWORD/Word', d.matchProgramName('WINWORD', 'Microsoft Word') === true);
  check('matchProgramName Word/Excel no', d.matchProgramName('Microsoft Word', 'Excel') === false);
  check('parseSolProcesoAtorado WINWORD', d.parseSolProcesoAtorado(['WINWORD', 'chrome'], 'Microsoft Word') === 'WINWORD');
  check('parseSolProcesoAtorado sin proceso -> ""', d.parseSolProcesoAtorado(['chrome'], 'Microsoft Word') === '');
  const acc = d.parseSolAccesos(PS.accesos);
  check('parseSolAccesos destino roto', acc.length === 1 && acc[0].destinoExiste === false);
  check('parseLimpiarTempOutput 12 archivos', (function () { const p = d.parseLimpiarTempOutput('SOL-TEMP-OK:12|2516582400'); return p.ok && p.borrados === 12 && p.bytes === 2516582400; })());
  check('parseDesactivarInicioOutput OK', d.parseDesactivarInicioOutput('SOL-INICIO-OK:OneDrive').ok === true);
  check('parseDesactivarInicioOutput HKLM', (function () { const p = d.parseDesactivarInicioOutput('SOL-INICIO-HKLM:Teams'); return p.ok === false && p.soloHklm === true; })());
  check('parseDesactivarInicioOutput NO', d.parseDesactivarInicioOutput('SOL-INICIO-NO').noEncontrado === true);

  // --- diagnosticarProblemas: lenta (Windows simulado) ---
  const lenta = await d.diagnosticarProblemas('lenta', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag lenta ok', lenta.ok === true);
  check('diag lenta cpu 92', lenta.datos.cpuPct === 92);
  check('diag lenta ram 91%', lenta.datos.ramPct === 91);
  check('diag lenta disco 3/256 GB', lenta.datos.discoLibreGB === 3 && lenta.datos.discoTotalGB === 256);
  check('diag lenta temp 2400 MB', lenta.datos.tempMB === 2400);
  check('diag lenta 3 de inicio', lenta.datos.inicio.length === 3);

  // --- diagnosticarProblemas: lenta (Linux real, esta VM) ---
  const lentaLinux = await d.diagnosticarProblemas('lenta', {}, {});
  check('diag lenta Linux ok', lentaLinux.ok === true);
  check('diag lenta Linux cpu número', typeof lentaLinux.datos.cpuPct === 'number');
  check('diag lenta Linux disco libre > 0', lentaLinux.datos.discoLibreGB > 0);
  check('diag lenta Linux temp número', typeof lentaLinux.datos.tempMB === 'number');

  // --- diagnosticarProblemas: impresora (Windows simulado) ---
  const impDiag = await d.diagnosticarProblemas('impresora', {}, { platform: 'win32', runPs: makeRunPs({ cola: PS.colaParada }) });
  check('diag impresora ok', impDiag.ok === true);
  check('diag impresora cola parada', impDiag.datos.colaCorriendo === false);
  check('diag impresora 2 impresoras, 5 atorados', impDiag.datos.impresoras.length === 2 && impDiag.datos.trabajosAtorados === 5);
  const impLinux = await d.diagnosticarProblemas('impresora', {}, {});
  check('diag impresora Linux -> solo Windows', impLinux.ok === false && /Windows/.test(impLinux.error || ''));

  // --- diagnosticarProblemas: programa (Windows simulado) ---
  const progDiag = await d.diagnosticarProblemas('programa', { programa: 'Word' }, { platform: 'win32', runPs: makeRunPs() });
  check('diag programa ok', progDiag.ok === true);
  check('diag programa instalado', progDiag.datos.instalado === true);
  check('diag programa ruta Office16', (progDiag.datos.ruta || '').indexOf('Office16') !== -1);
  check('diag programa ruta existe', progDiag.datos.existeRuta === true);
  check('diag programa proceso atorado WINWORD', progDiag.datos.procesoAtorado === true && progDiag.datos.procesoNombre === 'WINWORD');
  check('diag programa acceso directo roto', progDiag.datos.accesoDirectoExiste === true && progDiag.datos.accesoDirectoDestinoExiste === false);
  const progSinNombre = await d.diagnosticarProblemas('programa', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag programa sin nombre -> error', progSinNombre.ok === false);
  const progLinux = await d.diagnosticarProblemas('programa', { programa: 'Word' }, {});
  check('diag programa Linux -> solo Windows', progLinux.ok === false);
  const progNo = await d.diagnosticarProblemas('programa', { programa: 'Word' }, { platform: 'win32', runPs: async (s) => {
    if (s.indexOf('InstallLocation') !== -1) return 'Google Chrome|141.0|C:\\Chrome';
    if (s.indexOf('Get-Process') !== -1) return 'chrome';
    if (s.indexOf('WScript.Shell') !== -1) return '';
    return '';
  } });
  check('diag programa no instalado', progNo.ok === true && progNo.datos.instalado === false && progNo.datos.procesoAtorado === false);

  // --- solucionarProblemas: cada arreglo seguro ---
  const win = { platform: 'win32', runPs: makeRunPs() };
  const temp = await d.solucionarProblemas('lenta', 'limpiarTemp', {}, win);
  check('fix limpiarTemp ok con detalle GB', temp.ok === true && /2\.3 GB/.test(temp.detalle || ''));
  const ini = await d.solucionarProblemas('lenta', 'desactivarInicio', { param: 'OneDrive' }, win);
  check('fix desactivarInicio HKCU ok', ini.ok === true && /OneDrive/.test(ini.detalle || ''));
  const iniHklm = await d.solucionarProblemas('lenta', 'desactivarInicio', { param: 'Teams' }, { platform: 'win32', runPs: makeRunPs({ inicio: 'SOL-INICIO-HKLM:Teams' }) });
  check('fix desactivarInicio HKLM -> manual', iniHklm.ok === false && !!iniHklm.manual);
  const pap = await d.solucionarProblemas('lenta', 'vaciarPapelera', {}, win);
  check('fix vaciarPapelera ok', pap.ok === true);
  // Reiniciar cola: app elevada (directo) y sin elevar (UAC).
  const colaDirecta = await d.solucionarProblemas('impresora', 'reiniciarCola', {}, win);
  check('fix reiniciarCola elevada ok', colaDirecta.ok === true);
  let uacLlamado = 0;
  const colaUac = await d.solucionarProblemas('impresora', 'reiniciarCola', {}, {
    platform: 'win32',
    runPs: makeRunPs({ admin: false }),
    runElevatedOutput: async () => { uacLlamado++; return { code: 0, output: 'SOL-COLA-OK' }; },
  });
  check('fix reiniciarCola sin elevar usa UAC', colaUac.ok === true && uacLlamado === 1);
  const pred = await d.solucionarProblemas('impresora', 'ponerPredeterminada', { param: 'HP LaserJet' }, win);
  check('fix ponerPredeterminada ok', pred.ok === true && /HP LaserJet/.test(pred.mensaje || ''));
  const trab = await d.solucionarProblemas('impresora', 'limpiarTrabajos', {}, {
    platform: 'win32',
    runPs: makeRunPs({ admin: false }),
    runElevatedOutput: async () => ({ code: 0, output: 'SOL-TRABAJOS-OK' }),
  });
  check('fix limpiarTrabajos con UAC ok', trab.ok === true);
  const prueba = await d.solucionarProblemas('impresora', 'paginaPrueba', { param: 'HP LaserJet' }, win);
  check('fix paginaPrueba ok', prueba.ok === true);
  const proc = await d.solucionarProblemas('programa', 'cerrarProceso', { param: 'WINWORD' }, win);
  check('fix cerrarProceso ok', proc.ok === true);
  const procNo = await d.solucionarProblemas('programa', 'cerrarProceso', { param: 'WINWORD' }, { platform: 'win32', runPs: makeRunPs({ proceso: 'SOL-PROCESO-NO' }) });
  check('fix cerrarProceso ya no corre -> error claro', procNo.ok === false && /ya no estaba/.test(procNo.error || ''));
  const desc = await d.solucionarProblemas('lenta', 'borrarTodo', {}, win);
  check('fix desconocido -> error', desc.ok === false);
  const tempLinux = await d.solucionarProblemas('lenta', 'limpiarTemp', {}, {});
  check('fix limpiarTemp en Linux -> solo Windows + manual', tempLinux.ok === false && !!tempLinux.manual);

  console.log('\nSOLUCIONAR-274: ' + passed + ' OK, ' + failed + ' FAIL');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error('ERROR', e); process.exit(2); });
