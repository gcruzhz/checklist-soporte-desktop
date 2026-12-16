// Catálogo cerrado del Técnico IA (CANON RECONCILIADO, ver
// integracion/RECONCILIACION.md: mismos ids/parámetros/riesgo que motor): diagnósticos de solo
// lectura y reparaciones de lista blanca. NO hay comandos libres: cada
// id mapea a comandos fijos por plataforma (PowerShell en Windows con
// -NoProfile -NonInteractive y salida JSON cuando se puede; equivalentes
// seguros en Linux o no disponible con motivo). Los parámetros ya llegan
// validados desde ejecutor.js (lista blanca / rangos / regex estrictas);
// aquí solo se interpolan valores de lista blanca o escapados para
// PowerShell entre comillas simples (' -> ''), igual que detect.js.
'use strict';

function psEscape(s) {
  return String(s === undefined || s === null ? '' : s).replace(/'/g, "''");
}

// Paso PowerShell (Windows). psScript es el script fijo que también se
// usa si hay que elevar con UAC (.ps1 temporal, patrón de detect.js).
function ps(script, descripcion, extra) {
  return Object.assign({
    file: 'powershell',
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    psScript: script,
    descripcion: descripcion || 'PowerShell',
  }, extra || {});
}

// Paso ejecutable directo (execFile, sin shell). scriptElevado permite
// correrlo dentro del .ps1 elevado cuando la reparación pide UAC.
function cmd(file, args, descripcion, extra) {
  const scriptElevado = "& '" + psEscape(file) + "'" +
    args.map((a) => " '" + psEscape(a) + "'").join('') +
    '; exit $LASTEXITCODE';
  return Object.assign({
    file: file,
    args: args.slice(),
    psScript: scriptElevado,
    descripcion: descripcion || file,
  }, extra || {});
}

// Envuelve un cuerpo PowerShell que deja el resultado en $r y lo emite
// como JSON compacto. Los errores salen como { error: '...' }.
function psJson(cuerpo) {
  return "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; " +
    "try { " + cuerpo + " ; $r | ConvertTo-Json -Depth 6 -Compress } " +
    "catch { @{ error = $_.Exception.Message } | ConvertTo-Json -Compress }";
}

// Igual, para reparaciones: error => JSON { ok:false } y exit 1.
function psJsonOk(cuerpo) {
  return "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; " +
    "try { " + cuerpo + " ; $r | ConvertTo-Json -Depth 6 -Compress; exit 0 } " +
    "catch { @{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress; exit 1 }";
}

function jsonDe(salida) {
  const s = String((salida && salida.stdout) || '');
  const i = s.indexOf('{');
  const j = s.lastIndexOf('}');
  if (i === -1 || j <= i) throw new Error('La salida no es JSON válido.');
  return JSON.parse(s.slice(i, j + 1));
}

function lineas(salida) {
  return String((salida && salida.stdout) || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Servicios que se pueden reiniciar (lista blanca). La clave es lo que
// pide la IA/UI; el nombre real de Windows nunca viene de fuera.
const SERVICIOS_PERMITIDOS = {
  'cola-impresion': { windows: 'Spooler', nombre: 'Cola de impresión' },
  'windows-update': { windows: 'wuauserv', nombre: 'Windows Update' },
  'bits': { windows: 'BITS', nombre: 'Transferencia inteligente en segundo plano' },
  'dns': { windows: 'Dnscache', nombre: 'Cliente DNS' },
  'audio': { windows: 'Audiosrv', nombre: 'Audio de Windows' },
  'hora': { windows: 'W32Time', nombre: 'Hora de Windows' },
  'dhcp': { windows: 'Dhcp', nombre: 'Cliente DHCP' },
  'criptografia': { windows: 'CryptSvc', nombre: 'Servicios de cifrado' },
  'estacion-trabajo': { windows: 'LanmanWorkstation', nombre: 'Estación de trabajo (red SMB)' },
};

const SERVICIOS_CLAVE_WIN = ['Spooler', 'wuauserv', 'BITS', 'Dnscache', 'Audiosrv',
  'LanmanWorkstation', 'W32Time', 'CryptSvc', 'WinDefend', 'EventLog', 'Dhcp', 'Schedule'];
const SERVICIOS_CLAVE_LINUX = ['cups.service', 'NetworkManager.service',
  'systemd-resolved.service', 'cron.service', 'bluetooth.service', 'ssh.service'];

// ---------------------------------------------------------------------
// Diagnósticos (solo lectura)
// ---------------------------------------------------------------------
const DIAGNOSTICOS = [
  {
    id: "red_ip_gateway_dns", tipo: "diagnostico", nombre: "Red: IP, puerta de enlace y DNS",
    descripcion: "Adaptadores, IP, puerta de enlace, servidores DNS, DHCP y pruebas de alcance. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 45000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$ad = @(Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { " +
        "$cfg = Get-NetIPConfiguration -InterfaceIndex $_.ifIndex -ErrorAction SilentlyContinue; " +
        "$dns = @(Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { $_.ServerAddresses }); " +
        "$dhcp = (Get-NetIPInterface -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).Dhcp; " +
        "@{ nombre = $_.Name; descripcion = $_.InterfaceDescription; estado = [string]$_.Status; " +
        "ip = @($cfg.IPv4Address | ForEach-Object { $_.IPAddress }); " +
        "puertaEnlace = @($cfg.IPv4DefaultGateway | ForEach-Object { $_.NextHop }); " +
        "dns = $dns; dhcp = [string]$dhcp } }); " +
        "$gw = $null; foreach ($a in $ad) { if ($a.puertaEnlace.Count -gt 0) { $gw = $a.puertaEnlace[0]; break } }; " +
        "$pingGw = $null; if ($gw) { $pingGw = [bool](Test-Connection -ComputerName $gw -Count 1 -Quiet -ErrorAction SilentlyContinue) }; " +
        "$dnsOk = $false; try { $null = Resolve-DnsName 'www.microsoft.com' -ErrorAction Stop; $dnsOk = $true } catch { $dnsOk = $false }; " +
        "$r = @{ adaptadores = $ad; puertaEnlacePrincipal = $gw; pingPuertaEnlace = $pingGw; resolucionDns = $dnsOk }"
      ), 'Adaptadores, IP, gateway y DNS')],
      linux: () => [
        cmd('ip', ['-j', 'addr', 'show'], 'Direcciones IP (ip -j addr)'),
        cmd('ip', ['-j', 'route', 'show', 'default'], 'Ruta por defecto (ip -j route)'),
        cmd('resolvectl', ['status', '--no-pager'], 'DNS (resolvectl)', { opcional: true, permitirCodigoNoCero: true }),
      ],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const ifaces = JSON.parse(String(salidas[0].stdout || '[]'));
      const rutas = JSON.parse(String(salidas[1].stdout || '[]'));
      const dns = [];
      lineas(salidas[2]).forEach((l) => {
        const m = /DNS Servers:\s*(.+)$/i.exec(l);
        if (m) m[1].split(/\s+/).forEach((x) => { if (x) dns.push(x); });
      });
      return {
        adaptadores: (Array.isArray(ifaces) ? ifaces : []).map((i) => ({
          nombre: i.ifname || '', estado: i.operstate || '',
          ip: (i.addr_info || []).filter((a) => a.family === 'inet').map((a) => a.local),
        })),
        puertaEnlacePrincipal: (rutas[0] && rutas[0].gateway) || null,
        dns: dns,
        nota: 'En Linux no se hace ping ni resolución de prueba en este diagnóstico.',
      };
    },
  },
  {
    id: "impresoras_cola_spooler", tipo: "diagnostico", nombre: "Impresoras, cola y servicio de impresión",
    descripcion: "Impresoras instaladas, predeterminada, trabajos en cola y estado del servicio de impresión (Spooler/CUPS). Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 45000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$sp = Get-Service -Name Spooler -ErrorAction SilentlyContinue; " +
        "$def = (Get-CimInstance Win32_Printer -ErrorAction SilentlyContinue | Where-Object { $_.Default } | Select-Object -First 1).Name; " +
        "$imps = @(Get-Printer -ErrorAction SilentlyContinue | ForEach-Object { " +
        "$jobs = @(Get-PrintJob -PrinterName $_.Name -ErrorAction SilentlyContinue | ForEach-Object { " +
        "@{ id = $_.ID; documento = $_.DocumentName; estado = [string]$_.JobStatus; paginas = $_.TotalPages } }); " +
        "@{ nombre = $_.Name; controlador = $_.DriverName; puerto = $_.PortName; estado = [string]$_.PrinterStatus; " +
        "predeterminada = ($_.Name -eq $def); trabajos = $jobs } }); " +
        "$r = @{ spooler = @{ estado = if ($sp) { [string]$sp.Status } else { 'no encontrado' }; " +
        "inicio = if ($sp) { [string]$sp.StartType } else { '' } }; impresoras = $imps }"
      ), 'Impresoras, cola y spooler')],
      linux: () => [
        cmd('lpstat', ['-p', '-d'], 'Impresoras CUPS (lpstat)', { permitirCodigoNoCero: true }),
        cmd('lpstat', ['-o'], 'Trabajos en cola (lpstat -o)', { opcional: true, permitirCodigoNoCero: true }),
        cmd('systemctl', ['is-active', 'cups.service'], 'Estado de CUPS', { opcional: true, permitirCodigoNoCero: true }),
      ],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const impresoras = [];
      let predeterminada = '';
      lineas(salidas[0]).forEach((l) => {
        const m = /^printer\s+(\S+)\s+(.*)$/.exec(l);
        if (m) impresoras.push({ nombre: m[1], estado: m[2] });
        const d = /system default destination:\s*(\S+)/i.exec(l);
        if (d) predeterminada = d[1];
      });
      impresoras.forEach((i) => { i.predeterminada = i.nombre === predeterminada; });
      if (!impresoras.length && salidas[0].codigo !== 0 && !String(salidas[0].stdout || '').trim()) {
        return { disponible: false, motivo: 'CUPS/lpstat no está disponible en este equipo.', impresoras: [], trabajos: [] };
      }
      return {
        spooler: { estado: lineas(salidas[2])[0] || 'desconocido', servicio: 'cups.service' },
        impresoras: impresoras,
        trabajos: lineas(salidas[1]).slice(0, 50),
      };
    },
  },
  {
    id: "servicios_clave", tipo: "diagnostico", nombre: "Servicios clave",
    descripcion: "Estado y tipo de inicio de los servicios clave del sistema (lista fija). Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 30000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$nombres = @(" + SERVICIOS_CLAVE_WIN.map((s) => "'" + s + "'").join(',') + "); " +
        "$r = @{ servicios = @($nombres | ForEach-Object { $s = Get-Service -Name $_ -ErrorAction SilentlyContinue; " +
        "if ($s) { @{ nombre = $s.Name; nombreVisible = $s.DisplayName; estado = [string]$s.Status; inicio = [string]$s.StartType } } " +
        "else { @{ nombre = $_; estado = 'no encontrado'; inicio = '' } } }) }"
      ), 'Servicios clave de Windows')],
      linux: () => [cmd('systemctl',
        ['show', '--no-pager', '-p', 'Id,LoadState,ActiveState,SubState,UnitFileState'].concat(SERVICIOS_CLAVE_LINUX),
        'Servicios clave (systemctl show)', { permitirCodigoNoCero: true })],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const servicios = String(salidas[0].stdout || '').split(/\n\s*\n/).filter((b) => b.trim()).map((b) => {
        const o = {};
        b.split(/\r?\n/).forEach((l) => {
          const i = l.indexOf('=');
          if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim();
        });
        return {
          nombre: o.Id || '', estado: o.ActiveState || '', subestado: o.SubState || '',
          inicio: o.UnitFileState || '', carga: o.LoadState || '',
        };
      });
      if (!servicios.length) {
        return { disponible: false, motivo: 'systemctl no devolvió servicios (¿sin systemd?).', servicios: [] };
      }
      return { servicios: servicios };
    },
  },
  {
    id: "disco_espacio_salud", tipo: "diagnostico", nombre: "Disco: espacio y salud",
    descripcion: "Volúmenes con espacio libre/total y salud de los discos físicos. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 45000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$vol = @(Get-Volume -ErrorAction SilentlyContinue | Where-Object { $_.DriveLetter } | ForEach-Object { " +
        "@{ unidad = ($_.DriveLetter + ':'); etiqueta = $_.FileSystemLabel; sistemaArchivos = $_.FileSystem; " +
        "totalBytes = $_.Size; libreBytes = $_.SizeRemaining; salud = [string]$_.HealthStatus } }); " +
        "$fis = @(Get-PhysicalDisk -ErrorAction SilentlyContinue | ForEach-Object { " +
        "@{ modelo = $_.FriendlyName; tipo = [string]$_.MediaType; salud = [string]$_.HealthStatus; " +
        "estadoOperativo = [string]$_.OperationalStatus; tamanoBytes = $_.Size } }); " +
        "$r = @{ volumenes = $vol; discosFisicos = $fis }"
      ), 'Volúmenes y discos físicos')],
      linux: () => [
        cmd('df', ['-P', '-B1', '-x', 'tmpfs', '-x', 'devtmpfs'], 'Espacio por sistema de archivos (df)'),
        cmd('lsblk', ['-J', '-o', 'NAME,TYPE,SIZE,MODEL,MOUNTPOINTS'], 'Discos (lsblk)', { opcional: true, permitirCodigoNoCero: true }),
      ],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const volumenes = lineas(salidas[0]).slice(1).map((l) => {
        const c = l.split(/\s+/);
        return {
          sistemaArchivos: c[0], totalBytes: num(c[1]), usadoBytes: num(c[2]),
          libreBytes: num(c[3]), usoPorcentaje: num(String(c[4] || '').replace('%', '')),
          montadoEn: c.slice(5).join(' '),
        };
      });
      let discos = [];
      try {
        const j = JSON.parse(String(salidas[1].stdout || '{}'));
        discos = (j.blockdevices || []).map((d) => ({
          nombre: d.name, tipo: d.type, tamano: d.size, modelo: d.model || null,
        }));
      } catch (e) { discos = []; }
      return { volumenes: volumenes, discosFisicos: discos, nota: 'La salud SMART en Linux requiere smartctl y privilegios; no se consulta aquí.' };
    },
  },
  {
    id: "cpu_ram", tipo: "diagnostico", nombre: "CPU y memoria RAM",
    descripcion: "Uso de CPU/RAM y procesos que más consumen. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 30000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$cpu = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1; " +
        "$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue; " +
        "$top = @(Get-Process -ErrorAction SilentlyContinue | Sort-Object CPU -Descending | Select-Object -First 8 | ForEach-Object { " +
        "@{ nombre = $_.ProcessName; id = $_.Id; cpuSegundos = [math]::Round($_.CPU, 1); ramMB = [math]::Round($_.WorkingSet64 / 1MB, 1) } }); " +
        "$r = @{ cpu = @{ modelo = $cpu.Name; nucleos = $cpu.NumberOfCores; hilos = $cpu.NumberOfLogicalProcessors; " +
        "cargaPorcentaje = $cpu.LoadPercentage }; " +
        "ram = @{ totalKB = $os.TotalVisibleMemorySize; libreKB = $os.FreePhysicalMemory }; procesosTop = $top }"
      ), 'CPU, RAM y procesos top')],
      linux: () => [
        cmd('free', ['-b'], 'Memoria (free -b)'),
        cmd('uptime', [], 'Carga media (uptime)'),
        cmd('nproc', [], 'Núcleos (nproc)', { opcional: true, permitirCodigoNoCero: true }),
        cmd('ps', ['-eo', 'pid,comm,%cpu,%mem', '--sort=-%cpu'], 'Procesos por CPU (ps)', { opcional: true, permitirCodigoNoCero: true }),
      ],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const memLine = lineas(salidas[0]).find((l) => /^Mem:/.test(l)) || '';
      const c = memLine.split(/\s+/);
      const up = String(salidas[1].stdout || '');
      const carga = /load average:\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(up);
      return {
        cpu: {
          nucleos: num(lineas(salidas[2])[0]),
          cargaMedia: carga ? [num(carga[1]), num(carga[2]), num(carga[3])] : null,
        },
        ram: { totalBytes: num(c[1]), usadaBytes: num(c[2]), libreBytes: num(c[3]), disponibleBytes: num(c[6]) },
        procesosTop: lineas(salidas[3]).slice(1, 9).map((l) => {
          const x = l.split(/\s+/);
          return { id: num(x[0]), nombre: x[1] || '', cpuPorcentaje: num(x[2]), ramPorcentaje: num(x[3]) };
        }),
      };
    },
  },
  {
    id: "programas_arranque", tipo: "diagnostico", nombre: "Arranque y programas de inicio",
    descripcion: "Último arranque, tiempo encendido, programas de inicio y reinicio pendiente. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 45000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue; " +
        "$inicio = @(Get-CimInstance Win32_StartupCommand -ErrorAction SilentlyContinue | ForEach-Object { " +
        "@{ nombre = $_.Name; comando = $_.Command; ubicacion = $_.Location; usuario = $_.User } }); " +
        "$pend = (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending') -or " +
        "(Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired'); " +
        "$r = @{ ultimoArranque = if ($os.LastBootUpTime) { $os.LastBootUpTime.ToString('o') } else { $null }; " +
        "horasEncendido = if ($os.LastBootUpTime) { [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1) } else { $null }; " +
        "reinicioPendiente = [bool]$pend; programasInicio = $inicio }"
      ), 'Arranque, inicio y reinicio pendiente')],
      linux: () => [
        cmd('uptime', ['-s'], 'Último arranque (uptime -s)'),
        cmd('systemd-analyze', ['time'], 'Tiempo de arranque (systemd-analyze)', { opcional: true, permitirCodigoNoCero: true }),
        cmd('systemctl', ['list-unit-files', '--state=enabled', '--no-pager', '--no-legend'], 'Servicios habilitados al arranque', { opcional: true, permitirCodigoNoCero: true }),
      ],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const habilitados = lineas(salidas[2]).map((l) => l.split(/\s+/)[0]).filter(Boolean);
      return {
        ultimoArranque: lineas(salidas[0])[0] || null,
        tiempoArranque: lineas(salidas[1])[0] || null,
        serviciosHabilitados: habilitados.slice(0, 60),
        totalServiciosHabilitados: habilitados.length,
        nota: 'En Linux no hay un indicador único de reinicio pendiente (depende de la distro).',
      };
    },
  },
  {
    id: "windows_update", tipo: "diagnostico", nombre: "Windows Update",
    descripcion: "Servicio, última actualización instalada y reinicio pendiente. Con buscarPendientes=true también busca actualizaciones pendientes (puede tardar minutos). Solo lectura.",
    plataformas: ["win32"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 30000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {
      buscarPendientes: { tipo: "booleano", requerido: false, defecto: false, descripcion: "Buscar actualizaciones pendientes con la API WUA (lento)." }
    },
    comandos: {
      win32: (p) => {
        const buscar = p.buscarPendientes
          ? "$pend = $null; try { $s = New-Object -ComObject Microsoft.Update.Session; " +
            "$res = $s.CreateUpdateSearcher().Search(\"IsInstalled=0 and Type='Software'\"); " +
            "$pend = @{ cantidad = $res.Updates.Count; titulos = @($res.Updates | Select-Object -First 20 | ForEach-Object { $_.Title }) } } catch { $pend = @{ error = $_.Exception.Message } }; "
          : "$pend = $null; ";
        return [ps(psJson(
          "$svc = Get-Service -Name wuauserv -ErrorAction SilentlyContinue; " +
          "$hot = Get-HotFix -ErrorAction SilentlyContinue | Sort-Object InstalledOn -Descending | Select-Object -First 1; " +
          "$pendReboot = Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired'; " +
          buscar +
          "$r = @{ servicio = @{ estado = if ($svc) { [string]$svc.Status } else { 'no encontrado' }; " +
          "inicio = if ($svc) { [string]$svc.StartType } else { '' } }; " +
          "ultimaInstalada = if ($hot) { @{ kb = $hot.HotFixID; fecha = if ($hot.InstalledOn) { $hot.InstalledOn.ToString('yyyy-MM-dd') } else { $null } } } else { $null }; " +
          "reinicioPendiente = [bool]$pendReboot; pendientes = $pend }"
        ), 'Windows Update', p.buscarPendientes ? { timeoutMs: 15 * 60 * 1000 } : {})];
      },
      linux: null,
      motivoLinux: 'Windows Update no existe en Linux; las actualizaciones dependen de la distro (apt/dnf) y no se consultan aquí para no tocar el gestor de paquetes.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "defender_estado", tipo: "diagnostico", nombre: "Microsoft Defender",
    descripcion: "Protección en tiempo real, firmas, último análisis rápido y servicio WinDefend. Solo lectura.",
    plataformas: ["win32"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 45000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "if (-not (Get-Command Get-MpComputerStatus -ErrorAction SilentlyContinue)) { " +
        "$r = @{ disponible = $false; motivo = 'Get-MpComputerStatus no está disponible (Defender ausente o reemplazado por otro antivirus).' } } else { " +
        "$m = Get-MpComputerStatus -ErrorAction Stop; $svc = Get-Service -Name WinDefend -ErrorAction SilentlyContinue; " +
        "$r = @{ disponible = $true; proteccionTiempoReal = [bool]$m.RealTimeProtectionEnabled; " +
        "antivirusActivo = [bool]$m.AntivirusEnabled; antispywareActivo = [bool]$m.AntispywareEnabled; " +
        "firmasVersion = $m.AntivirusSignatureVersion; " +
        "firmasActualizadas = if ($m.AntivirusSignatureLastUpdated) { $m.AntivirusSignatureLastUpdated.ToString('o') } else { $null }; " +
        "ultimoAnalisisRapido = if ($m.QuickScanEndTime) { $m.QuickScanEndTime.ToString('o') } else { $null }; " +
        "ultimoAnalisisCompleto = if ($m.FullScanEndTime) { $m.FullScanEndTime.ToString('o') } else { $null }; " +
        "servicio = if ($svc) { [string]$svc.Status } else { 'no encontrado' } } }"
      ), 'Estado de Defender')],
      linux: null,
      motivoLinux: 'Microsoft Defender no existe en Linux; no se asume ningún antivirus (ClamAV u otro) instalado.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "eventos_errores_recientes", tipo: "diagnostico", nombre: "Errores recientes del registro de eventos",
    descripcion: "Errores y advertencias recientes del registro del sistema y de aplicaciones. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 60000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {
      horas: { tipo: "entero", requerido: false, min: 1, max: 720, defecto: 24, descripcion: "Horas hacia atrás a revisar (1 a 720)." },
      limite: { tipo: "entero", requerido: false, min: 1, max: 100, defecto: 30, descripcion: "Máximo de eventos a devolver (1 a 100)." }
    },
    comandos: {
      win32: (p) => [ps(psJson(
        "$ev = @(Get-WinEvent -FilterHashtable @{ LogName = @('System','Application'); Level = @(1,2,3); " +
        "StartTime = (Get-Date).AddHours(-" + p.horas + ") } -MaxEvents " + p.limite + " -ErrorAction SilentlyContinue | ForEach-Object { " +
        "$msg = [string]$_.Message; if ($msg.Length -gt 300) { $msg = $msg.Substring(0, 300) }; " +
        "@{ fecha = $_.TimeCreated.ToString('o'); registro = $_.LogName; nivel = $_.LevelDisplayName; " +
        "id = $_.Id; origen = $_.ProviderName; mensaje = $msg } }); " +
        "$r = @{ horas = " + p.horas + "; eventos = $ev }"
      ), 'Eventos recientes')],
      linux: (p) => [cmd('journalctl',
        ['--since', '-' + p.horas + ' hours', '-p', '0..4', '--no-pager', '-n', String(p.limite), '-o', 'json'],
        'Eventos recientes (journalctl)', { permitirCodigoNoCero: true })],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const eventos = lineas(salidas[0]).map((l) => {
        try {
          const j = JSON.parse(l);
          const ts = num(j.__REALTIME_TIMESTAMP);
          return {
            fecha: ts ? new Date(Math.floor(ts / 1000)).toISOString() : null,
            nivel: j.PRIORITY !== undefined ? String(j.PRIORITY) : '',
            origen: j._SYSTEMD_UNIT || j.SYSLOG_IDENTIFIER || '',
            mensaje: String(j.MESSAGE || '').slice(0, 300),
          };
        } catch (e) { return null; }
      }).filter(Boolean);
      if (!eventos.length && salidas[0].codigo !== 0) {
        return { disponible: false, motivo: 'journalctl no está disponible o no hay diario accesible.', horas: p.horas, eventos: [] };
      }
      return {
        horas: p.horas, eventos: eventos,
        nota: 'Sin privilegios, journalctl puede mostrar solo el diario del usuario actual.',
      };
    },
  },
  {
    id: "dispositivos_problema", tipo: "diagnostico", nombre: "Dispositivos con problema",
    descripcion: "Dispositivos presentes con estado distinto de OK o código de problema. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 60000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$todos = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue); " +
        "$mal = @($todos | Where-Object { $_.Status -ne 'OK' -or ($_.Problem -and [int]$_.Problem -ne 0) } | ForEach-Object { " +
        "@{ nombre = $_.FriendlyName; clase = $_.Class; estado = [string]$_.Status; " +
        "codigoProblema = if ($_.Problem) { [string]$_.Problem } else { '' }; idInstancia = $_.InstanceId } }); " +
        "$r = @{ totalPresentes = $todos.Count; conProblema = $mal }"
      ), 'Dispositivos con problema')],
      linux: () => [
        cmd('lsusb', [], 'Dispositivos USB (lsusb)', { opcional: true, permitirCodigoNoCero: true }),
        cmd('lspci', ['-nn'], 'Dispositivos PCI (lspci)', { opcional: true, permitirCodigoNoCero: true }),
      ],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      if (!lineas(salidas[0]).length && !lineas(salidas[1]).length) {
        return { disponible: false, motivo: 'lsusb/lspci no están disponibles en este equipo.', usb: [], pci: [] };
      }
      return {
        usb: lineas(salidas[0]).slice(0, 60),
        pci: lineas(salidas[1]).slice(0, 60),
        nota: 'Linux no tiene un código de problema equivalente al de Windows; se listan USB/PCI para revisión manual (dmesg suele requerir privilegios).',
      };
    },
  },
  {
    id: "pantallas_azules_recientes", tipo: "diagnostico", nombre: "Pantallas azules recientes",
    descripcion: "Eventos BugCheck (1001) y Kernel-Power 41 recientes, y minidumps existentes (solo nombres/fechas, no se leen). Solo lectura.",
    plataformas: ["win32"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 60000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {
      dias: { tipo: "entero", requerido: false, min: 1, max: 365, defecto: 30, descripcion: "Días hacia atrás a revisar (1 a 365)." },
      limite: { tipo: "entero", requerido: false, min: 1, max: 100, defecto: 20, descripcion: "Máximo de eventos a devolver (1 a 100)." }
    },
    comandos: {
      win32: (p) => [ps(psJson(
        "$ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = @(1001, 41); " +
        "StartTime = (Get-Date).AddDays(-" + p.dias + ") } -MaxEvents " + p.limite + " -ErrorAction SilentlyContinue | ForEach-Object { " +
        "$msg = [string]$_.Message; if ($msg.Length -gt 400) { $msg = $msg.Substring(0, 400) }; " +
        "@{ fecha = $_.TimeCreated.ToString('o'); id = $_.Id; origen = $_.ProviderName; mensaje = $msg } }); " +
        "$dumps = @(Get-ChildItem 'C:\\Windows\\Minidump' -Filter '*.dmp' -ErrorAction SilentlyContinue | " +
        "Sort-Object LastWriteTime -Descending | Select-Object -First 20 | ForEach-Object { " +
        "@{ archivo = $_.Name; fecha = $_.LastWriteTime.ToString('o'); bytes = $_.Length } }); " +
        "$r = @{ dias = " + p.dias + "; eventos = $ev; minidumps = $dumps }"
      ), 'BSOD recientes y minidumps')],
      linux: null,
      motivoLinux: 'La pantalla azul (BSOD) es de Windows. En Linux el equivalente sería un kernel panic en el diario; usa el diagnóstico de eventos.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "bateria", tipo: "diagnostico", nombre: "Batería",
    descripcion: "Presencia, carga, estado y salud de la batería si el equipo tiene una. Solo lectura.",
    plataformas: ["win32", "linux"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 45000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJson(
        "$b = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1; " +
        "if (-not $b) { $r = @{ presente = $false } } else { " +
        "$diseno = $null; $llena = $null; " +
        "try { $diseno = (Get-CimInstance -Namespace 'root\\wmi' -ClassName BatteryStaticData -ErrorAction Stop | Select-Object -First 1).DesignedCapacity } catch {}; " +
        "try { $llena = (Get-CimInstance -Namespace 'root\\wmi' -ClassName BatteryFullChargedCapacity -ErrorAction Stop | Select-Object -First 1).FullChargedCapacity } catch {}; " +
        "$r = @{ presente = $true; nombre = $b.Name; cargaPorcentaje = $b.EstimatedChargeRemaining; " +
        "estadoCodigo = $b.BatteryStatus; minutosRestantesEstimados = $b.EstimatedRunTime; " +
        "capacidadDisenoMWh = $diseno; capacidadCargaCompletaMWh = $llena; " +
        "saludPorcentaje = if ($diseno -and $llena) { [math]::Round(100 * $llena / $diseno, 1) } else { $null } } }"
      ), 'Batería')],
      linux: () => [cmd('find',
        ['/sys/class/power_supply', '-maxdepth', '2', '(', '-name', 'capacity', '-o', '-name', 'status',
          '-o', '-name', 'type', '-o', '-name', 'charge_full', '-o', '-name', 'charge_full_design', ')',
          '-exec', 'grep', '-H', '.', '{}', '+'],
        'Batería (/sys/class/power_supply)', { permitirCodigoNoCero: true })],
    },
    parsear: (salidas, p, ctx) => {
      if (ctx.plataforma === 'win32') return jsonDe(salidas[0]);
      const porRuta = {};
      lineas(salidas[0]).forEach((l) => {
        const m = /^(\/sys\/class\/power_supply\/[^/]+)\/([^:]+):(.*)$/.exec(l);
        if (m) {
          porRuta[m[1]] = porRuta[m[1]] || {};
          porRuta[m[1]][m[2]] = m[3].trim();
        }
      });
      const baterias = Object.keys(porRuta)
        .filter((k) => /battery/i.test(porRuta[k].type || '') || /BAT/i.test(k))
        .map((k) => {
          const b = porRuta[k];
          const llena = num(b.charge_full);
          const diseno = num(b.charge_full_design);
          return {
            nombre: k.split('/').pop(), cargaPorcentaje: num(b.capacity), estado: b.status || '',
            saludPorcentaje: (llena && diseno) ? Math.round(1000 * llena / diseno) / 10 : null,
          };
        });
      return baterias.length
        ? { presente: true, baterias: baterias }
        : { presente: false, nota: 'No se encontró batería en /sys/class/power_supply.' };
    },
  },
  {
    id: "bitlocker_estado", tipo: "diagnostico", nombre: "BitLocker (solo lectura)",
    descripcion: "Estado de cifrado del volumen por tres vías de solo lectura. Nunca devuelve claves de recuperación ni afirma apagado si no se pudo verificar.",
    plataformas: ["win32"],
    riesgo: "ninguno", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 15000,
    verificacionSugerida: [],
    advertencias: [],
    parametros: {
      unidad: { tipo: "unidad", requerido: false, defecto: null, descripcion: "Unidad a revisar, formato C: (opcional; por defecto la del sistema)." }
    },
    estrategia: 'bitlocker',
    comandos: {
      win32: (p, ctx) => {
        const unidad = p.unidad || ctx.unidadSistema || 'C:';
        const elev = '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)';
        return [
          ps("$elev = " + elev + "; try { if (-not (Get-Command Get-BitLockerVolume -ErrorAction SilentlyContinue)) { \"BITLOCKER|NO-CMDLET|ELEV=$elev\" } " +
            "else { $v = Get-BitLockerVolume -MountPoint '" + unidad + "' -ErrorAction Stop; " +
            "\"BITLOCKER|$($v.MountPoint)|$($v.VolumeStatus)|$($v.ProtectionStatus)|$($v.EncryptionPercentage)|$($v.EncryptionMethod)|ELEV=$elev\" } } " +
            "catch { \"BITLOCKER|ERROR|$($_.Exception.Message)|ELEV=$elev\" }", 'BitLocker (Get-BitLockerVolume)'),
          ps("$elev = " + elev + "; try { $v = Get-CimInstance -Namespace 'root\\\\cimv2\\\\security\\\\microsoftvolumeencryption' -ClassName Win32_EncryptableVolume -ErrorAction Stop | " +
            "Where-Object { $_.DriveLetter -eq '" + unidad + "' } | Select-Object -First 1; " +
            "if (-not $v) { \"BITLOCKER-CIM|SIN-VOLUMEN|ELEV=$elev\" } else { $cs = Invoke-CimMethod -InputObject $v -MethodName GetConversionStatus -ErrorAction Stop; " +
            "\"BITLOCKER-CIM|$($v.DriveLetter)|$($cs.ConversionStatus)|$($v.ProtectionStatus)|$($cs.EncryptionPercentage)|ELEV=$elev\" } } " +
            "catch { \"BITLOCKER-CIM|ERROR|$($_.Exception.Message)|ELEV=$elev\" }", 'BitLocker (CIM)'),
          cmd('manage-bde', ['-status', unidad], 'BitLocker (manage-bde -status)', { permitirCodigoNoCero: true }),
        ];
      },
      linux: null,
      motivoLinux: 'BitLocker solo está disponible en Windows.',
    },
    parsear: null, // lo resuelve ejecutor.js con la estrategia bitlocker
  },
];

// ---------------------------------------------------------------------
// Reparaciones (lista blanca)
// ---------------------------------------------------------------------
const REPARACIONES = [
  {
    id: "vaciar_cache_dns", tipo: "reparacion", nombre: "Vaciar la caché DNS",
    descripcion: "Limpia la caché de resolución DNS para forzar consultas nuevas. No corta la conexión.",
    plataformas: ["win32", "linux"],
    riesgo: "bajo", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 60000,
    verificacionSugerida: ["red_ip_gateway_dns"],
    advertencias: [],
    parametros: {},
    comandos: {
      win32: () => [ps(psJsonOk(
        "$metodo = 'Clear-DnsClientCache'; try { Clear-DnsClientCache -ErrorAction Stop } " +
        "catch { $metodo = 'ipconfig /flushdns'; ipconfig /flushdns | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'ipconfig /flushdns falló' } }; " +
        "$r = @{ ok = $true; metodo = $metodo }"
      ), 'Vaciar caché DNS')],
      linux: () => [cmd('resolvectl', ['flush-caches'], 'Vaciar caché DNS (resolvectl)')],
    },
    parsear: (salidas, p, ctx) => (ctx.plataforma === 'win32' ? jsonDe(salidas[0]) : { ok: true, metodo: 'resolvectl flush-caches' }),
  },
  {
    id: "renovar_ip", tipo: "reparacion", nombre: "Renovar la dirección IP",
    descripcion: "Libera y renueva la IP por DHCP. La red se corta unos segundos.",
    plataformas: ["win32"],
    riesgo: "medio", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 180000,
    verificacionSugerida: ["red_ip_gateway_dns"],
    advertencias: ["La conexión de red se interrumpe unos segundos; una sesión remota puede caerse."],
    parametros: {},
    comandos: {
      win32: () => [ps(psJsonOk(
        "ipconfig /release | Out-Null; ipconfig /renew | Out-Null; " +
        "if ($LASTEXITCODE -ne 0) { throw 'ipconfig /renew devolvió un error' }; " +
        "$ip = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -ne '127.0.0.1' } | ForEach-Object { $_.IPAddress }); " +
        "$r = @{ ok = $true; ip = $ip }"
      ), 'Renovar IP (DHCP)')],
      linux: null,
      motivoLinux: 'En Linux la renovación DHCP depende de NetworkManager/dhcpcd/systemd-networkd y suele requerir privilegios; no se ejecuta automáticamente.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "limpiar_cola_impresion_reiniciar_spooler", tipo: "reparacion", nombre: "Limpiar cola de impresión y reiniciar el servicio",
    descripcion: "Detiene la cola de impresión, borra los trabajos atorados y vuelve a iniciar el servicio (Spooler).",
    plataformas: ["win32"],
    riesgo: "medio", requiereAdmin: true, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 180000,
    verificacionSugerida: ["impresoras_cola_spooler"],
    advertencias: ["Se cancelan todos los trabajos de impresión pendientes."],
    parametros: {},
    comandos: {
      win32: () => [ps(psJsonOk(
        "Stop-Service -Name Spooler -Force -ErrorAction Stop; $n = 0; " +
        "Get-ChildItem 'C:\\Windows\\System32\\spool\\PRINTERS\\*' -ErrorAction SilentlyContinue | ForEach-Object { " +
        "try { Remove-Item $_.FullName -Force -ErrorAction Stop; $n++ } catch {} }; " +
        "Start-Service -Name Spooler -ErrorAction Stop; " +
        "$r = @{ ok = $true; archivosBorrados = $n; spooler = [string](Get-Service -Name Spooler).Status }"
      ), 'Limpiar cola y reiniciar spooler')],
      linux: null,
      motivoLinux: 'Reiniciar CUPS en Linux requiere privilegios (systemctl restart cups) y no se eleva automáticamente; cancela trabajos con cancel -a o reinicia el servicio manualmente.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "reiniciar_servicio", tipo: "reparacion", nombre: "Reiniciar un servicio permitido",
    descripcion: "Reinicia uno de los servicios de la lista blanca (parámetro servicio, clave en español).",
    plataformas: ["win32"],
    riesgo: "medio", requiereAdmin: true, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 180000,
    verificacionSugerida: ["servicios_clave"],
    advertencias: ["El servicio y sus dependientes se interrumpen unos segundos."],
    parametros: {
      servicio: { tipo: "servicio_reparable", requerido: true, descripcion: "Clave de la lista blanca: cola-impresion, windows-update, bits, dns, audio, hora, dhcp, criptografia, estacion-trabajo." }
    },
    comandos: {
      win32: (p) => {
        const real = SERVICIOS_PERMITIDOS[p.servicio].windows;
        return [ps(psJsonOk(
          "Restart-Service -Name '" + real + "' -Force -ErrorAction Stop; " +
          "$s = Get-Service -Name '" + real + "'; " +
          "$r = @{ ok = $true; servicio = '" + p.servicio + "'; nombreWindows = '" + real + "'; estado = [string]$s.Status }"
        ), 'Reiniciar servicio ' + real)];
      },
      linux: null,
      motivoLinux: 'Reiniciar servicios en Linux requiere privilegios (systemctl restart) y no se eleva automáticamente.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "sfc_scannow", tipo: "reparacion", nombre: "Reparar archivos del sistema (SFC)",
    descripcion: "Comprueba y repara archivos protegidos de Windows (SFC).",
    plataformas: ["win32"],
    riesgo: "alto", requiereAdmin: true, reinicio: "posible",
    puntoRestauracion: true, timeoutMs: 3600000,
    verificacionSugerida: ["eventos_errores_recientes"],
    advertencias: ["Puede tardar de 15 a 60 minutos. No apagues el equipo durante el análisis."],
    parametros: {},
    comandos: {
      win32: () => [cmd('sfc.exe', ['/scannow'], 'SFC /scannow')],
      linux: null,
      motivoLinux: 'SFC es de Windows; en Linux la integridad de paquetes se verifica con el gestor de la distro.',
    },
    parsear: (salidas) => ({ ok: salidas[0].codigo === 0, herramienta: 'sfc /scannow' }),
  },
  {
    id: "dism_restorehealth", tipo: "reparacion", nombre: "Reparar la imagen de Windows (DISM)",
    codigosAceptados: [0, 3010], // 3010 = éxito, pide reinicio
    descripcion: "Repara la imagen de Windows (DISM RestoreHealth).",
    plataformas: ["win32"],
    riesgo: "alto", requiereAdmin: true, reinicio: "posible",
    puntoRestauracion: true, timeoutMs: 5400000,
    verificacionSugerida: ["windows_update", "eventos_errores_recientes"],
    advertencias: ["Puede tardar de 20 a 90 minutos y puede necesitar Windows Update/internet para descargar archivos de reparación."],
    parametros: {},
    comandos: {
      win32: () => [cmd('dism.exe', ['/Online', '/Cleanup-Image', '/RestoreHealth'], 'DISM RestoreHealth')],
      linux: null,
      motivoLinux: 'DISM es de Windows; no hay equivalente directo en Linux.',
    },
    parsear: (salidas) => ({ ok: [0, 3010].includes(salidas[0].codigo), herramienta: 'DISM RestoreHealth', reinicioRequerido: salidas[0].codigo === 3010 }),
  },
  {
    id: "chkdsk_escaneo", tipo: "reparacion", nombre: "Escanear el disco (sin reparar)",
    codigosAceptados: [0, 1, 2], // 1/2 = encontró errores (hallazgo, no fallo)
    descripcion: "Escanea el volumen en busca de errores sin corregirlos ni programar reparación.",
    plataformas: ["win32"],
    riesgo: "bajo", requiereAdmin: true, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 3600000,
    verificacionSugerida: ["disco_espacio_salud"],
    advertencias: ["Solo escaneo: no corrige errores ni programa reparación al reiniciar."],
    parametros: {
      unidad: { tipo: "unidad", requerido: false, defecto: null, descripcion: "Unidad a escanear, formato C: (opcional; por defecto la del sistema)." }
    },
    comandos: {
      win32: (p, ctx) => [cmd('chkdsk.exe', [p.unidad || ctx.unidadSistema || 'C:'], 'CHKDSK escaneo')],
      linux: null,
      motivoLinux: 'CHKDSK es de Windows; fsck en Linux exige desmontar el volumen y privilegios, así que no se ejecuta automáticamente.',
    },
    parsear: (salidas) => ({ ok: [0, 1, 2].includes(salidas[0].codigo), herramienta: 'chkdsk (escaneo)', erroresEncontrados: salidas[0].codigo !== 0 }),
  },
  {
    id: "limpieza_temporales", tipo: "reparacion", nombre: "Limpiar archivos temporales (rutas seguras)",
    descripcion: "Borra temporales antiguos solo de rutas seguras conocidas (temporales del usuario). Nunca Descargas ni documentos.",
    plataformas: ["win32", "linux"],
    riesgo: "bajo", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 600000,
    verificacionSugerida: ["disco_espacio_salud"],
    advertencias: ["Los archivos en uso se saltan. Con antiguedadDias=0 puede interferir con instaladores en curso."],
    parametros: {
      antiguedadDias: { tipo: "entero", requerido: false, min: 0, max: 90, defecto: 7, descripcion: "Borrar solo archivos con al menos esta antigüedad en días (0 a 90)." }
    },
    comandos: {
      win32: (p) => [ps(psJsonOk(
        "$limite = (Get-Date).AddDays(-" + p.antiguedadDias + "); $n = 0; $bytes = 0; " +
        "$rutas = @($env:TEMP, $env:TMP) | Where-Object { $_ } | Select-Object -Unique; " +
        "foreach ($ruta in $rutas) { Get-ChildItem -LiteralPath $ruta -Recurse -Force -ErrorAction SilentlyContinue | " +
        "Where-Object { -not $_.PSIsContainer -and $_.LastWriteTime -lt $limite } | ForEach-Object { " +
        "try { $len = $_.Length; Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop; $n++; $bytes += $len } catch {} } }; " +
        "$r = @{ ok = $true; archivosBorrados = $n; bytesLiberados = $bytes; rutas = @($rutas) }"
      ), 'Limpiar temporales del usuario')],
      linux: (p, ctx) => [cmd('find',
        ['/tmp', '-maxdepth', '1', '-type', 'f', '-user', String(ctx.uid), '-mtime', '+' + p.antiguedadDias, '-print', '-delete'],
        'Limpiar temporales propios en /tmp')],
    },
    parsear: (salidas, p, ctx) => (ctx.plataforma === 'win32'
      ? jsonDe(salidas[0])
      : { ok: true, archivosBorrados: lineas(salidas[0]).length, ruta: '/tmp (solo archivos propios)' }),
    // No exponer nombres de archivos temporales en el resumen.
    resumir: (salidas, datos) => 'Archivos temporales borrados: ' +
      (datos && datos.archivosBorrados !== undefined ? datos.archivosBorrados : '?'),
  },
  {
    id: "analisis_rapido_defender", tipo: "reparacion", nombre: "Análisis rápido de Microsoft Defender",
    descripcion: "Ejecuta un análisis rápido de Microsoft Defender.",
    plataformas: ["win32"],
    riesgo: "bajo", requiereAdmin: true, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 3600000,
    verificacionSugerida: ["defender_estado"],
    advertencias: ["Puede tardar varios minutos y consumir CPU/disco mientras analiza."],
    parametros: {},
    comandos: {
      win32: () => [ps(psJsonOk(
        "if (-not (Get-Command Start-MpScan -ErrorAction SilentlyContinue)) { throw 'Start-MpScan no está disponible (Defender ausente o reemplazado).' }; " +
        "Start-MpScan -ScanType QuickScan -ErrorAction Stop; " +
        "$m = Get-MpComputerStatus -ErrorAction SilentlyContinue; " +
        "$r = @{ ok = $true; ultimoAnalisisRapido = if ($m -and $m.QuickScanEndTime) { $m.QuickScanEndTime.ToString('o') } else { $null } }"
      ), 'Análisis rápido de Defender')],
      linux: null,
      motivoLinux: 'Microsoft Defender no existe en Linux; no se asume ningún antivirus instalado.',
    },
    parsear: (salidas) => jsonDe(salidas[0]),
  },
  {
    id: "pagina_prueba_impresora", tipo: "reparacion", nombre: "Imprimir página de prueba",
    descripcion: "Envía la página de prueba a la impresora indicada (parámetro impresora, nombre validado).",
    plataformas: ["win32", "linux"],
    riesgo: "bajo", requiereAdmin: false, reinicio: "no",
    puntoRestauracion: false, timeoutMs: 120000,
    verificacionSugerida: ["impresoras_cola_spooler"],
    advertencias: [],
    parametros: {
      impresora: { tipo: "impresora", requerido: true, maxLongitud: 80, descripcion: "Nombre exacto de la impresora instalada." }
    },
    comandos: {
      win32: (p) => [ps(psJsonOk(
        "$imp = Get-CimInstance Win32_Printer -Filter \"Name='" + psEscape(p.impresora) + "'\" -ErrorAction SilentlyContinue; " +
        "if (-not $imp) { throw 'Impresora no encontrada.' }; " +
        "$res = $imp | Invoke-CimMethod -MethodName PrintTestPage -ErrorAction Stop; " +
        "if ($res.ReturnValue -ne 0) { throw ('PrintTestPage devolvió ' + $res.ReturnValue) }; " +
        "$r = @{ ok = $true; impresora = '" + psEscape(p.impresora) + "' }"
      ), 'Página de prueba')],
      linux: (p) => {
        // En CUPS el nombre no lleva espacios; se exige el formato de cola.
        if (!/^[A-Za-z0-9_.-]+$/.test(p.impresora)) {
          const e = new Error('En Linux el nombre de cola CUPS solo admite letras, números, guion, guion bajo y punto.');
          e.codigo = 'PARAMETRO_INVALIDO';
          throw e;
        }
        return [cmd('lp', ['-d', p.impresora, '/usr/share/cups/data/testprint'], 'Página de prueba (CUPS)')];
      },
    },
    parsear: (salidas, p, ctx) => (ctx.plataforma === 'win32'
      ? jsonDe(salidas[0])
      : { ok: true, impresora: p.impresora, nota: 'Requiere el archivo de prueba de CUPS en /usr/share/cups/data/testprint.' }),
  },
];

const TODOS = DIAGNOSTICOS.concat(REPARACIONES);

module.exports = {
  DIAGNOSTICOS: DIAGNOSTICOS,
  REPARACIONES: REPARACIONES,
  TODOS: TODOS,
  SERVICIOS_PERMITIDOS: SERVICIOS_PERMITIDOS,
  SERVICIOS_CLAVE_WIN: SERVICIOS_CLAVE_WIN,
  SERVICIOS_CLAVE_LINUX: SERVICIOS_CLAVE_LINUX,
  psEscape: psEscape,
  ps: ps,
  cmd: cmd,
};
