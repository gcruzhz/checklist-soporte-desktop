# Parche escritorio 2.5.26: chat "Solucionar problemas" con revisión
# EN VIVO estilo Claude Code (276).
# - detect.js: revisarEnVivo(checkId, params, overrides) con una LISTA
#   FIJA de consultas de SOLO LECTURA (nunca comandos arbitrarios ni
#   terminal): metricas (CPU/RAM/disco ahora), procesosTop (top 5 por
#   % CPU), procesoDetalle (un proceso por nombre simple, validado),
#   servicios (Spooler, Audiosrv, WinDefend, wuauserv, Dhcp, Dnscache),
#   red (reusa el diagnóstico de internet), disco (espacio por unidad),
#   eventosError (últimos errores del registro del sistema),
#   colaImpresion (reusa el diagnóstico de impresora), inicio (reusa
#   inicioLento). Cada una devuelve { ok, check, datos, texto } con un
#   resumen en una línea. Un id fuera de la lista se rechaza sin
#   ejecutar nada. En Linux: métricas, procesos, disco y red usan
#   systeminformation; servicios/eventosError solo Windows.
# - main.js/preload.js: canal IPC desktop-revisar-en-vivo y
#   window.Desktop.revisarEnVivo.
# - package.json: version 2.5.26.
# Uso: python3 scripts/patch_20276_desktop.py (corre desde scripts/)
import os

BASE = '/home/hatch/workspace/android/checklist-desktop'
DET = os.path.join(BASE, 'detect.js')
MAIN = os.path.join(BASE, 'main.js')
PRE = os.path.join(BASE, 'preload.js')
PKG = os.path.join(BASE, 'package.json')
det = open(DET, encoding='utf-8').read()
main = open(MAIN, encoding='utf-8').read()
pre = open(PRE, encoding='utf-8').read()
pkg = open(PKG, encoding='utf-8').read()


def repd(old, new, n=1):
    global det
    c = det.count(old)
    assert c == n, 'DETECT NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    det = det.replace(old, new)


def repm(old, new, n=1):
    global main
    c = main.count(old)
    assert c == n, 'MAIN NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    main = main.replace(old, new)


def repp(old, new, n=1):
    global pre
    c = pre.count(old)
    assert c == n, 'PRELOAD NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    pre = pre.replace(old, new)


def repk(old, new, n=1):
    global pkg
    c = pkg.count(old)
    assert c == n, 'PKG NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    pkg = pkg.replace(old, new)


# --- 1. Constantes PS nuevas para las revisiones en vivo (tras PS_SOL_VIDEO).
repd(r'''const PS_SOL_VIDEO = `Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)" }; $mon = Get-CimInstance Win32_DesktopMonitor -ErrorAction SilentlyContinue; "MONITOR|$($mon.Count)"`;''',
     r'''const PS_SOL_VIDEO = `Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)" }; $mon = Get-CimInstance Win32_DesktopMonitor -ErrorAction SilentlyContinue; "MONITOR|$($mon.Count)"`;
// Solucionar problemas (276): revisiones en vivo de SOLO LECTURA.
// Procesos top por % de CPU (Win32_PerfFormattedData; los duplicados
// vienen como "chrome#2"), servicios clave, últimos errores del
// registro del sistema y espacio por unidad. Nada de esto escribe,
// borra ni cambia nada: solo lee el estado actual de la PC.
const PS_SOL_PROC_TOP = `Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' } | Sort-Object PercentProcessorTime -Descending | Select-Object -First 5 | ForEach-Object { "$($_.Name)|$($_.PercentProcessorTime)|$([math]::Round($_.WorkingSet/1MB))" }`;
const PS_SOL_SERVICIOS = `Get-Service Spooler,Audiosrv,WinDefend,wuauserv,Dhcp,Dnscache -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)|$($_.DisplayName)" }`;
const PS_SOL_EVENTOS_ERROR = `Get-WinEvent -FilterHashtable @{LogName='System'; Level=2} -MaxEvents 8 -ErrorAction SilentlyContinue | ForEach-Object { "$($_.TimeCreated.ToString('yyyy-MM-dd HH:mm'))|$($_.ProviderName)|$($_.Id)" }`;
const PS_SOL_DISCOS = `Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Used)|$($_.Free)" }`;''')

# --- 2. Constructor del detalle de un proceso (tras buildSolAccesosScript).
repd(r'''function buildSolAccesosScript(nombre) {
  const n = psEscape(nombre);
  return "$sh = New-Object -ComObject WScript.Shell; Get-ChildItem \"$env:USERPROFILE\\Desktop\\*.lnk\" -ErrorAction SilentlyContinue | Where-Object { $_.Name -like '*" + n + "*' } | ForEach-Object { $t = $sh.CreateShortcut($_.FullName).TargetPath; \"$($_.Name)|$t|$(Test-Path $t)\" }";
}''',
     r'''function buildSolAccesosScript(nombre) {
  const n = psEscape(nombre);
  return "$sh = New-Object -ComObject WScript.Shell; Get-ChildItem \"$env:USERPROFILE\\Desktop\\*.lnk\" -ErrorAction SilentlyContinue | Where-Object { $_.Name -like '*" + n + "*' } | ForEach-Object { $t = $sh.CreateShortcut($_.FullName).TargetPath; \"$($_.Name)|$t|$(Test-Path $t)\" }";
}

// Detalle de un proceso por nombre (solo lectura): "Nombre|PID|
// cpuSeg|memMB|inicio". El nombre va escapado con psEscape; el chat
// además solo pide procesos que la app ya haya listado.
function buildSolProcesoDetalleScript(nombre) {
  const n = psEscape(nombre);
  return "$p = Get-Process -Name '" + n + "' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($p) { \"$($p.ProcessName)|$($p.Id)|$([math]::Round($p.CPU,1))|$([math]::Round($p.WorkingSet/1MB))|$($p.StartTime.ToString('yyyy-MM-dd HH:mm'))\" }";
}''')

# --- 3. Parsers nuevos (tras parseSolVideo).
repd(r'''// Líneas "Nombre|Status" de Win32_VideoController + "MONITOR|n".
function parseSolVideo(output) {
  const video = [];
  let monitores = 0;
  splitLines(output).forEach((line) => {
    const parts = line.split('|').map((p) => p.trim());
    if (parts[0] === 'MONITOR') { monitores = Number(parts[1]) || 0; return; }
    if (parts[0]) video.push({ nombre: parts[0], estado: parts[1] || '' });
  });
  return { video, monitores };
}''',
     r'''// Líneas "Nombre|Status" de Win32_VideoController + "MONITOR|n".
function parseSolVideo(output) {
  const video = [];
  let monitores = 0;
  splitLines(output).forEach((line) => {
    const parts = line.split('|').map((p) => p.trim());
    if (parts[0] === 'MONITOR') { monitores = Number(parts[1]) || 0; return; }
    if (parts[0]) video.push({ nombre: parts[0], estado: parts[1] || '' });
  });
  return { video, monitores };
}

// (276) Parsers de las revisiones en vivo.
// Líneas "Nombre|cpuPct|memMB" de procesos top. Los nombres duplicados
// vienen como "chrome#2": se quita el sufijo #n.
function parseSolProcesosTop(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    const nombre = (parts[0] || '').replace(/#\d+$/, '');
    return { nombre, cpuPct: Number(parts[1]) || 0, memMB: Math.round(Number(parts[2]) || 0) };
  }).filter((x) => x.nombre);
}

// "Nombre|PID|cpuSeg|memMB|inicio" de Get-Process (un proceso). null si
// ya no está corriendo.
function parseSolProcesoDetalle(output) {
  const line = splitLines(output)[0] || '';
  if (!line) return null;
  const parts = line.split('|').map((p) => p.trim());
  if (!parts[0]) return null;
  return { nombre: parts[0], pid: Number(parts[1]) || 0, cpuSeg: Number(parts[2]) || 0, memMB: Math.round(Number(parts[3]) || 0), iniciado: parts[4] || '' };
}

// Líneas "Nombre|Status|DisplayName" de Get-Service.
function parseSolServicios(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { nombre: parts[0] || '', estado: parts[1] || '', display: parts[2] || '' };
  }).filter((x) => x.nombre);
}

// Líneas "yyyy-MM-dd HH:mm|Origen|Id" de eventos de error del sistema.
function parseSolEventosError(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { fecha: parts[0] || '', origen: parts[1] || '', id: parts[2] || '' };
  }).filter((x) => x.fecha);
}

// Líneas "Letra|UsadoBytes|LibreBytes" de Get-PSDrive.
function parseSolDiscos(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    const usado = Number(parts[1]) || 0, libre = Number(parts[2]) || 0;
    return { letra: parts[0] || '', usadoGB: Math.round(usado / 1e9), libreGB: Math.round(libre / 1e9), totalGB: Math.round((usado + libre) / 1e9) };
  }).filter((x) => x.letra);
}''')

# --- 4. revisarEnVivo + textos, antes de "Arreglos de Solucionar problemas".
repd(r'''// Arreglos de Solucionar problemas. Devuelve { ok, mensaje, detalle? }''',
     r'''// Revisiones en vivo de SOLO LECTURA (276). Lista fija: la IA del chat
// solo puede pedir una de estas; cualquier otra cosa se rechaza sin
// ejecutarse. Ninguna escribe, borra ni cambia nada: solo lee el estado
// actual de la PC. Devuelve { ok, check, datos, texto } o
// { ok: false, error }. `texto` es el resumen en una línea que el chat
// muestra y mete en el prompt de la IA.
const SOL_LIVE_IDS = ['metricas', 'procesosTop', 'procesoDetalle', 'servicios', 'red', 'disco', 'eventosError', 'colaImpresion', 'inicio'];
const SOL_LIVE_SERVICIOS = ['Spooler', 'Audiosrv', 'WinDefend', 'wuauserv', 'Dhcp', 'Dnscache'];
// Parámetro de procesoDetalle: solo nombres simples (nada de comandos
// ni rutas). La IA además solo puede pedir un proceso que la app ya
// haya listado en procesosTop (eso lo valida el chat, no aquí).
function solVivoParamProcesoValido(param) {
  const p = String(param || '').trim();
  return p.length > 0 && p.length <= 40 && /^[A-Za-z0-9 ._\-()#]+$/.test(p);
}
function solVivoTextoMetricas(d) {
  const partes = [];
  if (Number.isFinite(Number(d.cpuPct))) partes.push('CPU al ' + Math.round(Number(d.cpuPct)) + '%');
  if (Number.isFinite(Number(d.ramPct))) partes.push('RAM al ' + Math.round(Number(d.ramPct)) + '%');
  if (Number.isFinite(Number(d.discoLibreGB))) partes.push('disco libre ' + d.discoLibreGB + ' GB');
  return partes.length ? 'Ahora mismo: ' + partes.join(', ') + '.' : 'No se pudo medir nada ahora mismo.';
}
function solVivoTextoProcesosTop(list) {
  if (!list || !list.length) return 'No hay procesos consumiendo CPU ahora mismo.';
  const t = list[0];
  return 'El proceso que más CPU usa es ' + t.nombre + ' (' + t.cpuPct + '%)' + (list.length > 1 ? '; le siguen ' + list.slice(1, 3).map((p) => p.nombre + ' (' + p.cpuPct + '%)').join(', ') + '.' : '.');
}
function solVivoTextoServicios(list) {
  if (!list || !list.length) return 'No se pudo leer el estado de los servicios.';
  const parados = list.filter((s) => /stopped/i.test(String(s.estado || '')));
  if (!parados.length) return 'Servicios clave corriendo: ' + list.map((s) => s.nombre).join(', ') + '.';
  return 'Servicios detenidos: ' + parados.map((s) => s.nombre).join(', ') + '.';
}
function solVivoTextoRed(d) {
  const adaps = Array.isArray(d.adaptadores) ? d.adaptadores : [];
  const activos = adaps.filter((a) => a && a.conectado);
  if (!activos.length) return 'Sin adaptador de red conectado ahora mismo.';
  let t = 'Adaptador conectado: ' + activos.map((a) => a.nombre).join(', ') + '.';
  if (d.pingInternet === true) t += ' Llega a internet.';
  else if (d.pingInternet === false) t += ' No llega a internet.';
  if (d.dnsOk === false) t += ' El DNS no resuelve.';
  return t;
}
function solVivoTextoDiscos(list) {
  if (!list || !list.length) return 'No se pudo leer el espacio en disco.';
  return list.map((x) => 'Disco ' + x.letra + ': ' + x.libreGB + ' GB libres de ' + x.totalGB + ' GB').join('; ') + '.';
}
function solVivoTextoEventos(list) {
  if (!list || !list.length) return 'Sin errores recientes en el registro del sistema.';
  return 'Errores recientes (' + list.length + '): ' + list.slice(0, 3).map((e) => e.fecha + ' ' + e.origen + ' (id ' + e.id + ')').join('; ') + '.';
}
function solVivoTextoCola(d) {
  const imps = Array.isArray(d.impresoras) ? d.impresoras : [];
  if (!imps.length) return 'No hay impresoras instaladas.';
  let t = 'Cola de impresión: ' + (d.colaCorriendo === false ? 'detenida' : 'corriendo') + '.';
  if (Number(d.trabajosAtorados) > 0) t += ' ' + d.trabajosAtorados + ' trabajo(s) atorado(s).';
  return t;
}
function solVivoTextoInicio(d) {
  const inicio = Array.isArray(d.inicio) ? d.inicio : [];
  const hab = inicio.filter((x) => x && x.habilitado !== false);
  return hab.length + ' programa(s) se inician con Windows' + (hab.length ? ': ' + hab.slice(0, 5).map((x) => x.nombre).join(', ') + '.' : '.');
}
async function revisarEnVivo(checkId, params, overrides) {
  params = params || {};
  overrides = overrides || {};
  const platform = overrides.platform || process.platform;
  const isWin = platform === 'win32';
  const runPs = overrides.runPs || runPowerShell;
  const id = String(checkId || '');
  // La lista es fija y cerrada: cualquier id fuera de ella se rechaza
  // sin ejecutar nada. Aquí nunca llega un comando arbitrario.
  if (SOL_LIVE_IDS.indexOf(id) === -1) return { ok: false, error: 'Revisión no permitida.' };
  try {
    if (id === 'metricas') {
      const r = await diagnosticarProblemas('lenta', {}, overrides);
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'No se pudo medir.' };
      return { ok: true, check: id, datos: r.datos, texto: solVivoTextoMetricas(r.datos) };
    }
    if (id === 'red') {
      const r = await diagnosticarProblemas('internet', {}, overrides);
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'No se pudo revisar la red.' };
      return { ok: true, check: id, datos: r.datos, texto: solVivoTextoRed(r.datos) };
    }
    if (id === 'colaImpresion') {
      const r = await diagnosticarProblemas('impresora', {}, overrides);
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'No se pudo revisar la cola.' };
      return { ok: true, check: id, datos: r.datos, texto: solVivoTextoCola(r.datos) };
    }
    if (id === 'inicio') {
      const r = await diagnosticarProblemas('inicioLento', {}, overrides);
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'No se pudo revisar el inicio.' };
      return { ok: true, check: id, datos: r.datos, texto: solVivoTextoInicio(r.datos) };
    }
    if (id === 'procesosTop') {
      if (isWin) {
        const out = await withTimeout(runPs(PS_SOL_PROC_TOP), CHECK_TIMEOUT_MS).catch(() => '');
        const list = parseSolProcesosTop(out);
        return { ok: true, check: id, datos: { procesos: list }, texto: solVivoTextoProcesosTop(list) };
      }
      const procs = await safe(() => si.processes(), {});
      const all = Array.isArray(procs && procs.list) ? procs.list : [];
      const list = all.map((p) => ({ nombre: String(p.name || ''), cpuPct: Math.round(Number(p.cpu) || 0), memMB: Math.round((Number(p.memRss) || 0) / 1024) })).filter((p) => p.nombre).sort((a, b) => b.cpuPct - a.cpuPct).slice(0, 5);
      return { ok: true, check: id, datos: { procesos: list }, texto: solVivoTextoProcesosTop(list) };
    }
    if (id === 'procesoDetalle') {
      const nombre = String(params.param || params.proceso || '').trim();
      if (!solVivoParamProcesoValido(nombre)) return { ok: false, error: 'Nombre de proceso no válido.' };
      if (isWin) {
        const out = await withTimeout(runPs(buildSolProcesoDetalleScript(nombre)), CHECK_TIMEOUT_MS).catch(() => '');
        const det = parseSolProcesoDetalle(out);
        if (!det) return { ok: true, check: id, datos: { nombre, corriendo: false }, texto: 'El proceso ' + nombre + ' ya no está corriendo.' };
        det.corriendo = true;
        return { ok: true, check: id, datos: det, texto: det.nombre + ' (PID ' + det.pid + '): ' + det.memMB + ' MB de memoria, ' + det.cpuSeg + ' s de CPU, iniciado ' + (det.iniciado || 'sin fecha') + '.' };
      }
      const procs = await safe(() => si.processes(), {});
      const all = Array.isArray(procs && procs.list) ? procs.list : [];
      const found = all.find((p) => String(p.name || '').toLowerCase() === nombre.toLowerCase());
      if (!found) return { ok: true, check: id, datos: { nombre, corriendo: false }, texto: 'El proceso ' + nombre + ' ya no está corriendo.' };
      const det = { nombre: String(found.name || ''), pid: Number(found.pid) || 0, cpuPct: Math.round(Number(found.pcpu) || 0), memMB: Math.round((Number(found.memRss) || 0) / 1024), iniciado: String(found.started || ''), corriendo: true };
      return { ok: true, check: id, datos: det, texto: det.nombre + ' (PID ' + det.pid + '): ' + det.memMB + ' MB de memoria, ' + det.cpuPct + '% de CPU.' };
    }
    if (id === 'servicios') {
      if (!isWin) return { ok: false, error: 'La revisión de servicios solo funciona en Windows.' };
      const out = await withTimeout(runPs(PS_SOL_SERVICIOS), CHECK_TIMEOUT_MS).catch(() => '');
      const list = parseSolServicios(out);
      return { ok: true, check: id, datos: { servicios: list }, texto: solVivoTextoServicios(list) };
    }
    if (id === 'disco') {
      if (isWin) {
        const out = await withTimeout(runPs(PS_SOL_DISCOS), CHECK_TIMEOUT_MS).catch(() => '');
        const list = parseSolDiscos(out);
        return { ok: true, check: id, datos: { discos: list }, texto: solVivoTextoDiscos(list) };
      }
      const fsSize = await safe(() => si.fsSize(), []);
      const list = (Array.isArray(fsSize) ? fsSize : []).map((f) => ({ letra: String(f.mount || ''), usadoGB: Math.round((Number(f.used) || 0) / 1e9), libreGB: Math.round(((Number(f.size) || 0) - (Number(f.used) || 0)) / 1e9), totalGB: Math.round((Number(f.size) || 0) / 1e9) })).filter((x) => x.letra);
      return { ok: true, check: id, datos: { discos: list }, texto: solVivoTextoDiscos(list) };
    }
    if (id === 'eventosError') {
      if (!isWin) return { ok: false, error: 'La revisión de errores recientes solo funciona en Windows.' };
      const out = await withTimeout(runPs(PS_SOL_EVENTOS_ERROR), CHECK_TIMEOUT_MS).catch(() => '');
      const list = parseSolEventosError(out);
      return { ok: true, check: id, datos: { eventos: list }, texto: solVivoTextoEventos(list) };
    }
    return { ok: false, error: 'Revisión no permitida.' };
  } catch (e) {
    return { ok: false, error: 'No se pudo completar la revisión.' };
  }
}

// Arreglos de Solucionar problemas. Devuelve { ok, mensaje, detalle? }''')

# --- 5. Exports nuevos.
repd(r'''  parseSolVideo,
  buildRenovarIpScript,''',
     r'''  parseSolVideo,
  parseSolProcesosTop,
  parseSolProcesoDetalle,
  parseSolServicios,
  parseSolEventosError,
  parseSolDiscos,
  buildSolProcesoDetalleScript,
  solVivoParamProcesoValido,
  revisarEnVivo,
  SOL_LIVE_IDS,
  buildRenovarIpScript,''')

# --- 6. main.js: importar revisarEnVivo y registrar el IPC.
repm(r'''const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones, diagnosticarProblemas, solucionarProblemas } = require('./detect');''',
     r'''const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones, diagnosticarProblemas, solucionarProblemas, revisarEnVivo } = require('./detect');''')
repm(r'''ipcMain.handle('desktop-diagnosticar-problemas', async (event, area, params) => diagnosticarProblemas(area, params, {}));''',
     r'''ipcMain.handle('desktop-diagnosticar-problemas', async (event, area, params) => diagnosticarProblemas(area, params, {}));
ipcMain.handle('desktop-revisar-en-vivo', async (event, checkId, params) => revisarEnVivo(checkId, params, {}));''')

# --- 7. preload.js: exponer window.Desktop.revisarEnVivo.
repp(r'''  diagnosticarProblemas: (area, params) => ipcRenderer.invoke('desktop-diagnosticar-problemas', area, params || {}),''',
     r'''  diagnosticarProblemas: (area, params) => ipcRenderer.invoke('desktop-diagnosticar-problemas', area, params || {}),
  // Solucionar problemas (276): revisiones en vivo de solo lectura.
  // La lista fija de revisiones permitidas vive en detect.js; aquí
  // solo viaja el id de la revisión y su parámetro.
  revisarEnVivo: (checkId, params) => ipcRenderer.invoke('desktop-revisar-en-vivo', checkId, params || {}),''')

# --- 8. package.json: 2.5.25 -> 2.5.26.
repk(r'''"version": "2.5.25",''', r'''"version": "2.5.26",''')

open(DET, 'w', encoding='utf-8').write(det)
open(MAIN, 'w', encoding='utf-8').write(main)
open(PRE, 'w', encoding='utf-8').write(pre)
open(PKG, 'w', encoding='utf-8').write(pkg)
print('OK parche escritorio 2.5.26')
