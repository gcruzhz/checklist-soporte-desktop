# Parche de pruebas escritorio 2.5.26: test-solucionar-2.5.25.js ->
# test-solucionar-2.5.26.js. Agrega la serie 276 (revisarEnVivo):
# parsers nuevos, lista fija (id fuera -> rechazado sin ejecutar),
# cada revisión en Windows simulado y en Linux real (esta VM),
# validación del parámetro de procesoDetalle y textos en una línea.
# Uso: python3 scripts/patch_test_20276_desktop.py (corre desde scripts/)
import os
import shutil

BASE = '/home/hatch/workspace/android/checklist-desktop'
SCRIPTS = os.path.join(BASE, 'scripts')
SRC = os.path.join(SCRIPTS, 'test-solucionar-2.5.25.js')
P = os.path.join(SCRIPTS, 'test-solucionar-2.5.26.js')

shutil.copyfile(SRC, P)
s = open(P, encoding='utf-8').read()


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, 'NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    s = s.replace(old, new)


# --- Cabecera: 275 -> 276 + nota de lo nuevo.
rep("// Prueba de Solucionar problemas (275) con salidas SIMULADAS de",
    "// Prueba de Solucionar problemas (276) con salidas SIMULADAS de")
rep("// que solo pueden resolverse a mano (HKLM, Linux, pantalla azul y\n// pantalla negra sin arreglo automático).",
    "// que solo pueden resolverse a mano (HKLM, Linux, pantalla azul y\n// pantalla negra sin arreglo automático).\n// (276) Revisión en vivo de SOLO LECTURA: revisarEnVivo() con lista\n// fija (metricas, procesosTop, procesoDetalle, servicios, red, disco,\n// eventosError, colaImpresion, inicio); un id fuera de la lista se\n// rechaza sin ejecutar nada y el parámetro de procesoDetalle solo\n// acepta nombres simples. En Linux, métricas/procesos/disco/red con\n// systeminformation real de esta VM.")

# --- Salidas simuladas nuevas (tras videoSinMonitor).
rep("""  videoSinMonitor: 'Intel UHD Graphics|OK\\r\\nMONITOR|0',
};""",
    """  videoSinMonitor: 'Intel UHD Graphics|OK\\r\\nMONITOR|0',
  // (276) Revisiones en vivo.
  procTop: 'chrome#2|68|512\\r\\nchrome|12|300\\r\\nsvchost|5|120\\r\\nexplorer|3|200',
  detalle: 'chrome|1234|42.5|512|2026-12-04 08:00',
  servicios: 'Spooler|Stopped|Cola de impresión\\r\\nAudiosrv|Running|Audio de Windows\\r\\nWinDefend|Running|Windows Defender\\r\\nwuauserv|Running|Windows Update\\r\\nDhcp|Running|Cliente DHCP\\r\\nDnscache|Running|Cliente DNS',
  serviciosOk: 'Spooler|Running|Cola de impresión\\r\\nAudiosrv|Running|Audio de Windows\\r\\nWinDefend|Running|Windows Defender\\r\\nwuauserv|Running|Windows Update\\r\\nDhcp|Running|Cliente DHCP\\r\\nDnscache|Running|Cliente DNS',
  eventosError: '2026-12-04 07:30|Disk|7\\r\\n2026-12-04 07:31|Service Control Manager|7036',
  discos: 'C|253000000000|3000000000\\r\\nD|500000000000|120000000000',
};""")

# --- Ramas del mock: ANTES de las genéricas que las taparían.
# Servicios contiene 'Get-Service Spooler' (cola) y 'WinDefend'.
rep("    if (script.indexOf('Get-Service Spooler') !== -1) return opts.cola || PS.colaOk;",
    "    if (script.indexOf('WinDefend') !== -1) return opts.servicios || PS.servicios;\n    if (script.indexOf('Get-Service Spooler') !== -1) return opts.cola || PS.colaOk;")
# Detalle contiene 'Get-Process' (procesos) y 'StartTime'.
rep("    if (script.indexOf('Get-Process') !== -1 && script.indexOf('Stop-Process') === -1) return PS.procesos;",
    "    if (script.indexOf('StartTime') !== -1) return opts.detalle === false ? '' : PS.detalle;\n    if (script.indexOf('Get-Process') !== -1 && script.indexOf('Stop-Process') === -1) return PS.procesos;")
# Eventos de error contiene 'Get-WinEvent' (pantalla azul).
rep("    if (script.indexOf('Get-WinEvent') !== -1) return PS.bsod;",
    "    if (script.indexOf('Level=2') !== -1) return PS.eventosError;\n    if (script.indexOf('Get-WinEvent') !== -1) return PS.bsod;")
# Procesos top contiene 'Win32_Processor'? No: PerfFormattedData.
rep("    if (script.indexOf('Win32_Processor') !== -1) return PS.cpu;",
    "    if (script.indexOf('PerfFormattedData') !== -1) return PS.procTop;\n    if (script.indexOf('Win32_Processor') !== -1) return PS.cpu;")
# Discos contiene 'Get-PSDrive' sin ' C' tras él, pero se explicita.
rep("    if (script.indexOf('Get-PSDrive C') !== -1) return PS.disco;",
    "    if (script.indexOf('FileSystem') !== -1) return PS.discos;\n    if (script.indexOf('Get-PSDrive C') !== -1) return PS.disco;")

# --- Serie 276 antes del veredicto final.
rep("""  console.log('\\nSOLUCIONAR-275: ' + passed + ' OK, ' + failed + ' FAIL');""",
    """  // --- (276) Revisión en vivo: parsers ---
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

  console.log('\\nSOLUCIONAR-276: ' + passed + ' OK, ' + failed + ' FAIL');""")

open(P, 'w', encoding='utf-8').write(s)
print('OK test escritorio 2.5.26')
