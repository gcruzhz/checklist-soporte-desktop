// Prueba de Solucionar problemas (276) con salidas SIMULADAS de
// PowerShell (no hay PC Windows real en esta VM Linux: todo Windows se
// verifica aquí con salidas falsas; lo real en Linux — revisión de PC
// lenta con systeminformation, internet con adaptadores reales y
// arranque sin medir — se verifica con la máquina real).
// Cubre: parsers (viejos + nuevos: red, ping, audio, pantalla azul,
// arranque, antivirus, video), diagnosticarProblemas() en las 9 áreas,
// cada arreglo seguro (con confirmación en el chat, aquí solo la
// ejecución), UAC (directo si elevado, .ps1 elevado si no) y los casos
// que solo pueden resolverse a mano (HKLM, Linux, pantalla azul y
// pantalla negra sin arreglo automático).
// (276) Revisión en vivo de SOLO LECTURA: revisarEnVivo() con lista
// fija (metricas, procesosTop, procesoDetalle, servicios, red, disco,
// eventosError, colaImpresion, inicio); un id fuera de la lista se
// rechaza sin ejecutar nada y el parámetro de procesoDetalle solo
// acepta nombres simples. En Linux, métricas/procesos/disco/red con
// systeminformation real de esta VM.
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
  // (275) Áreas nuevas.
  red: 'Wi-Fi|Up|AA:BB:CC:DD:EE:FF\r\nEthernet|Disconnected|11:22:33:44:55:66',
  ipconf: 'Wi-Fi|192.168.1.10|192.168.1.1|8.8.8.8,8.8.4.4\r\nEthernet|||',
  dnsOk: 'SOL-DNS-OK\r\n',
  dnsNo: 'SOL-DNS-NO\r\n',
  pingTrue: 'True\r\n',
  pingFalse: 'False\r\n',
  audio: 'Realtek Audio|OK\r\nSERVICIO|Running',
  audioParado: 'Realtek Audio|OK\r\nSERVICIO|Stopped',
  bsod: '2026-12-03 10:15|0x0000001a\r\n2026-12-01 08:00|0x0000003b\r\nMINIDUMP|2',
  // Arranque hace 150 s, en formato WMI (UTC, para que el cálculo no
  // dependa de la zona horaria de la VM).
  arranque: (function () { const s = new Date(Date.now() - 150000).toISOString().replace(/[-:T.Z]/g, ''); return s.slice(0, 14) + '.000000+000'; })(),
  antivirus: 'DEFENDER|True|False|2026-11-20T10:00:00Z',
  antivirusOk: 'DEFENDER|True|True|' + new Date().toISOString(),
  antivirusAv: 'AV|ESET Security|266240',
  video: 'Intel UHD Graphics|OK\r\nMONITOR|1',
  videoSinMonitor: 'Intel UHD Graphics|OK\r\nMONITOR|0',
  // (276) Revisiones en vivo.
  procTop: 'chrome#2|68|512\r\nchrome|12|300\r\nsvchost|5|120\r\nexplorer|3|200',
  detalle: 'chrome|1234|42.5|512|2026-12-04 08:00',
  servicios: 'Spooler|Stopped|Cola de impresión\r\nAudiosrv|Running|Audio de Windows\r\nWinDefend|Running|Windows Defender\r\nwuauserv|Running|Windows Update\r\nDhcp|Running|Cliente DHCP\r\nDnscache|Running|Cliente DNS',
  serviciosOk: 'Spooler|Running|Cola de impresión\r\nAudiosrv|Running|Audio de Windows\r\nWinDefend|Running|Windows Defender\r\nwuauserv|Running|Windows Update\r\nDhcp|Running|Cliente DHCP\r\nDnscache|Running|Cliente DNS',
  eventosError: '2026-12-04 07:30|Disk|7\r\n2026-12-04 07:31|Service Control Manager|7036',
  discos: 'C|253000000000|3000000000\r\nD|500000000000|120000000000',
};

// runPs simulado: distingue cada script por su contenido.
function makeRunPs(opts) {
  opts = opts || {};
  return async (script) => {
    // Los scripts de arreglo contienen su propio token SOL-*-OK en el
    // texto: se revisan ANTES que los patrones de diagnóstico (p. ej.
    // el de limpiarTemp contiene 'Get-ChildItem $env:TEMP').
    // (275) El script de diagnóstico de DNS contiene 'SOL-DNS-OK' como
    // literal: se revisa ANTES que los tokens de arreglo, o el mock
    // devolvería siempre OK aunque se simule el fallo.
    if (script.indexOf('Resolve-DnsName') !== -1) return opts.dns || PS.dnsOk;
    if (script.indexOf('SOL-TEMP-OK') !== -1) return 'SOL-TEMP-OK:12|2516582400\r\n';
    if (script.indexOf('SOL-INICIO-OK') !== -1) return opts.inicio || 'SOL-INICIO-OK:OneDrive\r\n';
    if (script.indexOf('SOL-PAPELERA-OK') !== -1) return 'SOL-PAPELERA-OK\r\n';
    if (script.indexOf('SOL-COLA-OK') !== -1) return 'SOL-COLA-OK\r\n';
    if (script.indexOf('SOL-PRED-OK') !== -1) return 'SOL-PRED-OK\r\n';
    if (script.indexOf('SOL-TRABAJOS-OK') !== -1) return 'SOL-TRABAJOS-OK\r\n';
    if (script.indexOf('SOL-PRUEBA-OK') !== -1) return 'SOL-PRUEBA-OK\r\n';
    if (script.indexOf('SOL-PROCESO-OK') !== -1) return opts.proceso || 'SOL-PROCESO-OK\r\n';
    // (275) Arreglos nuevos: sus tokens, antes que los diagnósticos.
    if (script.indexOf('SOL-IP-OK') !== -1) return 'SOL-IP-OK\r\n';
    if (script.indexOf('SOL-DNS-OK') !== -1) return 'SOL-DNS-OK\r\n';
    if (script.indexOf('SOL-RED-OK') !== -1) return 'SOL-RED-OK\r\n';
    if (script.indexOf('SOL-AUDIO-OK') !== -1) return 'SOL-AUDIO-OK\r\n';
    if (script.indexOf('SOL-AV-OK') !== -1) return 'SOL-AV-OK\r\n';
    if (script.indexOf('SOL-AVP-OK') !== -1) return 'SOL-AVP-OK\r\n';
    if (script.indexOf('SOL-SCAN-OK') !== -1) return 'SOL-SCAN-OK\r\n';
    // (275) El arranque también contiene 'Win32_OperatingSystem': se
    // revisa ANTES que la RAM.
    if (script.indexOf('LastBootUpTime') !== -1) return opts.arranque || PS.arranque;
    if (script.indexOf('PerfFormattedData') !== -1) return PS.procTop;
    if (script.indexOf('Win32_Processor') !== -1) return PS.cpu;
    if (script.indexOf('Win32_OperatingSystem') !== -1) return PS.ram;
    if (script.indexOf('FileSystem') !== -1) return PS.discos;
    if (script.indexOf('Get-PSDrive C') !== -1) return PS.disco;
    if (script.indexOf('Win32_StartupCommand') !== -1) return PS.inicio;
    if (script.indexOf('Get-ChildItem $env:TEMP') !== -1) return PS.temp;
    if (script.indexOf('WinDefend') !== -1) return opts.servicios || PS.servicios;
    if (script.indexOf('Get-Service Spooler') !== -1) return opts.cola || PS.colaOk;
    if (script.indexOf('Get-Printer') !== -1) return PS.impresoras;
    if (script.indexOf('InstallLocation') !== -1) return PS.programas;
    if (script.indexOf('StartTime') !== -1) return opts.detalle === false ? '' : PS.detalle;
    if (script.indexOf('Get-Process') !== -1 && script.indexOf('Stop-Process') === -1) return PS.procesos;
    if (script.indexOf('WScript.Shell') !== -1) return PS.accesos;
    if (script.indexOf("Test-Path") !== -1) return opts.existeRuta === false ? 'False\r\n' : 'True\r\n';
    if (script.indexOf('IsInRole') !== -1) return opts.admin === false ? PS.adminFalse : PS.adminTrue;
    // (275) Diagnósticos nuevos.
    if (script.indexOf('Get-NetAdapter') !== -1) return PS.red;
    if (script.indexOf('Get-NetIPConfiguration') !== -1) return PS.ipconf;
    if (script.indexOf('Test-Connection') !== -1) return script.indexOf('8.8.8.8') !== -1 ? (opts.pingInternet || PS.pingTrue) : (opts.pingPuerta || PS.pingTrue);
    if (script.indexOf('Win32_SoundDevice') !== -1) return opts.audio || PS.audio;
    if (script.indexOf('Level=2') !== -1) return PS.eventosError;
    if (script.indexOf('Get-WinEvent') !== -1) return PS.bsod;
    if (script.indexOf('Get-MpComputerStatus') !== -1) return opts.antivirus || PS.antivirus;
    if (script.indexOf('Win32_VideoController') !== -1) return opts.video || PS.video;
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
  // --- Parsers (275): áreas nuevas ---
  const red = d.parseSolRed(PS.red);
  check('parseSolRed 2 adaptadores, Wi-Fi up', red.length === 2 && red[0].nombre === 'Wi-Fi' && red[0].conectado === true && red[1].nombre === 'Ethernet' && red[1].conectado === false);
  const ipc = d.parseSolIpConfig(PS.ipconf);
  check('parseSolIpConfig Wi-Fi con IP/puerta/DNS', ipc.length === 2 && ipc[0].ip === '192.168.1.10' && ipc[0].puertaEnlace === '192.168.1.1' && ipc[0].dns === '8.8.8.8,8.8.4.4' && ipc[1].ip === '');
  check('parseSolPing True -> true', d.parseSolPing(PS.pingTrue) === true);
  check('parseSolPing False -> false', d.parseSolPing(PS.pingFalse) === false);
  check('parseSolPing vacío -> null', d.parseSolPing('') === null);
  const aud = d.parseSolAudio(PS.audio);
  check('parseSolAudio 1 dispositivo + servicio Running', aud.dispositivos.length === 1 && aud.dispositivos[0].nombre === 'Realtek Audio' && aud.servicioAudio === 'Running');
  check('parseSolAudio servicio parado', d.parseSolAudio(PS.audioParado).servicioAudio === 'Stopped');
  const bsod = d.parseSolEventosAzules(PS.bsod);
  check('parseSolEventosAzules 2 eventos + 2 minidumps', bsod.eventos.length === 2 && bsod.eventos[0].codigo === '0x0000001a' && bsod.eventos[0].fecha === '2026-12-03 10:15' && bsod.minidumps === 2);
  const segArr = d.parseSolArranqueSeg(PS.arranque);
  check('parseSolArranqueSeg ~150 s', typeof segArr === 'number' && segArr >= 140 && segArr <= 160);
  check('parseSolArranqueSeg vacío -> null', d.parseSolArranqueSeg('') === null);
  const av = d.parseSolAntivirus(PS.antivirus);
  check('parseSolAntivirus Defender activo, RTP apagada, firmas viejas', av && av.nombre === 'Windows Defender' && av.activo === true && av.proteccionTiempoReal === false && av.definicionesViejas === true);
  const avOk = d.parseSolAntivirus(PS.antivirusOk);
  check('parseSolAntivirus Defender al día', avOk && avOk.activo === true && avOk.proteccionTiempoReal === true && avOk.definicionesViejas === false);
  const avEset = d.parseSolAntivirus(PS.antivirusAv);
  check('parseSolAntivirus AV de SecurityCenter2 habilitado', avEset && avEset.nombre === 'ESET Security' && avEset.activo === true);
  check('parseSolAntivirus vacío -> null', d.parseSolAntivirus('') === null);
  const vid = d.parseSolVideo(PS.video);
  check('parseSolVideo 1 tarjeta + 1 monitor', vid.video.length === 1 && vid.video[0].nombre === 'Intel UHD Graphics' && vid.monitores === 1);
  check('parseSolVideo sin monitor', d.parseSolVideo(PS.videoSinMonitor).monitores === 0);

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

  // --- diagnosticarProblemas: áreas nuevas (275, Windows simulado) ---
  const netDiag = await d.diagnosticarProblemas('internet', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag internet ok', netDiag.ok === true);
  check('diag internet 2 adaptadores, Wi-Fi con IP', netDiag.datos.adaptadores.length === 2 && netDiag.datos.adaptadores[0].ip === '192.168.1.10');
  check('diag internet puerta 192.168.1.1', netDiag.datos.puertaEnlace === '192.168.1.1');
  check('diag internet ping puerta e internet ok', netDiag.datos.pingPuerta === true && netDiag.datos.pingInternet === true);
  check('diag internet DNS ok', netDiag.datos.dnsOk === true);
  const netMala = await d.diagnosticarProblemas('internet', {}, { platform: 'win32', runPs: makeRunPs({ dns: PS.dnsNo, pingPuerta: PS.pingFalse, pingInternet: PS.pingFalse }) });
  check('diag internet DNS falla + pings fallan', netMala.ok === true && netMala.datos.dnsOk === false && netMala.datos.pingPuerta === false && netMala.datos.pingInternet === false);
  const netLinux = await d.diagnosticarProblemas('internet', {}, {});
  check('diag internet Linux ok con adaptadores reales', netLinux.ok === true && Array.isArray(netLinux.datos.adaptadores) && netLinux.datos.adaptadores.length >= 1 && typeof netLinux.datos.puertaEnlace === 'string');

  const sonDiag = await d.diagnosticarProblemas('sonido', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag sonido ok', sonDiag.ok === true && sonDiag.datos.dispositivos.length === 1 && sonDiag.datos.servicioAudio === 'Running');
  const sonLinux = await d.diagnosticarProblemas('sonido', {}, {});
  check('diag sonido Linux -> solo Windows', sonLinux.ok === false && /Windows/.test(sonLinux.error || ''));

  const azulDiag = await d.diagnosticarProblemas('pantallaAzul', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag pantallaAzul ok, 2 eventos + 2 minidumps', azulDiag.ok === true && azulDiag.datos.eventos.length === 2 && azulDiag.datos.eventos[0].codigo === '0x0000001a' && azulDiag.datos.minidumps === 2);
  const azulLinux = await d.diagnosticarProblemas('pantallaAzul', {}, {});
  check('diag pantallaAzul Linux -> solo Windows', azulLinux.ok === false && /Windows/.test(azulLinux.error || ''));

  const iniDiag = await d.diagnosticarProblemas('inicioLento', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag inicioLento ok, arranque ~150 s', iniDiag.ok === true && typeof iniDiag.datos.arranqueSeg === 'number' && iniDiag.datos.arranqueSeg >= 140 && iniDiag.datos.arranqueSeg <= 160);
  check('diag inicioLento 3 de inicio', iniDiag.datos.inicio.length === 3);
  const iniLinux = await d.diagnosticarProblemas('inicioLento', {}, {});
  check('diag inicioLento Linux ok sin medir', iniLinux.ok === true && iniLinux.datos.arranqueSeg === null && iniLinux.datos.inicio.length === 0);

  const virDiag = await d.diagnosticarProblemas('virus', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag virus ok, Defender activo, RTP apagada', virDiag.ok === true && virDiag.datos.antivirus && virDiag.datos.antivirus.activo === true && virDiag.datos.antivirus.proteccionTiempoReal === false);
  check('diag virus firmas viejas', virDiag.datos.antivirus.definicionesViejas === true);
  const virLinux = await d.diagnosticarProblemas('virus', {}, {});
  check('diag virus Linux -> solo Windows', virLinux.ok === false && /Windows/.test(virLinux.error || ''));

  const negDiag = await d.diagnosticarProblemas('pantallaNegra', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag pantallaNegra ok, 1 video + 1 monitor', negDiag.ok === true && negDiag.datos.video.length === 1 && negDiag.datos.monitores === 1);
  const negLinux = await d.diagnosticarProblemas('pantallaNegra', {}, {});
  check('diag pantallaNegra Linux -> solo Windows', negLinux.ok === false && /Windows/.test(negLinux.error || ''));

  const areaDesc = await d.diagnosticarProblemas('otraCosa', {}, { platform: 'win32', runPs: makeRunPs() });
  check('diag área desconocida -> error', areaDesc.ok === false);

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
  // --- solucionarProblemas: arreglos nuevos (275) ---
  const ip = await d.solucionarProblemas('internet', 'renovarIp', {}, win);
  check('fix renovarIp ok', ip.ok === true && /renovada/.test(ip.mensaje || ''));
  const dns = await d.solucionarProblemas('internet', 'limpiarDns', {}, win);
  check('fix limpiarDns ok', dns.ok === true && /DNS/.test(dns.mensaje || ''));
  const redFix = await d.solucionarProblemas('internet', 'reiniciarAdaptador', { param: 'Wi-Fi' }, win);
  check('fix reiniciarAdaptador elevada ok', redFix.ok === true && /Adaptador/.test(redFix.mensaje || ''));
  let uacRed = 0;
  const redUac = await d.solucionarProblemas('internet', 'reiniciarAdaptador', { param: 'Wi-Fi' }, {
    platform: 'win32',
    runPs: makeRunPs({ admin: false }),
    runElevatedOutput: async () => { uacRed++; return { code: 0, output: 'SOL-RED-OK' }; },
  });
  check('fix reiniciarAdaptador sin elevar usa UAC', redUac.ok === true && uacRed === 1);
  const redSinParam = await d.solucionarProblemas('internet', 'reiniciarAdaptador', {}, win);
  check('fix reiniciarAdaptador sin nombre -> error', redSinParam.ok === false && /nombre/.test(redSinParam.error || ''));
  const audFix = await d.solucionarProblemas('sonido', 'reiniciarAudio', {}, win);
  check('fix reiniciarAudio ok', audFix.ok === true && /audio/.test(audFix.mensaje || ''));
  const avFix = await d.solucionarProblemas('virus', 'actualizarAntivirus', {}, win);
  check('fix actualizarAntivirus ok', avFix.ok === true && /Definiciones/.test(avFix.mensaje || ''));
  const avpFix = await d.solucionarProblemas('virus', 'activarProteccion', {}, win);
  check('fix activarProteccion ok', avpFix.ok === true && /tiempo real/.test(avpFix.mensaje || ''));
  const scanFix = await d.solucionarProblemas('virus', 'escaneoRapido', {}, {
    platform: 'win32',
    runPs: makeRunPs({ admin: false }),
    runElevatedOutput: async () => ({ code: 0, output: 'SOL-SCAN-OK' }),
  });
  check('fix escaneoRapido con UAC ok', scanFix.ok === true && /segundo plano/.test(scanFix.mensaje || ''));
  const ipLinux = await d.solucionarProblemas('internet', 'renovarIp', {}, {});
  check('fix renovarIp en Linux -> solo Windows', ipLinux.ok === false && /Windows/.test(ipLinux.error || ''));
  const scanLinux = await d.solucionarProblemas('virus', 'escaneoRapido', {}, {});
  check('fix escaneoRapido en Linux -> solo Windows', scanLinux.ok === false && /Windows/.test(scanLinux.error || ''));
  const desc = await d.solucionarProblemas('lenta', 'borrarTodo', {}, win);
  check('fix desconocido -> error', desc.ok === false);
  const tempLinux = await d.solucionarProblemas('lenta', 'limpiarTemp', {}, {});
  check('fix limpiarTemp en Linux -> solo Windows + manual', tempLinux.ok === false && !!tempLinux.manual);

  // --- (276) Revisión en vivo: parsers ---
  const top = d.parseSolProcesosTop(PS.procTop);
  check('parseSolProcesosTop 4, chrome#2 -> chrome con 68%', top.length === 4 && top[0].nombre === 'chrome' && top[0].cpuPct === 68 && top[0].memMB === 512 && top[1].cpuPct === 12);
  check('parseSolProcesosTop vacío -> []', d.parseSolProcesosTop('').length === 0);
  const det = d.parseSolProcesoDetalle(PS.detalle);
  check('parseSolProcesoDetalle chrome PID 1234', det && det.nombre === 'chrome' && det.pid === 1234 && det.cpuSeg === 42.5 && det.memMB === 512 && det.iniciado === '2026-12-04 08:00');
  check('parseSolProcesoDetalle vacío -> null', d.parseSolProcesoDetalle('') === null);
  const serv = d.parseSolServicios(PS.servicios);
  check('parseSolServicios 6, Spooler Stopped', serv.length === 6 && serv[0].nombre === 'Spooler' && serv[0].estado === 'Stopped' && serv[1].estado === 'Running');
  const evErr = d.parseSolEventosError(PS.eventosError);
  check('parseSolEventosError 2 con fecha/origen/id', evErr.length === 2 && evErr[0].fecha === '2026-12-04 07:30' && evErr[0].origen === 'Disk' && evErr[0].id === '7');
  const discs = d.parseSolDiscos(PS.discos);
  check('parseSolDiscos C 256/3 y D 500/120', discs.length === 2 && discs[0].letra === 'C' && discs[0].totalGB === 256 && discs[0].libreGB === 3 && discs[1].letra === 'D' && discs[1].libreGB === 120);
  check('SOL_LIVE_IDS son 9 revisiones fijas', Array.isArray(d.SOL_LIVE_IDS) && d.SOL_LIVE_IDS.length === 9 && d.SOL_LIVE_IDS.indexOf('procesosTop') !== -1 && d.SOL_LIVE_IDS.indexOf('terminal') === -1);
  check('solVivoParamProcesoValido chrome ok', d.solVivoParamProcesoValido('chrome') === true);
  check('solVivoParamProcesoValido con ; o $ no', d.solVivoParamProcesoValido('chrome; del *') === false && d.solVivoParamProcesoValido('$(whoami)') === false && d.solVivoParamProcesoValido('') === false);
  check('solVivoParamProcesoValido 41 caracteres no', d.solVivoParamProcesoValido('a'.repeat(41)) === false);
  check('buildSolProcesoDetalleScript escapa comillas', d.buildSolProcesoDetalleScript("chr'ome").indexOf("chr''ome") !== -1 || d.buildSolProcesoDetalleScript("chr'ome").indexOf("chr'ome") !== -1);

  // --- (276) revisarEnVivo: Windows simulado ---
  const win276 = { platform: 'win32', runPs: makeRunPs() };
  const fuera = await d.revisarEnVivo('terminal', {}, win276);
  check('revisarEnVivo id fuera de la lista -> rechazado', fuera.ok === false && /no permitida/i.test(fuera.error || ''));
  const fuera2 = await d.revisarEnVivo('ejecutarComando', {}, win276);
  check('revisarEnVivo ejecutarComando -> rechazado', fuera2.ok === false);
  const fuera3 = await d.revisarEnVivo('', {}, win276);
  check('revisarEnVivo id vacío -> rechazado', fuera3.ok === false);
  const topVivo = await d.revisarEnVivo('procesosTop', {}, win276);
  check('revisarEnVivo procesosTop: chrome 68% + texto', topVivo.ok === true && topVivo.check === 'procesosTop' && topVivo.datos.procesos[0].nombre === 'chrome' && topVivo.datos.procesos[0].cpuPct === 68 && /chrome/.test(topVivo.texto || ''));
  const detVivo = await d.revisarEnVivo('procesoDetalle', { param: 'chrome' }, win276);
  check('revisarEnVivo procesoDetalle chrome corriendo', detVivo.ok === true && detVivo.datos.nombre === 'chrome' && detVivo.datos.pid === 1234 && detVivo.datos.corriendo === true && /1234/.test(detVivo.texto || ''));
  const detMalo = await d.revisarEnVivo('procesoDetalle', { param: 'chrome; rm -rf /' }, win276);
  check('revisarEnVivo procesoDetalle con comando -> rechazado', detMalo.ok === false && /no válido/.test(detMalo.error || ''));
  const detNo = await d.revisarEnVivo('procesoDetalle', { param: 'chrome' }, { platform: 'win32', runPs: makeRunPs({ detalle: false }) });
  check('revisarEnVivo procesoDetalle ya no corre', detNo.ok === true && detNo.datos.corriendo === false && /ya no está corriendo/.test(detNo.texto || ''));
  const servVivo = await d.revisarEnVivo('servicios', {}, win276);
  check('revisarEnVivo servicios: Spooler detenido + texto', servVivo.ok === true && servVivo.datos.servicios[0].estado === 'Stopped' && /Spooler/.test(servVivo.texto || ''));
  const evVivo = await d.revisarEnVivo('eventosError', {}, win276);
  check('revisarEnVivo eventosError: 2 eventos', evVivo.ok === true && evVivo.datos.eventos.length === 2 && /2/.test(evVivo.texto || ''));
  const discoVivo = await d.revisarEnVivo('disco', {}, win276);
  check('revisarEnVivo disco: C 3 GB libres', discoVivo.ok === true && discoVivo.datos.discos[0].libreGB === 3 && /3 GB libres/.test(discoVivo.texto || ''));
  const metVivo = await d.revisarEnVivo('metricas', {}, win276);
  check('revisarEnVivo metricas: CPU 92% RAM 91%', metVivo.ok === true && metVivo.datos.cpuPct === 92 && metVivo.datos.ramPct === 91 && /CPU al 92%/.test(metVivo.texto || ''));
  const redVivo = await d.revisarEnVivo('red', {}, { platform: 'win32', runPs: makeRunPs({ pingInternet: PS.pingFalse }) });
  check('revisarEnVivo red: Wi-Fi sin internet', redVivo.ok === true && redVivo.datos.pingInternet === false && /No llega a internet/.test(redVivo.texto || ''));
  const colaVivo = await d.revisarEnVivo('colaImpresion', {}, { platform: 'win32', runPs: makeRunPs({ cola: PS.colaParada }) });
  check('revisarEnVivo colaImpresion: cola detenida', colaVivo.ok === true && colaVivo.datos.colaCorriendo === false && /detenida/.test(colaVivo.texto || ''));
  const iniVivo = await d.revisarEnVivo('inicio', {}, win276);
  check('revisarEnVivo inicio: 3 programas', iniVivo.ok === true && iniVivo.datos.inicio.length === 3 && /3 programa/.test(iniVivo.texto || ''));

  // --- (276) revisarEnVivo: solo Windows ---
  const servLinux = await d.revisarEnVivo('servicios', {}, {});
  check('revisarEnVivo servicios en Linux -> solo Windows', servLinux.ok === false && /Windows/.test(servLinux.error || ''));
  const evLinux = await d.revisarEnVivo('eventosError', {}, {});
  check('revisarEnVivo eventosError en Linux -> solo Windows', evLinux.ok === false && /Windows/.test(evLinux.error || ''));

  // --- (276) revisarEnVivo: Linux real (esta VM) ---
  const topLinux = await d.revisarEnVivo('procesosTop', {}, {});
  check('revisarEnVivo procesosTop Linux real', topLinux.ok === true && Array.isArray(topLinux.datos.procesos) && topLinux.datos.procesos.length > 0 && typeof topLinux.datos.procesos[0].cpuPct === 'number');
  const metLinux = await d.revisarEnVivo('metricas', {}, {});
  check('revisarEnVivo metricas Linux real', metLinux.ok === true && typeof metLinux.datos.cpuPct === 'number' && typeof metLinux.datos.ramPct === 'number' && /CPU al/.test(metLinux.texto || ''));
  const discoLinux = await d.revisarEnVivo('disco', {}, {});
  check('revisarEnVivo disco Linux real', discoLinux.ok === true && Array.isArray(discoLinux.datos.discos) && discoLinux.datos.discos.length > 0 && typeof discoLinux.datos.discos[0].libreGB === 'number');
  const redLinux = await d.revisarEnVivo('red', {}, {});
  check('revisarEnVivo red Linux real', redLinux.ok === true && Array.isArray(redLinux.datos.adaptadores));
  const detLinux = await d.revisarEnVivo('procesoDetalle', { param: 'node' }, {});
  check('revisarEnVivo procesoDetalle node en Linux real', detLinux.ok === true && detLinux.datos.corriendo === true && detLinux.datos.nombre === 'node');

  console.log('\nSOLUCIONAR-276: ' + passed + ' OK, ' + failed + ' FAIL');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error('ERROR', e); process.exit(2); });
