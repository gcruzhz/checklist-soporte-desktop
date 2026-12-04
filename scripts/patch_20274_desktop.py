# Parche escritorio 2.5.24: "Solucionar problemas" como chat (274).
# - detect.js: diagnosticarProblemas(area, params, overrides) y
#   solucionarProblemas(area, accion, params, overrides) + parsers y
#   constructores de scripts PS (todo exportado para pruebas).
#   Lenta: CPU/RAM/disco/inicio/temporales (en Linux, systeminformation
#   + /tmp). Impresora: cola Spooler, impresoras, trabajos atorados.
#   Programa: instalado (desinstalación), proceso atorado, acceso
#   directo del Escritorio y ruta de instalación.
#   Arreglos seguros: limpiar temporales (%TEMP% solo), desactivar
#   inicio (HKCU; HKLM solo avisa con pasos manuales), vaciar papelera,
#   reiniciar cola (UAC si hace falta), poner predeterminada, limpiar
#   trabajos atorados (UAC), página de prueba, cerrar proceso. Nunca
#   archivos del usuario; abrirUbicacion va por shell.openPath en main.
# - main.js: IPC desktop-diagnosticar-problemas,
#   desktop-solucionar-problemas y desktop-abrir-ubicacion (con
#   comprobación de que la ruta existe).
# - preload.js: expone los tres métodos como window.Desktop.*.
# - package.json: versión 2.5.24.
# Uso: python3 scripts/patch_20274_desktop.py (corre desde scripts/)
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


SOL_JS = r'''
// --- Solucionar problemas (274): chat de ayuda para la PC ---
// Diagnóstico y arreglos seguros en Windows, con respaldo
// multiplataforma en Linux/Mac para la revisión de PC lenta
// (systeminformation + tamaño de /tmp; útil en el humo).
// Todo con overrides para pruebas, igual que detectChecks().
// Seguridad: solo se tocan temporales de Windows (%TEMP%), la
// papelera, la cola de impresión y procesos del usuario; nunca
// archivos del usuario. Lo que necesita administrador (reiniciar la
// cola, limpiar trabajos atorados) usa UAC con .ps1 temporal que se
// borra, como el cambio de contraseña (257) y WUA (258). La
// confirmación la pide el chat antes de llamar aquí.
const PS_SOL_CPU = `Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | ForEach-Object { $_.LoadPercentage }`;
const PS_SOL_RAM = `$o = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue; if ($o) { "$($o.TotalVisibleMemorySize)|$($o.FreePhysicalMemory)" }`;
const PS_SOL_DISCO = `Get-PSDrive C -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Used)|$($_.Free)" }`;
const PS_SOL_INICIO = `Get-CimInstance Win32_StartupCommand -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Command)|$($_.Location)|$($_.User)" }`;
const PS_SOL_TEMP = `$t = (Get-ChildItem $env:TEMP -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum; "$t"`;
const PS_SOL_COLA = `Get-Service Spooler -ErrorAction SilentlyContinue | ForEach-Object { $_.Status }`;
const PS_SOL_IMPRESORAS = `Get-Printer -ErrorAction SilentlyContinue | ForEach-Object { $j = (Get-PrintJob -PrinterName $_.Name -ErrorAction SilentlyContinue).Count; "$($_.Name)|$($_.Default)|$($_.PrinterStatus)|$j" }`;
// Desinstalación con ubicación: "DisplayName|DisplayVersion|InstallLocation".
const PS_SOL_PROGRAMAS = `Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object { "$($_.DisplayName)|$($_.DisplayVersion)|$($_.InstallLocation)" }`;

// Parsers (exportados para pruebas con salidas simuladas).
function parseSolCpu(output) {
  const m = String(output || '').match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

// "TotalVisibleMemorySizeKB|FreePhysicalMemoryKB" -> { totalGB, libreGB, usadoPct }.
function parseSolRam(output) {
  const m = String(output || '').match(/(\d+)\s*\|\s*(\d+)/);
  if (!m) return null;
  const totalKB = Number(m[1]), freeKB = Number(m[2]);
  if (!totalKB) return null;
  return { totalGB: Math.round(totalKB / 1048576), libreGB: Math.round(freeKB / 1048576), usadoPct: Math.round((1 - freeKB / totalKB) * 100) };
}

// "UsedBytes|FreeBytes" del disco C: -> { totalGB, libreGB } (decimal, como el disco del detector).
function parseSolDisco(output) {
  const m = String(output || '').match(/(\d+)\s*\|\s*(\d+)/);
  if (!m) return null;
  const used = Number(m[1]), free = Number(m[2]);
  if (!used && !free) return null;
  return { totalGB: Math.round((used + free) / 1e9), libreGB: Math.round(free / 1e9) };
}

// Líneas "Nombre|Comando|Ubicacion|Usuario" de Win32_StartupCommand.
// Win32_StartupCommand no dice si está deshabilitado: todo lo que
// lista se inicia con Windows (habilitado: true).
function parseSolInicio(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { nombre: parts[0] || '', comando: parts[1] || '', ubicacion: parts[2] || '', usuario: parts[3] || '', habilitado: true };
  }).filter((x) => x.nombre);
}

// Bytes totales de %TEMP% -> MB (null si no hay número).
function parseSolTempMB(output) {
  const m = String(output || '').match(/(\d+)/);
  if (!m) return null;
  return Math.round(Number(m[1]) / 1048576);
}

// 'Running' -> true, 'Stopped' -> false, cualquier otra cosa -> null.
function parseSolCola(output) {
  const s = String(output || '').trim().toLowerCase();
  if (s.indexOf('running') !== -1) return true;
  if (s.indexOf('stopped') !== -1) return false;
  return null;
}

// Líneas "Nombre|Default(True/False)|Estado|Trabajos" de Get-Printer.
function parseSolImpresoras(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { nombre: parts[0] || '', predeterminada: /^true$/i.test(parts[1] || ''), estado: parts[2] || '', trabajos: Number(parts[3]) || 0 };
  }).filter((p) => p.nombre);
}

// Líneas "DisplayName|DisplayVersion|InstallLocation".
function parseSolProgramas(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { name: parts[0] || '', version: parts[1] || '', installLocation: parts[2] || '' };
  }).filter((x) => x.name);
}

// ¿Es este programa el que busca el usuario? Nombres normalizados
// (sin mayúsculas ni puntuación): igualdad, uno contiene al otro sin
// espacios ('Microsoft Word' casa con 'word', 'WINWORD' casa con
// 'word') o un token significativo compartido ('WINWORD' casa con
// 'Microsoft Word' por 'word'). Los tokens genéricos (microsoft,
// windows, google, adobe) no cuentan solos: 'Microsoft Word' NO casa
// con 'Microsoft Excel'.
const SOL_GENERIC_WORDS = new Set(['microsoft', 'windows', 'google', 'adobe', 'the', 'app']);
function programTokens(name) {
  return normalizeName(name).split(' ').filter((t) => t.length >= 3 && !SOL_GENERIC_WORDS.has(t));
}
function matchProgramName(a, b) {
  const na = normalizeName(a), nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const na2 = na.replace(/\s+/g, ''), nb2 = nb.replace(/\s+/g, '');
  if (na2 === nb2 || na2.indexOf(nb2) !== -1 || nb2.indexOf(na2) !== -1) return true;
  const ta = programTokens(a), tb = programTokens(b);
  return ta.some((t) => nb2.indexOf(t) !== -1) || tb.some((t) => na2.indexOf(t) !== -1);
}

// Proceso atorado: el primer proceso que casa con el programa
// buscado (matchProgramName: 'WINWORD' es el proceso de Word).
// '' si no hay ninguno.
function parseSolProcesoAtorado(processNames, programa) {
  if (!String(programa || '').trim()) return '';
  for (const p of (processNames || [])) {
    if (matchProgramName(p, programa)) return String(p);
  }
  return '';
}

// Accesos directos del Escritorio que nombran al programa:
// "Nombre.lnk|Destino|True/False" (el destino existe o no).
function parseSolAccesos(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { nombre: parts[0] || '', destino: parts[1] || '', destinoExiste: parts[2] === 'True' };
  }).filter((x) => x.nombre);
}

// Accesos .lnk del Escritorio cuyo nombre contiene el programa, con
// su destino resuelto (WScript.Shell) y si el destino existe.
function buildSolAccesosScript(nombre) {
  const n = psEscape(nombre);
  return "$sh = New-Object -ComObject WScript.Shell; Get-ChildItem \"$env:USERPROFILE\\Desktop\\*.lnk\" -ErrorAction SilentlyContinue | Where-Object { $_.Name -like '*" + n + "*' } | ForEach-Object { $t = $sh.CreateShortcut($_.FullName).TargetPath; \"$($_.Name)|$t|$(Test-Path $t)\" }";
}

// Limpieza de temporales: SOLO %TEMP% del usuario, con recuento.
// 'SOL-TEMP-OK:<archivos>|<bytes>' o 'SOL-TEMP-FAIL'. Los archivos en
// uso se saltan (catch por archivo) sin romper la limpieza.
function buildLimpiarTempScript() {
  return "try { $n = 0; $b = 0; Get-ChildItem $env:TEMP -Recurse -Force -ErrorAction SilentlyContinue | ForEach-Object { try { $s = $_.Length; Remove-Item $_.FullName -Recurse -Force -ErrorAction Stop; $n++; $b += $s } catch {} }; 'SOL-TEMP-OK:' + $n + '|' + $b } catch { 'SOL-TEMP-FAIL' }";
}
function parseLimpiarTempOutput(out) {
  const m = /SOL-TEMP-OK:(\d+)\|(\d+)/.exec(String(out || ''));
  if (!m) return { ok: false };
  return { ok: true, borrados: parseInt(m[1], 10), bytes: parseInt(m[2], 10) };
}

// Desactivar inicio: borra el valor Run de HKCU cuyo nombre o valor
// menciona el programa. Si solo está en HKLM (sistema) no se toca:
// se avisa para hacerlo a mano con administrador.
function buildDesactivarInicioScript(nombre) {
  const n = psEscape(nombre);
  return "try { $v = Get-ItemProperty 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue; $hit = $null; foreach ($p in $v.PSObject.Properties) { if ($p.Name -like '*" + n + "*' -or $p.Value -like '*" + n + "*') { $hit = $p.Name; break } }; if ($hit) { Remove-ItemProperty 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run' -Name $hit -ErrorAction Stop; 'SOL-INICIO-OK:' + $hit } else { $lm = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue; $h2 = $null; foreach ($p in $lm.PSObject.Properties) { if ($p.Name -like '*" + n + "*' -or $p.Value -like '*" + n + "*') { $h2 = $p.Name; break } }; if ($h2) { 'SOL-INICIO-HKLM:' + $h2 } else { 'SOL-INICIO-NO' } } } catch { 'SOL-INICIO-FAIL' }";
}
function parseDesactivarInicioOutput(out) {
  const s = String(out || '');
  let m = /SOL-INICIO-OK:(.+)/.exec(s);
  if (m) return { ok: true, nombre: m[1].trim() };
  m = /SOL-INICIO-HKLM:(.+)/.exec(s);
  if (m) return { ok: false, soloHklm: true, nombre: m[1].trim() };
  if (s.indexOf('SOL-INICIO-NO') !== -1) return { ok: false, noEncontrado: true };
  return { ok: false };
}

function buildVaciarPapeleraScript() {
  return "try { Clear-RecycleBin -Force -ErrorAction Stop; 'SOL-PAPELERA-OK' } catch { 'SOL-PAPELERA-FAIL' }";
}
function buildReiniciarColaScript() {
  return "try { Restart-Service Spooler -Force -ErrorAction Stop; 'SOL-COLA-OK' } catch { 'SOL-COLA-FAIL' }";
}
// WQL: el nombre va entre comillas simples; las comillas simples del
// nombre se quitan (los nombres de impresora no las usan en la práctica).
function buildPonerPredeterminadaScript(nombre) {
  const n = String(nombre).replace(/'/g, '');
  return "try { $p = Get-CimInstance Win32_Printer -Filter \"Name='" + n + "'\" -ErrorAction SilentlyContinue; if ($p) { $r = $p | Invoke-CimMethod -MethodName SetDefaultPrinter; if ($r.ReturnValue -eq 0) { 'SOL-PRED-OK' } else { 'SOL-PRED-FAIL' } } else { 'SOL-PRED-NO' } } catch { 'SOL-PRED-FAIL' }";
}
function buildLimpiarTrabajosScript() {
  return "try { Stop-Service Spooler -Force -ErrorAction Stop; Get-ChildItem 'C:\\Windows\\System32\\spool\\PRINTERS\\*' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue; Start-Service Spooler -ErrorAction Stop; 'SOL-TRABAJOS-OK' } catch { 'SOL-TRABAJOS-FAIL' }";
}
function buildPaginaPruebaScript(nombre) {
  const n = String(nombre).replace(/'/g, '');
  return "try { $p = Get-CimInstance Win32_Printer -Filter \"Name='" + n + "'\" -ErrorAction SilentlyContinue; if ($p) { $r = $p | Invoke-CimMethod -MethodName PrintTestPage; if ($r.ReturnValue -eq 0) { 'SOL-PRUEBA-OK' } else { 'SOL-PRUEBA-FAIL' } } else { 'SOL-PRUEBA-NO' } } catch { 'SOL-PRUEBA-FAIL' }";
}
function buildCerrarProcesoScript(nombre) {
  const n = psEscape(nombre);
  return "try { $p = Get-Process -Name '" + n + "' -ErrorAction SilentlyContinue; if (-not $p) { 'SOL-PROCESO-NO' } else { Stop-Process -Name '" + n + "' -Force -ErrorAction Stop; 'SOL-PROCESO-OK' } } catch { 'SOL-PROCESO-FAIL' }";
}
function parseSolOk(out, token) { return String(out || '').indexOf(token) !== -1; }

// Tamaño en MB de un directorio (recursivo, con tope de archivos para
// no colgarse en /tmp grandes). Solo se usa en Linux/Mac.
function dirSizeMB(dir, maxFiles) {
  let total = 0, count = 0;
  const limit = maxFiles || 20000;
  const walk = (d) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      if (count >= limit) return;
      const p = path.join(d, e.name);
      try {
        if (e.isDirectory()) walk(p);
        else if (e.isFile()) { total += fs.statSync(p).size; count++; }
      } catch (e2) { /* ignorar */ }
    }
  };
  walk(dir);
  return Math.round(total / 1048576);
}

// Diagnóstico de Solucionar problemas. Devuelve { ok, datos } o
// { ok: false, error }. datos por área:
// lenta: { cpuPct, ramPct, discoLibreGB, discoTotalGB, inicio: [{ nombre, habilitado }], tempMB }
// impresora: { colaCorriendo, impresoras: [{ nombre, predeterminada, estado, trabajos }], trabajosAtorados }
// programa: { nombre, instalado, ruta, existeRuta, procesoAtorado, procesoNombre, accesoDirectoExiste, accesoDirectoDestinoExiste, accesoDirectoDestino }
// Los valores que no se pudieron medir van null/undefined: el chat
// solo dice lo que se midió, nunca inventa.
async function diagnosticarProblemas(area, params, overrides) {
  params = params || {};
  overrides = overrides || {};
  const platform = overrides.platform || process.platform;
  const isWin = platform === 'win32';
  const runPs = overrides.runPs || runPowerShell;
  try {
    if (area === 'lenta') {
      if (isWin) {
        const results = await Promise.all([
          withTimeout(runPs(PS_SOL_CPU), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_RAM), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_DISCO), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_INICIO), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_TEMP), CHECK_TIMEOUT_MS).catch(() => ''),
        ]);
        const ram = parseSolRam(results[1]);
        const disco = parseSolDisco(results[2]);
        return { ok: true, datos: {
          cpuPct: parseSolCpu(results[0]),
          ramPct: ram ? ram.usadoPct : null,
          discoLibreGB: disco ? disco.libreGB : null,
          discoTotalGB: disco ? disco.totalGB : null,
          inicio: parseSolInicio(results[3]),
          tempMB: parseSolTempMB(results[4]),
        } };
      }
      const load = await safe(() => si.currentLoad(), {});
      const mem = await safe(() => si.mem(), {});
      const fsSize = await safe(() => si.fsSize(), []);
      const main = Array.isArray(fsSize) && fsSize.length ? fsSize[0] : {};
      const totalB = Number(main.size) || 0, usedB = Number(main.used) || 0;
      return { ok: true, datos: {
        cpuPct: Number(load.currentLoad) || 0,
        ramPct: mem && mem.total ? Math.round((1 - (Number(mem.available) || 0) / Number(mem.total)) * 100) : null,
        discoLibreGB: totalB ? Math.round((totalB - usedB) / 1e9) : null,
        discoTotalGB: totalB ? Math.round(totalB / 1e9) : null,
        inicio: [],
        tempMB: dirSizeMB(os.tmpdir()),
        nota: 'En Linux no se revisan los programas de inicio.',
      } };
    }
    if (area === 'impresora') {
      if (!isWin) return { ok: false, error: 'La revisión de la impresora solo funciona en Windows.' };
      const colaOut = await withTimeout(runPs(PS_SOL_COLA), CHECK_TIMEOUT_MS).catch(() => '');
      const impOut = await withTimeout(runPs(PS_SOL_IMPRESORAS), CHECK_TIMEOUT_MS).catch(() => '');
      let impresoras = parseSolImpresoras(impOut);
      const nom = String(params.impresora || '').trim();
      if (nom) {
        const f = impresoras.filter((p) => p.nombre.toLowerCase().indexOf(nom.toLowerCase()) !== -1);
        if (f.length) impresoras = f;
      }
      return { ok: true, datos: { colaCorriendo: parseSolCola(colaOut), impresoras, trabajosAtorados: impresoras.reduce((a, p) => a + (Number(p.trabajos) || 0), 0) } };
    }
    if (area === 'programa') {
      if (!isWin) return { ok: false, error: 'La revisión de programas solo funciona en Windows.' };
      const nombre = String(params.programa || '').trim();
      if (!nombre) return { ok: false, error: 'Falta el nombre del programa.' };
      const progOut = await withTimeout(runPs(PS_SOL_PROGRAMAS), CHECK_TIMEOUT_MS).catch(() => '');
      const programas = parseSolProgramas(progOut);
      const found = programas.find((e) => matchProgramName(e.name, nombre));
      const procOut = await withTimeout(runPs(PS_PROCESSES), CHECK_TIMEOUT_MS).catch(() => '');
      const procesoNombre = parseSolProcesoAtorado(splitLines(procOut), nombre);
      const accOut = await withTimeout(runPs(buildSolAccesosScript(nombre)), CHECK_TIMEOUT_MS).catch(() => '');
      const accesos = parseSolAccesos(accOut);
      const acc = accesos[0] || null;
      let existeRuta;
      if (found && found.installLocation) {
        const exOut = await withTimeout(runPs("Test-Path '" + found.installLocation.replace(/'/g, "''") + "'"), CHECK_TIMEOUT_MS).catch(() => '');
        existeRuta = String(exOut || '').trim().toLowerCase() === 'true';
      }
      return { ok: true, datos: {
        nombre,
        instalado: !!found,
        ruta: found ? (found.installLocation || '') : '',
        existeRuta,
        procesoAtorado: !!procesoNombre,
        procesoNombre: procesoNombre || '',
        accesoDirectoExiste: !!acc,
        accesoDirectoDestinoExiste: acc ? acc.destinoExiste : undefined,
        accesoDirectoDestino: acc ? acc.destino : '',
      } };
    }
    return { ok: false, error: 'Área desconocida.' };
  } catch (e) {
    return { ok: false, error: 'No se pudo completar la revisión.' };
  }
}

// Arreglos de Solucionar problemas. Devuelve { ok, mensaje, detalle? }
// o { ok: false, error, manual? }. `params.param` es el nombre del
// programa, de la impresora o del proceso, según el arreglo. La
// confirmación ya la pidió el chat; aquí solo se ejecuta.
async function solucionarProblemas(area, accion, params, overrides) {
  params = params || {};
  overrides = overrides || {};
  const platform = overrides.platform || process.platform;
  const isWin = platform === 'win32';
  const runPs = overrides.runPs || runPowerShell;
  const runElevatedOut = overrides.runElevatedOutput || runElevatedPsFileOutput;
  const param = String(params.param || '');
  // Corre el script con UAC si la app no está elevada (mismo patrón
  // que instalarActualizaciones): devuelve su salida.
  const conAdminSiHaceFalta = async (script) => {
    let elevado = false;
    try {
      const out = await withTimeout(runPs(PS_IS_ADMIN), CHECK_TIMEOUT_MS);
      elevado = String(out || '').trim().toLowerCase().indexOf('true') !== -1;
    } catch (e) { elevado = false; }
    if (elevado) {
      const out = await withTimeout(runPs(script), CHECK_TIMEOUT_MS);
      return { output: out };
    }
    const res = await runElevatedOut(script, ELEVATED_TIMEOUT_MS);
    return { output: (res && res.output) || '' };
  };
  try {
    switch (accion) {
      case 'limpiarTemp': {
        if (!isWin) return { ok: false, error: 'La limpieza de temporales solo funciona en Windows.', manual: 'En Linux, borra los archivos de /tmp que ya no necesites.' };
        const out = await withTimeout(runPs(buildLimpiarTempScript()), CHECK_TIMEOUT_MS);
        const p = parseLimpiarTempOutput(out);
        if (!p.ok) return { ok: false, error: 'No se pudieron limpiar los temporales.' };
        const gb = p.bytes / 1073741824;
        return { ok: true, mensaje: 'Temporales borrados.', detalle: 'Se borraron ' + p.borrados + ' archivo(s) y se liberaron ' + (gb >= 1 ? gb.toFixed(1) + ' GB' : Math.round(p.bytes / 1048576) + ' MB') + '.' };
      }
      case 'desactivarInicio': {
        if (!isWin) return { ok: false, error: 'Desactivar el inicio solo funciona en Windows.' };
        if (!param) return { ok: false, error: 'Falta el nombre del programa.' };
        const out = await withTimeout(runPs(buildDesactivarInicioScript(param)), CHECK_TIMEOUT_MS);
        const p = parseDesactivarInicioOutput(out);
        if (p.ok) return { ok: true, mensaje: 'Inicio desactivado.', detalle: 'El programa "' + p.nombre + '" ya no se inicia con Windows. Se puede volver a activar cuando quieras.' };
        if (p.soloHklm) return { ok: false, error: 'Ese programa se inicia desde una clave del sistema (HKLM).', manual: 'Desactívalo en el Administrador de tareas → Inicio, o pide permiso de administrador para quitarlo del Registro (HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run).' };
        if (p.noEncontrado) return { ok: false, error: 'No encontré ese programa en el inicio de Windows.' };
        return { ok: false, error: 'No se pudo desactivar el inicio.' };
      }
      case 'vaciarPapelera': {
        if (!isWin) return { ok: false, error: 'Vaciar la papelera solo funciona en Windows.' };
        const out = await withTimeout(runPs(buildVaciarPapeleraScript()), CHECK_TIMEOUT_MS);
        if (!parseSolOk(out, 'SOL-PAPELERA-OK')) return { ok: false, error: 'No se pudo vaciar la papelera.' };
        return { ok: true, mensaje: 'Papelera vaciada.' };
      }
      case 'reiniciarCola': {
        if (!isWin) return { ok: false, error: 'Reiniciar la cola solo funciona en Windows.' };
        const r = await conAdminSiHaceFalta(buildReiniciarColaScript());
        if (!parseSolOk(r.output, 'SOL-COLA-OK')) return { ok: false, error: 'No se pudo reiniciar la cola de impresión.', manual: 'Abre services.msc, busca "Cola de impresión", clic derecho → Reiniciar.' };
        return { ok: true, mensaje: 'Cola de impresión reiniciada.' };
      }
      case 'ponerPredeterminada': {
        if (!isWin) return { ok: false, error: 'Poner la impresora predeterminada solo funciona en Windows.' };
        if (!param) return { ok: false, error: 'Falta el nombre de la impresora.' };
        const out = await withTimeout(runPs(buildPonerPredeterminadaScript(param)), CHECK_TIMEOUT_MS);
        if (!parseSolOk(out, 'SOL-PRED-OK')) return { ok: false, error: 'No se pudo poner la impresora como predeterminada.' };
        return { ok: true, mensaje: 'Impresora predeterminada: ' + param + '.' };
      }
      case 'limpiarTrabajos': {
        if (!isWin) return { ok: false, error: 'Limpiar los trabajos solo funciona en Windows.' };
        const r = await conAdminSiHaceFalta(buildLimpiarTrabajosScript());
        if (!parseSolOk(r.output, 'SOL-TRABAJOS-OK')) return { ok: false, error: 'No se pudieron limpiar los trabajos atorados.', manual: 'Detén el servicio "Cola de impresión", borra los archivos de C:\\Windows\\System32\\spool\\PRINTERS y vuelve a iniciar el servicio.' };
        return { ok: true, mensaje: 'Trabajos atorados borrados.' };
      }
      case 'paginaPrueba': {
        if (!isWin) return { ok: false, error: 'La página de prueba solo funciona en Windows.' };
        if (!param) return { ok: false, error: 'Falta el nombre de la impresora.' };
        const out = await withTimeout(runPs(buildPaginaPruebaScript(param)), CHECK_TIMEOUT_MS);
        if (!parseSolOk(out, 'SOL-PRUEBA-OK')) return { ok: false, error: 'No se pudo mandar la página de prueba.' };
        return { ok: true, mensaje: 'Página de prueba enviada a ' + param + '.' };
      }
      case 'cerrarProceso': {
        if (!isWin) return { ok: false, error: 'Cerrar el proceso solo funciona en Windows.' };
        if (!param) return { ok: false, error: 'Falta el nombre del proceso.' };
        const out = await withTimeout(runPs(buildCerrarProcesoScript(param)), CHECK_TIMEOUT_MS);
        if (parseSolOk(out, 'SOL-PROCESO-NO')) return { ok: false, error: 'El proceso ya no estaba corriendo.' };
        if (!parseSolOk(out, 'SOL-PROCESO-OK')) return { ok: false, error: 'No se pudo cerrar el proceso.', manual: 'Abre el Administrador de tareas (Ctrl + Mayús + Esc), busca el proceso y elige Finalizar tarea.' };
        return { ok: true, mensaje: 'Proceso ' + param + ' cerrado. Ya puedes volver a abrir el programa.' };
      }
      default:
        return { ok: false, error: 'Arreglo desconocido.' };
    }
  } catch (e) {
    return { ok: false, error: 'No se pudo hacer el arreglo.' };
  }
}

'''

repd("""module.exports = {""", SOL_JS + """module.exports = {""")

# --- Exports nuevos.
repd("""  expandEnvVars,""",
    """  expandEnvVars,
  parseSolCpu,
  parseSolRam,
  parseSolDisco,
  parseSolInicio,
  parseSolTempMB,
  parseSolCola,
  parseSolImpresoras,
  parseSolProgramas,
  matchProgramName,
  parseSolProcesoAtorado,
  parseSolAccesos,
  buildSolAccesosScript,
  buildLimpiarTempScript,
  parseLimpiarTempOutput,
  buildDesactivarInicioScript,
  parseDesactivarInicioOutput,
  buildVaciarPapeleraScript,
  buildReiniciarColaScript,
  buildPonerPredeterminadaScript,
  buildLimpiarTrabajosScript,
  buildPaginaPruebaScript,
  buildCerrarProcesoScript,
  parseSolOk,
  dirSizeMB,
  diagnosticarProblemas,
  solucionarProblemas,""")

# --- main.js: require + IPC.
repm("""const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones } = require('./detect');""",
    """const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones, diagnosticarProblemas, solucionarProblemas } = require('./detect');""")
repm("""ipcMain.handle('desktop-open-external', async (event, url) => {""",
    """// Solucionar problemas (274): diagnóstico y arreglos del chat. La
// confirmación ya la pidió el chat (modal showConfirm) antes de llamar.
ipcMain.handle('desktop-diagnosticar-problemas', async (event, area, params) => diagnosticarProblemas(area, params, {}));
ipcMain.handle('desktop-solucionar-problemas', async (event, area, accion, params) => solucionarProblemas(area, accion, params, {}));

// Abrir la ubicación de instalación (274): solo rutas que existen;
// shell.openPath abre la carpeta en el Explorador, no ejecuta nada.
ipcMain.handle('desktop-abrir-ubicacion', async (event, ruta) => {
  const r = String(ruta || '');
  if (!r) throw new Error('Sin ruta');
  if (!fs.existsSync(r)) throw new Error('La ruta ya no existe');
  await shell.openPath(r);
  return true;
});

ipcMain.handle('desktop-open-external', async (event, url) => {""")

# --- preload.js: exponer los tres métodos.
repp("""  // Actualizaciones de Windows (258): buscar las pendientes e
  // instalarlas (pide permiso de administrador). Nunca reinicia sola.
  buscarActualizaciones: () => ipcRenderer.invoke('desktop-buscar-actualizaciones'),
  instalarActualizaciones: () => ipcRenderer.invoke('desktop-instalar-actualizaciones'),""",
    """  // Actualizaciones de Windows (258): buscar las pendientes e
  // instalarlas (pide permiso de administrador). Nunca reinicia sola.
  buscarActualizaciones: () => ipcRenderer.invoke('desktop-buscar-actualizaciones'),
  instalarActualizaciones: () => ipcRenderer.invoke('desktop-instalar-actualizaciones'),
  // Solucionar problemas (274): diagnóstico y arreglos del chat.
  diagnosticarProblemas: (area, params) => ipcRenderer.invoke('desktop-diagnosticar-problemas', area, params || {}),
  solucionarProblemas: (area, accion, params) => ipcRenderer.invoke('desktop-solucionar-problemas', area, accion, params || {}),
  abrirUbicacion: (ruta) => ipcRenderer.invoke('desktop-abrir-ubicacion', ruta),""")

# --- package.json: versión 2.5.24.
repk('"version": "2.5.23"', '"version": "2.5.24"')
repk('Checklist de Soporte 2.5.22 para escritorio', 'Checklist de Soporte 2.5.24 para escritorio')

open(DET, 'w', encoding='utf-8').write(det)
open(MAIN, 'w', encoding='utf-8').write(main)
open(PRE, 'w', encoding='utf-8').write(pre)
open(PKG, 'w', encoding='utf-8').write(pkg)
print('detect.js, main.js, preload.js y package.json parcheados a 2.5.24 (chat Solucionar problemas)')
