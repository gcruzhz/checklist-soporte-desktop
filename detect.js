// Detector de características del equipo (Checklist de Soporte 2.3.8).
// Devuelve el objeto del contrato de la colección Firestore `detectados`:
// { id, hostname, marca, modelo, serie, cpu, ramGB, discoGB, discoTipo, so,
//   tipo ('Laptop'|'Desktop'), mac, ip, ipTipo, redes,
//   detalles: { osFuente }, detectadoEn (ms), detectadoPor, usado }.
// ip es la IPv4 de la interfaz principal e ipTipo 'Estática' o 'Dinámica'
// (por el campo dhcp de la interfaz; en Windows con respaldo de
// PowerShell). Si el tipo no se puede determinar, solo va ip; si no hay
// IPv4, no van ni ip ni ipTipo.
// `detectadoPor` queda en '' aquí: lo rellena la app web con el técnico
// que inició sesión antes de llamar a window.Cloud.reportDetected().
// `id` sigue la misma regla que reportDetected(): la serie si existe,
// si no hostname + '-' + detectadoEn. Las series "de relleno" ("-", "None",
// "To be filled by O.E.M.", ...) se tratan como si no existieran.
// Si algún dato no se puede leer, se pone '' o 0: detect() nunca rompe.
//
// 2.3.1 añade detectChecks(): además de los datos del equipo, detecta
// puntos del checklist (software y hardware) que se pueden comprobar
// automáticamente en Windows con PowerShell/registro. Devuelve
// { checks, detalles, versiones } donde checks solo contiene ids de la
// plantilla actual (t3, t4, t6-t12, t18-t25) con valor true — o la cadena
// de la opción elegida en t8 ('Office 365' | 'LibreOffice') —, detalles
// trae las pistas que respaldan cada marca (último hotfix, antivirus, ...)
// y versiones trae { so, antivirus, chrome, esetAgent } solo con las que se pudieron
// determinar (si una no se determina, se omite).
// NUNCA se auto-marcan: t1, t2, t26 (físico, hay que ver el equipo)
// ni t13-t17 (datos del usuario). Si un chequeo
// no se puede determinar, el punto queda sin marcar: mejor no marcar
// que marcar mal. Cada chequeo tiene timeout y fallo silencioso.
// En Linux/Mac solo corre la parte multiplataforma (t3 por batería,
// t4 por serie, versiones.so por distro+release); los chequeos de
// Windows quedan sin determinar.
// 2.3.2: t12 (Invgate) ya es detectable (servicio, proceso, clave de
// desinstalación o carpeta en Program Files); t19 acepta Adobe Acrobat
// además de Reader (detalles.adobe = 'Acrobat' | 'Reader'); t22 acepta
// acceso directo .lnk de Alfaweb en el Escritorio; t24 busca los
// accesos 'hcweb' (o 'historia clínica') y 'gabinete'; detectMachine()
// añade discoTipo ('HDD' | 'SSD' | 'NVMe') desde diskLayout[0] e
// ip / ipTipo ('Estática' | 'Dinámica') de la interfaz principal;
// detectChecks() añade anydeskId (9-10 dígitos, vía AnyDesk.exe
// --get-id, con respaldo en service.conf/user.conf) y anydeskAlias
// (vía --get-alias o ad.anynet.alias) cuando AnyDesk está instalado.
// 2.3.3: machineId determinista (serie real o hostname + MAC) incluido
// en detectMachine() y usado como id del documento: antes el id era
// hostname + timestamp y cada detección creaba un documento nuevo, por
// lo que el equipo "desaparecía" del panel al detectarlo varias veces.
// getMachineId() se expone en main.js / preload.js como
// window.Desktop.getMachineId() -> Promise<string> (el teléfono lo usa
// para el bloqueo del botón por máquina). Accesos directos robustos:
// el Escritorio real se resuelve con PowerShell (Desktop y
// CommonDesktopDirectory) con respaldos %USERPROFILE%\Desktop,
// %USERPROFILE%\OneDrive\Desktop y Escritorio público; se escanean
// .lnk Y .url, por nombre y por destino (URL= en .url, cadenas del
// .lnk). Alfaprinter también cuenta como impresora instalada
// (Get-Printer, /alfa/i). Antivirus: selección entre varios productos
// (prefiere el habilitado/en tiempo real y nunca Defender si hay otro
// activo), emparejamiento nombre <-> desinstalación por nombre
// normalizado + publisher, y para ESET la versión se toma del registro
// (HKLM\SOFTWARE\ESET\ESET Security\CurrentVersion\Info\ProductVersion)
// o de egui.exe/ekrn.exe antes que de la desinstalación; la fuente queda
// en detalles.antivirusFuente. Si la versión no se determina con
// seguridad, versiones.antivirus lleva solo el nombre.
// 2.3.4: RAM en GiB (1024^3): un equipo con 16 GiB se detectaba como
// 17 GB porque se dividía entre 1e9 (decimal). El disco sigue en
// decimal (/1e9), que coincide con la etiqueta del fabricante.
// SO en Windows ya no viene de si.osInfo() (miente: kernel 10.0 y sin
// manifiesto reporta Windows 10 en un equipo con Windows 11): viene de
// Get-ComputerInfo, con respaldo en el registro
// (HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion) y, en último
// caso, si.osInfo() con la corrección por build (>= 22000 -> Windows 11).
// Aplica igual a detectMachine().so y a versiones.so en detectChecks().
// 2.3.5: el Escritorio real se resuelve además por el registro
// (HKCU\...\Explorer\User Shell Folders\Desktop, expandiendo
// %USERPROFILE% y demás variables) y por glob de carpetas
// '%USERPROFILE%\OneDrive*\Desktop' (en equipos corporativos OneDrive
// es 'OneDrive - <Empresa>', no 'OneDrive'), y se escanean TODAS las
// rutas que existan, no solo la primera. Patrones con espacio y
// variantes: t22 acepta 'Alfa Web', 'AlfaLab' y 'Alfa Lab' (pero NUNCA
// un nombre que case con /print/i, para que Alfaprinter no marque t22);
// t24 acepta 'HC Web' (con espacio) además de 'hcweb'/'historia' y
// sigue exigiendo historia Y gabinete (pueden ser archivos distintos).
// También se escanea %APPDATA%\Microsoft\Windows\Start Menu\Programs
// (Menú Inicio, un nivel de subcarpetas) para t22, t23 y t24. El match
// por destino (.url: línea URL=; .lnk: cadenas del binario) usa los
// mismos patrones. Diagnóstico en detalles: escritorioRutas (rutas de
// Escritorio realmente escaneadas) y atajosVistos (nº de .lnk/.url
// revisados en Escritorio + Menú Inicio); solo van cuando se escaneó
// al menos una ruta.
// 2.3.6: SO en Windows con las fuentes RÁPIDAS primero (el registro
// antes que Get-ComputerInfo, que es notoriamente lento y en la PC
// real de Gerardo moría por el timeout de 15 s): registro (con UBR) ->
// (Get-CimInstance Win32_OperatingSystem).Caption -> Get-ComputerInfo
// -> si.osInfo() con la corrección por build. La fuente que dio el
// nombre queda en detalles.osFuente ('registro' | 'cim' |
// 'computerinfo' | 'si'), igual en detectMachine().so y en
// versiones.so de detectChecks(). detectMachine() añade además redes:
// TODAS las interfaces con IPv4 no interna [{ nombre, ip, ipTipo }]
// (ipTipo 'Estática' | 'Dinámica' o '' si no se determina; en Windows
// con respaldo PowerShell Get-NetIPAddress + Get-NetIPInterface por
// InterfaceAlias). ip/ipTipo del adaptador principal NO cambian.
// 2.3.8: normalización 10 vs 11 POR BUILD en TODAS las fuentes del SO:
// en la PC de Gerardo (ROBIT5, Dell Pro 14) el registro decía
// ProductName 'Windows 10 Pro' con DisplayVersion '26H2' y
// CurrentBuildNumber 26300 (UBR 9711) — eso es Windows 11 (Windows 10
// nunca pasó de la 19045 ni tiene 26H2) — y la tarjeta mostraba
// 'Windows 10 Pro 26H2 (compilación 26300.9711)' con fuente 'registro'.
// La 2.3.6 solo corregía por build en la rama si.osInfo(); las tres
// fuentes PowerShell (registro, CIM, Get-ComputerInfo) devolvían el
// nombre tal cual, así que el 'Windows 10' mentiroso sobrevivía. Ahora
// parseOsVersion() normaliza con el build de su propia línea
// (build >= 22000 -> Windows 11, build < 22000 -> Windows 10,
// conservando edición, DisplayVersion y compilación) y, si una fuente
// viene sin build, resolveWindowsOsNameDetailed() contrasta el nombre
// con el build de si.osInfo() antes de darlo por bueno. Un nombre
// 'Windows 10' con build >= 22000 ya no puede sobrevivir en ninguna
// fuente. detalles.osFuente y 'SO detectado por:' no cambian.
// RAM instalada, no visible (2.3.8): en la misma PC ROBIT5 la RAM
// decía 15 GB con 16 GB instalados, porque mem.total es la memoria
// visible (descuenta lo reservado por hardware, aquí la gráfica
// integrada). Ahora se suman los módulos de si.memLayout() y, si viene
// vacío, mem.total se redondea al tamaño estándar más cercano
// (4, 8, 12, 16, 24, 32, 48, 64, 96, 128). El disco no cambia.
// Agente ESET Management Agent (2.3.8): se detecta por su clave de
// desinstalación (DisplayVersion), con respaldo en ERAAgent.exe y
// confirmación por el servicio EraAgentSvc o el proceso ERAAgent.exe;
// su versión va en versiones.esetAgent y NO afecta a t7 (no es
// antivirus). Si no está instalado, no va nada.
// 2.5.0 (Mantenimientos Preventivos): políticas de seguridad y usuario
// 'sistemas'. `net accounts` trae la política de contraseñas del
// dominio o local (duración máxima en días, longitud mínima, umbral de
// bloqueo); el bloqueo por inactividad viene de la directiva de grupo
// "Interactive logon: Machine inactivity limit"
// (HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\
// InactivityTimeoutSecs, segundos) o, si no está, del protector de
// pantalla (HKCU\Control Panel\Desktop\ScreenSaveTimeOut, segundos,
// solo si ScreenSaveActive es 1). El bloqueo efectivo es el menor de
// los dos valores presentes y mayores que 0 (el que se dispara
// primero). Get-LocalUser dice si existe la cuenta local 'sistemas' y
// además se revisa el perfil C:\Users\sistemas (Gerardo:
// "cuenta/perfil de Windows con el nombre de sistemas").
// Nada de esto lee contraseñas ni secretos: son valores de
// configuración del equipo, visibles para cualquier usuario que inicie
// sesión. Los resultados van en detalles.politicas
// { cambioDias, minLongitud, bloqueoIntentos, bloqueoSegundos,
//   cumpleCambio, cumpleLongitud, cumpleIntentos, cumpleBloqueo,
//   cumple } (solo si al menos un valor se pudo leer; sin dato no se
// escribe nada, nunca se inventa) y detalles.usuarioSistemas
// (booleano; solo si al menos una de las dos pruebas se pudo correr),
// con la fuente en detalles.politicasFuente /
// detalles.usuarioSistemasFuente. El cumplimiento usa los mismos
// umbrales que mantPoliticasCumple() en la app del teléfono (cambio
// <= 90 días, longitud >= 10, intentos <= 5, bloqueo >= 350 s), que
// los recalcula desde los valores crudos: el detector mide, la app
// decide. Ninguno de estos datos es un punto del checklist (no marca
// ningún t*). t9 además guarda detalles.impresora con el nombre de la
// primera impresora real (la app lo lee para el mantenimiento).
// 2.5.32: BitLocker (solo lectura, volumen del sistema) en
// detalles.bitlocker { disponible, activado (true|false|null),
// estadoProteccion, estadoVolumen, porcentajeCifrado, volumen, fuente,
// requiereAdmin, detalle } vía Get-BitLockerVolume con respaldo
// manage-bde -status; si no se puede verificar, activado=null (nunca se
// afirma apagado). Y limpiarMenuInicio(): quita anclados y
// recomendaciones de Windows 11 para el usuario actual, con respaldo
// recuperable, sin borrar programas ni archivos (ver más abajo).
'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const path = require('path');
const si = require('systeminformation');

function str(v) {
  return v === undefined || v === null ? '' : String(v);
}

async function safe(fn, fallback) {
  try {
    const v = await fn();
    return v === undefined || v === null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

// Los fabricantes y las VMs devuelven series "de relleno" ("-", "None",
// "To be filled by O.E.M.", ...). No son una serie real: tratarlas como
// ausentes evita que todos esos equipos colisionen en el mismo documento
// de Firestore (id = serie) y que el teléfono muestre "Serie: -".
const PLACEHOLDER_SERIALS = new Set([
  '',
  '-',
  'none',
  'n/a',
  'not applicable',
  'unknown',
  'default string',
  'system serial number',
  'to be filled by o.e.m.',
  'to be filled by o.e.m',
]);

function cleanSerial(v) {
  const s = str(v).trim();
  if (PLACEHOLDER_SERIALS.has(s.toLowerCase())) return '';
  if (/^[-–—_.\s]+$/.test(s)) return '';
  return s;
}

// machineId determinista (2.3.3): la serie real si existe y no es de
// relleno (reutiliza cleanSerial); si no, hostname + '-' + primera MAC
// no interna (sin ':' ni '-'). Sin serie ni MAC, solo el hostname; sin
// nada de eso, '' (detectMachine() cae entonces al timestamp como id).
// Con caché: en producción se llama sin argumentos y el valor se
// reutiliza; con overrides (pruebas o datos ya leídos por
// detectMachine()) no se cachea. Nunca cambia entre detecciones del
// mismo equipo: por eso sirve como id estable del documento en
// Firestore y como bloqueo del botón por máquina en el teléfono.
let cachedMachineId = '';
async function getMachineId(overrides = {}) {
  const hasOverrides =
    overrides &&
    (overrides.serial !== undefined ||
      overrides.hostname !== undefined ||
      overrides.mac !== undefined ||
      overrides.ifaces !== undefined);
  if (cachedMachineId && !hasOverrides) return cachedMachineId;
  const serie = cleanSerial(
    overrides.serial !== undefined
      ? overrides.serial
      : (await safe(() => si.system(), {})).serial
  );
  if (serie) {
    if (!hasOverrides) cachedMachineId = serie;
    return serie;
  }
  const hostname = str(
    overrides.hostname !== undefined
      ? overrides.hostname
      : (await safe(() => si.osInfo(), {})).hostname
  ).trim();
  let mac = str(overrides.mac || '').trim();
  if (!mac) {
    const ifaces = await safe(
      () =>
        overrides.ifaces !== undefined
          ? typeof overrides.ifaces === 'function'
            ? overrides.ifaces()
            : overrides.ifaces
          : si.networkInterfaces(),
      []
    );
    if (Array.isArray(ifaces)) {
      const ext = ifaces.find(
        (n) => n && !n.internal && n.mac && n.mac !== '00:00:00:00:00:00'
      );
      if (ext) mac = str(ext.mac);
    }
  }
  const macClean = mac.replace(/[:-]/g, '').trim();
  const id = hostname ? (macClean ? hostname + '-' + macClean : hostname) : macClean;
  if (!hasOverrides) cachedMachineId = id;
  return id;
}

// Tipo del disco principal (diskLayout[0]): 'NVMe' cuando interfaceType
// es NVMe o el tipo contiene NVMe; 'SSD' cuando el tipo es SSD;
// 'HDD' en cualquier otro caso con disco presente; '' sin disco.
function discoTipoFromDisk(disk) {
  if (!disk) return '';
  const type = str(disk.type);
  const iface = str(disk.interfaceType);
  if (/nvme/i.test(iface) || /nvme/i.test(type)) return 'NVMe';
  if (/ssd/i.test(type)) return 'SSD';
  return 'HDD';
}

// Tamaños estándar de RAM instalada (GiB) para el redondeo de respaldo.
const RAM_STANDARD_SIZES = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];

// RAM INSTALADA, no visible (2.3.8): en Windows mem.total es la memoria
// visible para el sistema (TotalVisibleMemorySize), que descuenta lo
// reservado por hardware — en ROBIT5 (Dell Pro 14, 16 GB instalados)
// la gráfica integrada reserva parte y mem.total da ~15.4 GiB, así que
// Math.round daba 15. La instalada es la suma de los módulos DIMM de
// si.memLayout(): si la lista no está vacía se suman sus tamaños.
// Si memLayout viene vacío (VMs, algunos equipos), mem.total se
// redondea al tamaño estándar más cercano (4, 8, 12, 16, 24, 32, 48,
// 64, 96, 128): 15.4 GiB -> 16. Fuera del rango de la lista (< 3 GiB
// o > 128 GiB) se usa Math.round directo. El disco NO cambia (sigue
// decimal, coincide con su etiqueta).
function ramGBFromMem(mem, memLayout) {
  if (Array.isArray(memLayout) && memLayout.length) {
    const total = memLayout.reduce((acc, m) => acc + (Number(m && m.size) || 0), 0);
    if (total > 0) return Math.round(total / 1073741824);
  }
  const total = Number(mem && mem.total) || 0;
  if (total <= 0) return 0;
  const gib = total / 1073741824;
  if (gib < 3 || gib > 128) return Math.round(gib);
  let best = RAM_STANDARD_SIZES[0];
  for (const s of RAM_STANDARD_SIZES) {
    if (Math.abs(gib - s) < Math.abs(gib - best)) best = s;
  }
  return best;
}

// overrides (gancho de pruebas; en producción se llama sin argumentos):
// { platform, ifaces: [...] | async () => [...], runPs: async (script) => stdout,
//   osInfo: {...} | async () => {...}, mem: {...}, memLayout: [...], disks: [...] }
// osInfo/mem/memLayout/disks permiten simular en pruebas un equipo Windows con
// valores de si.* que en esta VM Linux no se pueden producir (p. ej. una
// RAM de 16 GiB o un si.osInfo() que miente y dice Windows 10).
// En Windows, si la interfaz principal no trae el campo dhcp, se
// respalda con PowerShell (PS_IP_DHCP) para la interfaz que tiene la IP.
async function detectMachine(overrides = {}) {
  const detectadoEn = Date.now();
  const platform = overrides.platform || process.platform;
  const isWin = platform === 'win32';
  const runPs = overrides.runPs || runPowerShell;

  const system = await safe(() => si.system(), {});
  const osInfo =
    overrides.osInfo !== undefined
      ? typeof overrides.osInfo === 'function'
        ? await safe(overrides.osInfo, {})
        : overrides.osInfo
      : await safe(() => si.osInfo(), {});
  const cpuInfo = await safe(() => si.cpu(), {});
  const mem =
    overrides.mem !== undefined
      ? typeof overrides.mem === 'function'
        ? await safe(overrides.mem, {})
        : overrides.mem
      : await safe(() => si.mem(), {});
  // Módulos DIMM instalados (2.3.8: la RAM es la instalada, no la
  // visible; ver ramGBFromMem). En producción si.memLayout(). Si en
  // pruebas se simula mem pero no memLayout, NO se lee el real: el
  // mem simulado es la autoridad y memLayout se toma vacío (si no,
  // el memLayout real de esta VM contaminaría el caso simulado).
  const memLayout =
    overrides.memLayout !== undefined
      ? typeof overrides.memLayout === 'function'
        ? await safe(overrides.memLayout, [])
        : overrides.memLayout
      : overrides.mem !== undefined
        ? []
        : await safe(() => si.memLayout(), []);
  const disks =
    overrides.disks !== undefined
      ? typeof overrides.disks === 'function'
        ? await safe(overrides.disks, [])
        : overrides.disks
      : await safe(() => si.diskLayout(), []);
  const chassis = await safe(() => si.chassis(), {});
  const ifaces = await safe(
    () =>
      overrides.ifaces !== undefined
        ? typeof overrides.ifaces === 'function'
          ? overrides.ifaces()
          : overrides.ifaces
        : si.networkInterfaces(),
    []
  );

  const hostname = str(osInfo.hostname);
  const marca = str(system.manufacturer);
  const modelo = str(system.model);
  const serie = cleanSerial(system.serial);
  const cpu = str(cpuInfo.brand);
  const ramGB = ramGBFromMem(mem, memLayout); // instalada (memLayout) o estándar más cercano; 16 GiB -> 16, no 17 ni 15

  // Contrato: discoGB = Math.round(diskLayout[0].size / 1e9); 0 si no hay.
  // OJO: esta VM tiene dos discos (vdb 8 GB y vdd 161 GB); [0] es el de 8 GB.
  let discoGB = 0;
  if (Array.isArray(disks) && disks.length && disks[0] && disks[0].size > 0) {
    discoGB = Math.round(disks[0].size / 1e9);
  }
  const discoTipo = discoTipoFromDisk(Array.isArray(disks) && disks.length ? disks[0] : null);

  // SO: en Windows si.osInfo() puede mentir (kernel 10.0, sin manifiesto
  // las APIs reportan Windows 10 en un equipo con Windows 11), así que
  // el nombre viene de resolveWindowsOsNameDetailed (2.3.6): registro
  // primero (rápido), luego CimInstance, luego Get-ComputerInfo y, en
  // último caso, si.osInfo(). 2.3.8: TODAS las fuentes se normalizan
  // 10 vs 11 por build (el registro también miente: en ROBIT5 decía
  // 'Windows 10 Pro' con build 26300). En Linux/Mac sigue distro + release.
  // osFuente registra la fuente que dio el nombre ('registro' | 'cim' |
  // 'computerinfo' | 'si'; en Linux/Mac siempre 'si' cuando hay nombre).
  let so = [str(osInfo.distro), str(osInfo.release)].filter(Boolean).join(' ');
  let osFuente = '';
  if (isWin) {
    const res = await resolveWindowsOsNameDetailed(runPs, osInfo);
    so = res.nombre;
    osFuente = res.fuente;
  } else if (so) {
    osFuente = 'si';
  }
  const chassisType = str(chassis.type).toLowerCase();
  const tipo = chassisType === 'laptop' || chassisType === 'notebook' ? 'Laptop' : 'Desktop';

  let mac = '';
  if (Array.isArray(ifaces)) {
    const ext = ifaces.find(
      (n) => n && !n.internal && n.mac && n.mac !== '00:00:00:00:00:00'
    );
    if (ext) mac = str(ext.mac);
  }

  // redes (2.3.6): TODAS las interfaces con IPv4 no interna, con nombre
  // del adaptador, su IPv4 y si es estática o dinámica. Fuente: el campo
  // dhcp de systeminformation (true = dinámica, false = estática). En
  // Windows, si una interfaz no trae dhcp, respaldo con PowerShell
  // (Get-NetIPAddress + Get-NetIPInterface, emparejando por
  // InterfaceAlias, el nombre del adaptador). Si el tipo no se puede
  // determinar, ipTipo va ''; si no hay IPv4 usable, redes es [].
  let redes = listNetworks(ifaces);
  if (isWin && redes.some((r) => !r.ipTipo)) {
    try {
      const out = await withTimeout(runPs(PS_NET_IP_DHCP), CHECK_TIMEOUT_MS);
      const entries = parseNetIpDhcp(out);
      redes = redes.map((r) => {
        if (r.ipTipo) return r;
        const entry =
          entries.find((e) => str(e.alias).toLowerCase() === r.nombre.toLowerCase()) ||
          entries.find((e) => e.ip === r.ip);
        return entry && entry.dhcp !== null
          ? { nombre: r.nombre, ip: r.ip, ipTipo: ipTipoFromDhcp(entry.dhcp) }
          : r;
      });
    } catch (e) {
      /* ipTipo queda '' en las que no lo traían */
    }
  }

  // IP de la interfaz principal e ipTipo. SIN CAMBIO (compatibilidad):
  // la IP es la de la interfaz principal (ruta por defecto, si no la
  // primera no interna) y el tipo sale de su campo dhcp o, si no lo
  // trae, de redes (ya resuelto arriba). Si tampoco está, respaldo con
  // PowerShell (Get-NetIPInterface, Dhcp Enabled/Disabled) buscando por
  // la IP. Si el tipo no se puede determinar, solo va ip; si no hay
  // IPv4 usable, no van ni ip ni ipTipo.
  const primary = selectPrimaryInterface(ifaces);
  const ip = primary ? str(primary.ip4).trim() : '';
  let ipTipo = '';
  if (primary) {
    const redEntry = redes.find((r) => r.ip === ip);
    ipTipo = (redEntry && redEntry.ipTipo) || ipTipoFromDhcp(primary.dhcp);
  }
  if (ip && !ipTipo && isWin) {
    try {
      const out = await withTimeout(runPs(PS_IP_DHCP), CHECK_TIMEOUT_MS);
      const entry = parseIpDhcp(out).find((e) => e.ip === ip);
      if (entry) ipTipo = ipTipoFromDhcp(entry.dhcp);
    } catch (e) {
      /* solo ip, sin tipo */
    }
  }

  // machineId determinista (2.3.3): serie real o hostname + MAC. El id del
  // documento es el machineId: antes era hostname + timestamp y cada
  // detección creaba un documento nuevo (el equipo "desaparecía" del panel).
  const machineId = await getMachineId({ serial: serie, hostname, ifaces });
  const id = machineId || String(detectadoEn);

  return {
    id,
    machineId,
    hostname,
    marca,
    modelo,
    serie,
    cpu,
    ramGB,
    discoGB,
    discoTipo,
    so,
    tipo,
    mac,
    ...(ip ? { ip } : {}),
    ...(ipTipo ? { ipTipo } : {}),
    redes,
    ...(osFuente ? { detalles: { osFuente } } : {}),
    detectadoEn,
    detectadoPor: '',
    usado: false,
  };
}

// ---------------------------------------------------------------------------
// detectChecks(): puntos del checklist que se pueden comprobar en el equipo.
// ---------------------------------------------------------------------------

// Solo estos ids pueden salir de aquí. Cualquier otro (t1, t2, t5,
// t13-t17, t26, ...) se descarta en `mark()` aunque un chequeo lo intentara.
const ALLOWED_CHECK_IDS = new Set([
  't3', 't4',
  't6', 't7', 't8', 't9', 't10', 't11', 't12',
  't18', 't19', 't20', 't21', 't22', 't23', 't24', 't25',
]);

const CHECK_TIMEOUT_MS = 15000; // por chequeo; corren en paralelo
const HOTFIX_MAX_DAYS = 90; // t6: último hotfix dentro de 90 días

// Scripts de PowerShell (Windows). Cada uno devuelve texto simple, una
// línea por elemento, para que el parseo sea trivial y simulable en pruebas.
const PS_UNINSTALL = `Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object { $_.DisplayName }`;
const PS_HOTFIX = `Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1 | ForEach-Object { $_.InstalledOn.ToString('yyyy-MM-dd') }`;
const PS_ANTIVIRUS = `Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct -ErrorAction SilentlyContinue | ForEach-Object { "$($_.displayName)|$($_.productState)" }`;
const PS_HIBERBOOT = `(Get-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power' -Name HiberbootEnabled -ErrorAction SilentlyContinue).HiberbootEnabled`;
const PS_PRINTERS = `Get-Printer -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }`;
const PS_VPN_ADAPTERS = `Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { $_.InterfaceDescription }`;
const PS_PROCESSES = `Get-Process -ErrorAction SilentlyContinue | Select-Object -ExpandProperty ProcessName -Unique`;
// Desinstalación con versión y editor: "DisplayName|DisplayVersion|Publisher"
// por programa (sirve para versiones.antivirus, versiones.chrome y
// detalles.invgate; el Publisher ayuda a emparejar el antivirus de
// SecurityCenter2 con su clave, p. ej. ESET).
const PS_UNINSTALL_VERSIONS = `Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object { "$($_.DisplayName)|$($_.DisplayVersion)|$($_.Publisher)" }`;
// Servicios de Invgate: "Name|DisplayName|Status" (vacío si no hay agente).
const PS_SERVICES_INVGATE = `Get-Service *invgate* -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.DisplayName)|$($_.Status)" }`;
// SO (Windows, ÚLTIMO recurso entre las fuentes PowerShell, 2.3.6):
// "WindowsProductName|DisplayVersion|OsBuildNumber".
// DisplayVersion no lo da Get-ComputerInfo: se lee del registro
// (HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion). Get-ComputerInfo
// es notoriamente lento y en la PC real moría por el timeout de 15 s,
// por eso ya no va primero: solo se intenta si el registro y CIM
// fallaron o vinieron vacíos.
const PS_OS_VERSION = `$ci = Get-ComputerInfo -ErrorAction SilentlyContinue; $dv = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion' -Name DisplayVersion -ErrorAction SilentlyContinue).DisplayVersion; if ($ci) { "$($ci.WindowsProductName)|$dv|$($ci.OsBuildNumber)" }`;
// SO (Windows, PRIMERA fuente, 2.3.6): ProductName, DisplayVersion,
// CurrentBuildNumber y UBR leídos directamente del registro, sin
// Get-ComputerInfo (rápido: un solo Get-ItemProperty). Formato
// "Producto|DisplayVersion|Build|UBR" (UBR puede venir vacío); con UBR
// el nombre es 'Windows 11 Pro 26H2 (compilación 26200.6899)'.
const PS_OS_REGISTRY = `$p = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion' -ErrorAction SilentlyContinue); if ($p) { "$($p.ProductName)|$($p.DisplayVersion)|$($p.CurrentBuildNumber)|$($p.UBR)" }`;
// SO (Windows, segunda fuente, 2.3.6): Caption + BuildNumber de
// Win32_OperatingSystem. El campo de versión va vacío (DisplayVersion
// no existe aquí; el registro ya se intentó): mismo formato
// "Producto||Build" que parseOsVersion(), así da
// 'Microsoft Windows 11 Pro (compilación 26200)'.
const PS_OS_CIM = `$o = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue; if ($o) { "$($o.Caption)||$($o.BuildNumber)" }`;
// IP + DHCP por interfaz (Windows, respaldo cuando systeminformation no
// trae el campo dhcp): "IPAddress|Dhcp" con Dhcp Enabled/Disabled.
// Se une por ifIndex dentro del propio script, así la IP ya identifica
// la interfaz sin tener que casar nombres de adaptador.
const PS_IP_DHCP = `Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { $d = (Get-NetIPInterface -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).Dhcp; "$($_.IPAddress)|$d" }`;
// IP + DHCP por interfaz CON nombre del adaptador (Windows, 2.3.6):
// "InterfaceAlias|IPAddress|Dhcp" (Dhcp Enabled/Disabled). Sirve para
// rellenar redes cuando systeminformation no trae el campo dhcp: se
// empareja por InterfaceAlias (el nombre del adaptador, p. ej.
// 'Ethernet0' o 'Wi-Fi'). También se une por ifIndex dentro del script.
const PS_NET_IP_DHCP = `Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { $d = (Get-NetIPInterface -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).Dhcp; "$($_.InterfaceAlias)|$($_.IPAddress)|$d" }`;
// Ubicación de AnyDesk: "InstallLocation|DisplayIcon" de su clave de
// desinstalación (vacío si no está instalado por MSI/EXE).
const PS_ANYDESK_LOCATION = `Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' , 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*AnyDesk*' } | ForEach-Object { "$($_.InstallLocation)|$($_.DisplayIcon)" }`;
// Rutas reales del Escritorio (2.3.3): el Escritorio del usuario y el
// público. En equipos corporativos el Escritorio suele estar redirigido
// (p. ej. a OneDrive): [Environment]::GetFolderPath('Desktop') devuelve
// la ruta real, no %USERPROFILE%\Desktop. Devuelve dos líneas.
// 2.3.5: además se lee el registro User Shell Folders (PS_DESKTOP_REGISTRY,
// ahí es donde Windows guarda la redirección real, p. ej.
// '%USERPROFILE%\OneDrive - Grupo Lapi\Desktop') y se hace glob de
// carpetas '%USERPROFILE%\OneDrive*\Desktop' en JS; se escanean TODAS
// las rutas que existan, no solo la primera.
const PS_DESKTOP_PATHS = `[Environment]::GetFolderPath('Desktop'); [Environment]::GetFolderPath('CommonDesktopDirectory')`;
// Escritorio según el registro (2.3.5): el valor Desktop de
// HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell
// Folders suele venir con variables (%USERPROFILE%\OneDrive -
// <Empresa>\Desktop); el propio script lo expande con
// [Environment]::ExpandEnvironmentVariables, y expandEnvVars() en JS
// hace lo mismo por si llega sin expandir (o en pruebas). Una línea o vacío.
const PS_DESKTOP_REGISTRY = `$d = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders' -Name Desktop -ErrorAction SilentlyContinue).Desktop; if ($d) { [Environment]::ExpandEnvironmentVariables($d) }`;
// Versión de ESET desde su propio registro (2.3.3): ProductVersion de
// HKLM\SOFTWARE\ESET\ESET Security\CurrentVersion\Info (ruta
// confirmada en el foro de ESET y en AIDA64; también se prueba la
// variante 'ESET NOD32 Antivirus'). Es la fuente fiable de la versión
// del producto: la DisplayVersion de desinstalación no siempre coincide
// con la versión que muestra ESET. Devuelve la versión o vacío.
const PS_ESET_VERSION = `$v = (Get-ItemProperty 'HKLM:\\SOFTWARE\\ESET\\ESET Security\\CurrentVersion\\Info' -Name ProductVersion -ErrorAction SilentlyContinue).ProductVersion; if (-not $v) { $v = (Get-ItemProperty 'HKLM:\\SOFTWARE\\ESET\\ESET NOD32 Antivirus\\CurrentVersion\\Info' -Name ProductVersion -ErrorAction SilentlyContinue).ProductVersion }; $v`;
// Servicio del agente ESET Management Agent (2.3.8): EraAgentSvc.
// "Name|DisplayName|Status" (vacío si no está instalado). Es la
// confirmación de que el agente está presente, no la fuente de la
// versión (esa es la desinstalación o ERAAgent.exe).
const PS_SERVICES_ESET_AGENT = `Get-Service EraAgentSvc -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.DisplayName)|$($_.Status)" }`;
// Políticas de seguridad (2.5.0): directiva de grupo "Interactive
// logon: Machine inactivity limit" (segundos de inactividad antes de
// bloquear el equipo). Devuelve el número o vacío.
const PS_INACTIVITY_TIMEOUT = `(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name InactivityTimeoutSecs -ErrorAction SilentlyContinue).InactivityTimeoutSecs`;
// Protector de pantalla (2.5.0): "ScreenSaveActive|ScreenSaveTimeOut"
// (activo 1/0 y segundos antes de que salte el protector). Solo
// bloquea el equipo si el protector está activo.
const PS_SCREENSAVE = `$a = (Get-ItemProperty 'HKCU:\\Control Panel\\Desktop' -Name ScreenSaveActive -ErrorAction SilentlyContinue).ScreenSaveActive; $t = (Get-ItemProperty 'HKCU:\\Control Panel\\Desktop' -Name ScreenSaveTimeOut -ErrorAction SilentlyContinue).ScreenSaveTimeOut; "$a|$t"`;
// Cuenta local 'sistemas' (2.5.0): "Nombre|Enabled" (vacío si no
// existe la cuenta).
const PS_LOCAL_USER_SISTEMAS = `Get-LocalUser -Name 'sistemas' -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Enabled)" }`;

// Impresoras virtuales de Windows: no cuentan como "impresora configurada".
const VIRTUAL_PRINTER_RE = /microsoft print to pdf|microsoft xps document writer|onenote|\bfax\b|print to pdf/i;
// Clientes VPN conocidos (registro) y adaptadores VPN/TAP (red).
const VPN_CLIENT_RE = /cisco anyconnect|forticlient|openvpn|wireguard|globalprotect|palo alto/i;
const VPN_ADAPTER_RE = /vpn|tap-windows|wireguard|anyconnect|forticlient|globalprotect|fortinet|openvpn/i;

function splitLines(output) {
  return String(output || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

// --- Parsers (exportados para pruebas con salidas simuladas) ---

function parseUninstallNames(output) {
  return splitLines(output);
}

// Decodificación estándar de AntiVirusProduct.productState
// (root/SecurityCenter2): el número, en hex de 6 dígitos, se lee por
// pares — byte central 0x10 = protección en tiempo real activada,
// byte final 0x00 = definiciones al día. Ejemplos conocidos:
// 262144 (040000) desactivado y al día; 266240 (041000) activado y al
// día; 397312 (061000) activado y al día; 393216 (060000) desactivado
// y al día; 397568 (061100) activado y al día.
function decodeProductState(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return { enabled: false, upToDate: false };
  const hex = Math.floor(n).toString(16).padStart(6, '0');
  const stateByte = parseInt(hex.slice(2, 4), 16);
  const sigByte = parseInt(hex.slice(4, 6), 16);
  return {
    enabled: (stateByte & 0x10) !== 0,
    upToDate: sigByte === 0x00,
  };
}

// Líneas "Nombre|productState" -> [{ name, productState, enabled, upToDate }]
function parseAntivirusProducts(output) {
  return splitLines(output).map((line) => {
    const i = line.lastIndexOf('|');
    const name = i >= 0 ? line.slice(0, i).trim() : line;
    const productState = i >= 0 ? line.slice(i + 1).trim() : '';
    return { name, productState, ...decodeProductState(productState) };
  });
}

function parseHotfixDate(output) {
  const m = String(output || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : '';
}

function isHotfixRecent(dateStr, nowMs, maxDays) {
  if (!dateStr) return false;
  const t = Date.parse(dateStr + 'T00:00:00Z');
  if (!Number.isFinite(t)) return false;
  const days = (nowMs - t) / 86400000;
  return days >= 0 && days <= maxDays;
}

// HiberbootEnabled: '0' = inicio rápido desactivado; '1' = activado;
// '' (clave ausente) = no se puede determinar.
function parseHiberbootEnabled(output) {
  const s = String(output || '').trim();
  if (s === '0') return true;
  if (s === '1') return false;
  return null;
}

// --- Políticas de seguridad (2.5.0, Mantenimientos Preventivos) ---

// `net accounts` (política del dominio o local) en español o inglés.
// Devuelve { cambioDias, minLongitud, bloqueoIntentos } con null en lo
// que no se pueda leer (línea ausente o sin número). "Nunca"/"Never"
// no es un número: también va null.
function parseNetAccounts(output) {
  const s = String(output || '');
  const numAfter = (re) => {
    const m = s.match(re);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  };
  return {
    cambioDias: numAfter(
      /(?:duraci.n m.xima de la contrase.a \(d.as\)|maximum password age \(days\))\s*:\s*(\d+)/i
    ),
    minLongitud: numAfter(
      /(?:longitud m.nima de la contrase.a|minimum password length)\s*:\s*(\d+)/i
    ),
    bloqueoIntentos: numAfter(
      /(?:umbral de bloqueo|lockout threshold)\s*:\s*(\d+)/i
    ),
  };
}

// InactivityTimeoutSecs: solo el número (segundos) o vacío.
function parseInactivityTimeout(output) {
  const s = String(output || '').trim();
  if (/^\d+$/.test(s)) return Number(s);
  return null;
}

// Salida "ScreenSaveActive|ScreenSaveTimeOut": { active, timeout }
// (null en lo que venga vacío).
function parseScreenSave(output) {
  const s = String(output || '').trim();
  const m = s.match(/^(\d*)\|(\d*)$/);
  if (!m) return { active: null, timeout: null };
  const active = m[1] === '' ? null : m[1] !== '0';
  const timeout =
    m[2] === '' || !Number.isFinite(Number(m[2])) ? null : Number(m[2]);
  return { active, timeout };
}

// Get-LocalUser 'sistemas': "sistemas|True" (o "sistemas|False") o
// vacío si no existe la cuenta. Devuelve { existe, habilitada }.
function parseLocalUserSistemas(output) {
  const lines = splitLines(output);
  if (!lines.length) return { existe: false, habilitada: null };
  const parts = lines[0].split('|');
  const habilitada =
    parts.length > 1 ? /^true$/i.test(parts[1].trim()) : null;
  return { existe: true, habilitada };
}

// --- Directiva de grupo local, gpedit.msc (2.5.5) ---
//
// Gerardo: "Las directivas se revisan en gpedit.msc". El almacén de la
// directiva local es C:\Windows\System32\GroupPolicy\Machine\Registry.pol
// (equipo) y ...\User\Registry.pol (usuario), formato binario PReg:
// cabecera "PReg" + versión DWORD, luego entradas '[' + clave UTF-16LE
// + ';' + nombre de valor + ';' + tipo DWORD + ';' + tamaño DWORD +
// datos + ']'. Solo se leen los valores de directiva que le importan al
// detector; nunca contraseñas ni secretos.
const GPOL_VALUE_NAMES = ['InactivityTimeoutSecs', 'ScreenSaveTimeOut', 'ScreenSaveActive'];

function registryPolValue(type, data) {
  if (type === 4) return data.length >= 4 ? data.readUInt32LE(0) : null; // REG_DWORD
  if (type === 1 || type === 2) { // REG_SZ / REG_EXPAND_SZ
    const str = data.toString('utf16le').replace(/\0+$/, '');
    if (str === '') return null;
    const n = Number(str);
    return Number.isFinite(n) ? n : str;
  }
  if (type === 11) { // REG_QWORD
    try {
      const v = data.readBigUInt64LE(0);
      return v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : null;
    } catch (e) { return null; }
  }
  return null;
}

function parseRegistryPol(buf) {
  const out = {};
  if (!Buffer.isBuffer(buf) || buf.length < 8) return out;
  if (buf[0] !== 0x50 || buf[1] !== 0x52 || buf[2] !== 0x65 || buf[3] !== 0x67) return out; // "PReg"
  let off = 8;
  const readUtf16z = () => {
    let end = off;
    while (end + 1 < buf.length && !(buf[end] === 0 && buf[end + 1] === 0)) end += 2;
    const str = buf.toString('utf16le', off, end);
    off = end + 2;
    return str;
  };
  while (off < buf.length) {
    if (buf[off] !== 0x5b) break; // '['
    off += 1;
    readUtf16z(); // clave (no se necesita: el nombre de valor basta)
    if (buf[off] !== 0x3b) break; // ';'
    off += 1;
    const name = readUtf16z();
    if (buf[off] !== 0x3b) break;
    off += 1;
    if (off + 8 > buf.length) break;
    const type = buf.readUInt32LE(off); off += 4;
    const size = buf.readUInt32LE(off); off += 4;
    if (off + size > buf.length) break;
    const data = buf.subarray(off, off + size);
    off += size;
    if (buf[off] !== 0x5d) break; // ']'
    off += 1;
    if (GPOL_VALUE_NAMES.indexOf(name) >= 0) out[name] = registryPolValue(type, data);
  }
  return out;
}

// `secedit /export` (directivas de cuenta de gpedit: Configuración de
// seguridad): archivo .inf UTF-16LE con [System Access]
// MaximumPasswordAge, MinimumPasswordLength, PasswordComplexity,
// LockoutBadCount, LockoutDuration (minutos), ResetLockoutCount.
// LockoutDuration 0 = bloqueo hasta desbloqueo manual. MaximumPasswordAge
// -1 = nunca caduca (sin dato). Todo se convierte a las unidades del
// detector (días / segundos). La duración de bloqueo de cuenta va en
// lockoutSegundos, distinta de bloqueoSegundos (bloqueo por inactividad).
function parseSeceditInf(text) {
  const str = (Buffer.isBuffer(text) ? text.toString('utf16le') : String(text || '')).replace(/^\uFEFF/, '');
  const get = (name) => {
    const m = str.match(new RegExp('^\\s*' + name + '\\s*=\\s*(-?\\d+)', 'im'));
    return m ? Number(m[1]) : null;
  };
  const maxAge = get('MaximumPasswordAge');
  const lockMin = get('LockoutDuration');
  const resetMin = get('ResetLockoutCount');
  return {
    cambioDias: maxAge === null || maxAge < 0 ? null : maxAge,
    minLongitud: get('MinimumPasswordLength'),
    complejidad: get('PasswordComplexity'),
    bloqueoIntentos: get('LockoutBadCount'),
    lockoutSegundos: lockMin === null ? null : lockMin * 60,
    bloqueoManual: lockMin === 0,
    resetLockoutSegundos: resetMin === null ? null : resetMin * 60,
  };
}

// Cumplimiento de las políticas con los mismos umbrales que
// mantPoliticasCumple() en la app del teléfono (que los recalcula
// desde los valores crudos): cambio <= 90 días, longitud >= 10,
// intentos <= 5, bloqueo >= 350 s. Sin dato va null; `cumple` es true
// solo si todos los valores conocidos cumplen, false si alguno no
// cumple, null si no hay ningún valor. bloqueoManual (LockoutDuration 0
// en la directiva: la cuenta queda bloqueada hasta desbloqueo manual)
// hace cumpleBloqueo true sin importar los segundos.
function politicasCumple(p) {
  p = p || {};
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const cambio = num(p.cambioDias);
  const lon = num(p.minLongitud);
  const inten = num(p.bloqueoIntentos);
  const bloq = num(p.bloqueoSegundos);
  const manual = p.bloqueoManual === true;
  const cC = cambio === null ? null : cambio <= 90;
  const cL = lon === null ? null : lon >= 10;
  const cI = inten === null ? null : inten <= 5;
  const cB = manual ? true : (bloq === null ? null : bloq >= 350);
  const vals = [cC, cL, cI, cB].filter((v) => v !== null);
  return {
    cambioDias: cambio,
    minLongitud: lon,
    bloqueoIntentos: inten,
    bloqueoSegundos: bloq,
    bloqueoManual: manual,
    lockoutSegundos: num(p.lockoutSegundos),
    complejidad: num(p.complejidad),
    cumpleCambio: cC,
    cumpleLongitud: cL,
    cumpleIntentos: cI,
    cumpleBloqueo: cB,
    cumple: vals.length ? vals.every((v) => v === true) : null,
  };
}

function isVirtualPrinter(name) {
  return VIRTUAL_PRINTER_RE.test(String(name || ''));
}

function parsePrinters(output) {
  return splitLines(output).filter((n) => !isVirtualPrinter(n));
}

// Adaptadores VPN: se excluyen los "WAN Miniport" (miniports VPN del
// sistema, presentes en todo Windows aunque no haya VPN configurada).
function parseVpnAdapters(output) {
  return splitLines(output).filter(
    (d) => !/^\s*WAN Miniport/i.test(d) && VPN_ADAPTER_RE.test(d)
  );
}

// Patrones de accesos directos (2.3.5): con espacio y variantes.
// ALFAWEB_RE casa 'Alfaweb', 'Alfa Web', 'AlfaLab' y 'Alfa Lab'
// (Gerardo escribió 'alfalab web': el programa puede ser AlfaLab, no
// Alfaweb). HISTORIA_RE casa 'hcweb', 'HC Web' (con espacio) e
// 'historia (clínica)'. La exclusión /print/i NO va aquí: se aplica en
// scanDesktopEntries() y en la tarea t21/t22/t23, para que un archivo
// de Alfaprinter no marque t22.
const ALFAWEB_RE = /alfa\s*web|alfalab|alfa\s*lab/i;
const HISTORIA_RE = /hc\s*web|historia/i;

// Expande variables de entorno estilo Windows (%NOMBRE%) en una ruta,
// con el mapa vars { NOMBRE_MAYUSCULAS: valor }. Las que no se conocen
// se dejan tal cual (nunca se inventa una ruta). Sirve para el valor
// del registro User Shell Folders, que suele venir sin expandir.
function expandEnvVars(s, vars) {
  return str(s).replace(/%([^%]+)%/g, (m, name) => {
    const v = vars ? vars[String(name).toUpperCase()] : undefined;
    return v !== undefined && v !== '' ? v : m;
  });
}

// Accesos directos del escritorio: hace falta uno de historia clínica
// (o 'hcweb'/'HC Web', como se llaman en realidad los accesos) Y uno de
// gabinete. Cada patrón se busca por separado: los dos .lnk pueden ser
// archivos distintos (lo habitual) o el mismo si nombra los dos.
function parseDesktopShortcuts(names) {
  const lnk = (names || []).filter((n) => /\.lnk$/i.test(n));
  return {
    historia: lnk.some((n) => HISTORIA_RE.test(n)),
    gabinete: lnk.some((n) => /gabinete/i.test(n)),
  };
}

// Líneas "DisplayName|DisplayVersion|Publisher" -> [{ name, version, publisher }]
// (las líneas viejas de 2 campos, sin Publisher, siguen valiendo).
function parseUninstallVersions(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return {
      name: parts[0] || '',
      version: parts[1] || '',
      publisher: parts[2] || '',
    };
  });
}

// Nombre normalizado para emparejar: minúsculas, solo letras/números,
// un espacio entre palabras.
function normalizeName(v) {
  return str(v).toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Palabras genéricas que no distinguen un antivirus de otro.
const GENERIC_AV_WORDS = new Set([
  'antivirus', 'security', 'internet', 'protection', 'total', 'free',
  'pro', 'plus', 'premium', 'essential', 'endpoint', 'suite', 'software',
  'microsoft', 'windows',
]);

function avSignificantTokens(name) {
  return normalizeName(name).split(' ').filter((t) => t && !GENERIC_AV_WORDS.has(t));
}

// Puntuación de emparejamiento SecurityCenter2 <-> desinstalación:
// 100 nombre normalizado idéntico; 80 un nombre contiene al otro;
// 60 al menos 2 tokens significativos compartidos, o 1 solo cuando uno
// de los dos nombres tiene un único token significativo (p. ej.
// 'ESET Security' <-> 'ESET NOD32 Antivirus': solo comparten 'eset').
// +20 si el Publisher de la clave coincide con el fabricante del
// nombre de SecurityCenter2. Menos de 60 no es emparejamiento.
function scoreAntivirusMatch(scName, entry) {
  const want = normalizeName(scName);
  const got = normalizeName(entry && entry.name);
  if (!want || !got) return 0;
  if (want === got) return 100;
  if (got.includes(want) || want.includes(got)) return 80;
  const wantTokens = avSignificantTokens(scName);
  const gotTokens = avSignificantTokens(entry.name);
  const shared = wantTokens.filter((t) => gotTokens.includes(t));
  let score = 0;
  if (shared.length >= 2) score = 60;
  else if (shared.length === 1 && (wantTokens.length <= 1 || gotTokens.length <= 1)) score = 60;
  const pub = normalizeName(entry.publisher);
  const vendor = want.split(' ')[0] || '';
  if (pub && vendor && (pub.includes(vendor) || want.includes(pub.split(' ')[0] || ' '))) score += 20;
  return score;
}

// Mejor versión de desinstalación para un nombre de SecurityCenter2.
// Devuelve { version, source }: source es 'desinstalación' o '' cuando
// no hay emparejamiento fiable (mejor no poner versión que poner la de
// otro producto).
function findAntivirusVersion(scName, entries) {
  if (!scName || !Array.isArray(entries)) return { version: '', source: '' };
  let best = null;
  let bestScore = 0;
  for (const e of entries) {
    const score = scoreAntivirusMatch(scName, e);
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  if (!best || bestScore < 60) return { version: '', source: '' };
  return { version: str(best.version).trim(), source: 'desinstalación' };
}

function isWindowsDefenderName(name) {
  return /windows defender|microsoft defender/i.test(str(name));
}

// Entre varios antivirus de SecurityCenter2, prefiere el habilitado y
// al día; si hay varios, prefiere uno que NO sea Windows Defender (en
// un equipo con otro antivirus activo, Defender aparece pero no es el
// antivirus real). Si ninguno está habilitado/al día, prefiere un
// habilitado, luego uno que no sea Defender, luego el primero.
function selectAntivirusProduct(products) {
  if (!Array.isArray(products) || !products.length) return null;
  const active = products.filter((p) => p.enabled && p.upToDate);
  const pool = active.length ? active : products.filter((p) => p.enabled);
  const candidates = pool.length ? pool : products;
  const nonDefender = candidates.filter((p) => !isWindowsDefenderName(p.name));
  return nonDefender[0] || candidates[0];
}

// Contenido de un .url: la línea URL= (InternetShortcut). '' si no hay.
function parseUrlFile(text) {
  const m = String(text || '').match(/^URL\s*=\s*(.+?)\s*$/im);
  return m ? m[1].trim() : '';
}

// Cadenas imprimibles de un .lnk: el destino va como texto dentro del
// binario (ruta o URL). Best-effort: si no se puede leer, solo vale el
// nombre del archivo.
function extractLnkTargets(text) {
  return String(text || '')
    .split(/[\x00-\x1F\x7F]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
}

// Accesos directos ya resueltos: [{ name, target }] (.lnk o .url; target
// es la URL del .url o las cadenas del .lnk, '' si no se pudo leer).
// Match por nombre Y por destino. t24 exige historia Y gabinete (pueden
// ser archivos distintos); t22 Alfaweb (con las variantes de ALFAWEB_RE);
// t23 Alfaprinter por acceso.
// EXCLUSIÓN t22 (2.3.5): un acceso cuyo nombre o destino case con
// /print/i NO marca t22, aunque contenga 'alfa': un 'Alfaprinter.lnk'
// (o un 'Alfaweb Printer.lnk') es de la impresora, no de Alfaweb.
// parseDesktopShortcuts() se mantiene para compatibilidad (solo t24).
function scanDesktopEntries(entries) {
  const list = (entries || []).map((e) =>
    typeof e === 'string' ? { name: e, target: '' } : { name: str(e.name), target: str(e.target) }
  );
  const isShortcut = (n) => /\.(lnk|url)$/i.test(n);
  const hay = (re) =>
    list.some(
      (e) => isShortcut(e.name) && (re.test(e.name) || (e.target && re.test(e.target)))
    );
  const hayAlfaweb = () =>
    list.some((e) => {
      if (!isShortcut(e.name)) return false;
      const hit =
        ALFAWEB_RE.test(e.name) || (e.target && ALFAWEB_RE.test(e.target));
      if (!hit) return false;
      return !/print/i.test(e.name) && !(e.target && /print/i.test(e.target));
    });
  return {
    historia: hay(HISTORIA_RE),
    gabinete: hay(/gabinete/i),
    alfaweb: hayAlfaweb(),
    alfaprinter: hay(/alfaprinter/i),
  };
}

// Versión de ESET desde su registro: una línea con forma N.N[.N[.N]];
// '' si no hay ninguna (nunca se inventa una versión).
function parseEsetRegistryVersion(output) {
  const line = String(output || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean) || '';
  return /^\d+\.\d+(\.\d+){0,2}$/.test(line) ? line : '';
}

// Versión del ESET Management Agent en desinstalación (2.3.8): la
// entrada con DisplayName 'ESET Management Agent' y su DisplayVersion.
// '' si no está instalado o la versión no tiene forma N[.N...] (nunca
// se inventa una versión).
function findEsetAgentVersion(entries) {
  if (!Array.isArray(entries)) return '';
  const e = entries.find((x) => /eset management agent/i.test(String((x && x.name) || '')));
  if (!e) return '';
  const v = str(e.version).trim();
  return /^\d+(\.\d+)*$/.test(v) ? v : '';
}

// Busca en la lista de desinstalación la versión de un programa por nombre:
// coincidencia exacta (sin distinguir mayúsculas) o que un nombre contenga
// al otro. Devuelve la versión o '' si no hay entrada o no tiene versión.
function findUninstallVersion(name, entries) {
  if (!name || !Array.isArray(entries)) return '';
  const want = String(name).trim().toLowerCase();
  if (!want) return '';
  const exact = entries.find((e) => String(e.name || '').trim().toLowerCase() === want);
  if (exact) return str(exact.version).trim();
  const contained = entries.find((e) => {
    const n = String(e.name || '').trim().toLowerCase();
    return n && (n.includes(want) || want.includes(n));
  });
  return contained ? str(contained.version).trim() : '';
}

// Líneas "Name|DisplayName|Status" de Get-Service *invgate*.
function parseInvgateServices(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { name: parts[0] || '', displayName: parts[1] || '', status: parts[2] || '' };
  });
}

// Línea "WindowsProductName|DisplayVersion|OsBuildNumber[|UBR]" ->
// 'Windows 11 Pro 26H2 (compilación 26200)' o, con UBR distinto de 0,
// 'Windows 11 Pro 26H2 (compilación 26200.6899)'. Las partes que falten
// se omiten; sin nombre de producto devuelve { nombre: '', build: 0 }.
// 2.3.8: el nombre se NORMALIZA por el número de compilación (build):
// las fuentes mienten en Windows 11 (ProductName del registro, Caption
// de Win32_OperatingSystem y WindowsProductName de Get-ComputerInfo
// pueden decir 'Windows 10' en un Windows 11 real). Build >= 22000 es
// Windows 11 y build < 22000 es Windows 10, así que un 'Windows 10 Pro'
// con build 26300 sale como 'Windows 11 Pro' (la edición — Pro/Home —
// y DisplayVersion/compilación se conservan).
function parseOsVersionDetailed(output) {
  const parts = String(output || '').split('|').map((p) => p.trim());
  const product = parts[0] || '';
  if (!product) return { nombre: '', build: 0 };
  const displayVersion = parts[1] || '';
  let build = parts[2] || '';
  const ubr = parts[3] || '';
  let out = product;
  if (displayVersion) out += ' ' + displayVersion;
  if (build) {
    if (ubr && ubr !== '0') build += '.' + ubr;
    out += ' (compilación ' + build + ')';
  }
  const buildNum = parseInt(parts[2] || '', 10);
  const b = Number.isFinite(buildNum) && buildNum > 0 ? buildNum : 0;
  return { nombre: fixWindowsOsName(out, b), build: b };
}

// Envoltorio compatible: solo el nombre (ya normalizado por build).
function parseOsVersion(output) {
  return parseOsVersionDetailed(output).nombre;
}

// --- SO en Windows (2.3.4): Get-ComputerInfo / registro / build ---

// Build de Windows desde si.osInfo(): el campo build directo, o el
// último segmento numérico de release ('10.0.26200' -> 26200). 0 si no
// se puede determinar.
function windowsBuildFromOsInfo(osInfo) {
  if (!osInfo) return 0;
  const b = parseInt(str(osInfo.build).trim(), 10);
  if (Number.isFinite(b) && b > 0) return b;
  const rel = str(osInfo.release);
  const m = rel.match(/(\d+)\s*$/);
  if (m) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n)) return n;
  }
  const m2 = rel.match(/(\d{5,})/);
  return m2 ? parseInt(m2[1], 10) : 0;
}

// Normalización 10 vs 11 por número de compilación (2.3.8): la verdad
// de fondo es el build, no el nombre — en Windows 11 las fuentes
// (registro, CIM, Get-ComputerInfo, si.osInfo) pueden seguir diciendo
// 'Windows 10' por compatibilidad. Build >= 22000 es Windows 11:
// 'Windows 10 Pro' -> 'Windows 11 Pro' (la edición se conserva).
// Build > 0 y < 22000 es Windows 10: un 'Windows 11' con ese build
// baja a 'Windows 10'. Sin build (0 o no numérico) el nombre queda
// tal cual, porque no hay con qué contrastarlo.
function fixWindowsOsName(name, build) {
  const s = str(name);
  const b = Number(build);
  if (Number.isFinite(b) && b >= 22000) {
    if (/windows 10/i.test(s)) return s.replace(/windows 10/i, 'Windows 11');
  } else if (Number.isFinite(b) && b > 0) {
    if (/windows 11/i.test(s)) return s.replace(/windows 11/i, 'Windows 10');
  }
  return s;
}

// Nombre del SO en Windows, con las fuentes en orden (2.3.6: las
// RÁPIDAS primero, porque Get-ComputerInfo es notoriamente lento y
// puede morir por el timeout de 15 s en la PC real):
// 1) registro directo (PS_OS_REGISTRY: ProductName + DisplayVersion +
//    CurrentBuildNumber + UBR),
// 2) (Get-CimInstance Win32_OperatingSystem).Caption (+ BuildNumber),
// 3) Get-ComputerInfo + DisplayVersion del registro (PS_OS_VERSION),
// 4) si.osInfo() con la corrección por build.
// 2.3.8: TODAS las fuentes se normalizan 10 vs 11 por build
// (parseOsVersionDetailed usa el build de la propia línea; si una
// fuente trae nombre pero no build, se contrasta con el build de
// si.osInfo() antes de dar el nombre por bueno). La 2.3.6 solo
// corregía la rama si.osInfo(): ese era el hueco — el registro, el CIM
// y Get-ComputerInfo devolvían 'Windows 10' tal cual en un Win11.
// osInfoOrProvider es el objeto ya leído de si.osInfo() (detectMachine)
// o una función que lo devuelve (detectChecks, solo se llama si hacen
// falta las tres fuentes de PowerShell o si una viene sin build).
// Devuelve { nombre, fuente }, con fuente 'registro' | 'cim' |
// 'computerinfo' | 'si' (o '' si ninguna fuente da un nombre). Si una
// fuente falla o viene vacía, se pasa a la siguiente sin romper nada.
async function resolveWindowsOsNameDetailed(runPs, osInfoOrProvider) {
  // osInfo se lee perezosamente y una sola vez: solo hace falta si una
  // fuente PowerShell da nombre sin build, o si fallan las tres.
  let osInfoCache = null;
  let osInfoRead = false;
  const readOsInfo = async () => {
    if (osInfoRead) return osInfoCache;
    osInfoRead = true;
    try {
      osInfoCache =
        typeof osInfoOrProvider === 'function'
          ? await osInfoOrProvider()
          : osInfoOrProvider;
    } catch (e) {
      osInfoCache = null;
    }
    return osInfoCache;
  };
  // Una fuente PowerShell: { nombre, build } ya normalizado por su
  // propio build. Si la fuente trae nombre pero no build
  // (CurrentBuildNumber/BuildNumber/OsBuildNumber vacío), se contrasta
  // con el build de si.osInfo(): un 'Windows 10' sin build propio pero
  // con build >= 22000 en si.osInfo() es Windows 11.
  const tryPs = async (script, fuente) => {
    const out = await withTimeout(runPs(script), CHECK_TIMEOUT_MS);
    const det = parseOsVersionDetailed(out);
    if (!det.nombre) return null;
    if (!det.build) {
      const osInfo = await readOsInfo();
      const b = windowsBuildFromOsInfo(osInfo);
      if (b > 0) det.nombre = fixWindowsOsName(det.nombre, b);
    }
    return { nombre: det.nombre, fuente };
  };
  try {
    const v = await tryPs(PS_OS_REGISTRY, 'registro');
    if (v) return v;
  } catch (e) {
    /* siguiente fuente */
  }
  try {
    const v = await tryPs(PS_OS_CIM, 'cim');
    if (v) return v;
  } catch (e) {
    /* siguiente fuente */
  }
  try {
    const v = await tryPs(PS_OS_VERSION, 'computerinfo');
    if (v) return v;
  } catch (e) {
    /* siguiente fuente */
  }
  const osInfo = await readOsInfo();
  const base = [str(osInfo && osInfo.distro), str(osInfo && osInfo.release)]
    .filter(Boolean)
    .join(' ');
  const nombre = fixWindowsOsName(base, windowsBuildFromOsInfo(osInfo));
  return { nombre, fuente: nombre ? 'si' : '' };
}

// Envoltorio compatible: solo el nombre (sin la fuente).
async function resolveWindowsOsName(runPs, osInfoOrProvider) {
  return (await resolveWindowsOsNameDetailed(runPs, osInfoOrProvider)).nombre;
}

// Versión de un archivo (FileVersion de chrome.exe): primera línea con
// forma N.N.N.N; '' si no hay ninguna.
function parseFileVersion(output) {
  const m = String(output || '').match(/(\d+\.\d+\.\d+\.\d+)/);
  return m ? m[1] : '';
}

// --- IP: interfaz principal y estática/dinámica (exportados para pruebas) ---

// ¿IPv4 usable? Cuatro octetos, sin loopback (127.x) ni 0.0.0.0.
function isUsableIpv4(v) {
  const s = str(v).trim();
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return false;
  if (s === '0.0.0.0' || s.startsWith('127.')) return false;
  return s.split('.').every((o) => Number(o) <= 255);
}

// Interfaz principal: la marcada default: true con IPv4 usable; si no hay
// ninguna marcada, la primera no interna con IPv4 usable. null si no hay.
function selectPrimaryInterface(ifaces) {
  if (!Array.isArray(ifaces)) return null;
  const usable = ifaces.filter((n) => n && isUsableIpv4(n.ip4) && !n.internal);
  if (!usable.length) return null;
  return usable.find((n) => n.default === true) || usable[0];
}

// dhcp true = dinámica, false = estática; cualquier otro valor -> ''.
function ipTipoFromDhcp(dhcp) {
  if (dhcp === true) return 'Dinámica';
  if (dhcp === false) return 'Estática';
  return '';
}

// Líneas "IPAddress|Dhcp" de PS_IP_DHCP -> [{ ip, dhcp: true|false|null }]
// (Dhcp es Enabled/Disabled en Get-NetIPInterface).
function parseIpDhcp(output) {
  return splitLines(output).map((line) => {
    const i = line.lastIndexOf('|');
    const ip = i >= 0 ? line.slice(0, i).trim() : line;
    const raw = i >= 0 ? line.slice(i + 1).trim().toLowerCase() : '';
    return {
      ip,
      dhcp: raw === 'enabled' ? true : raw === 'disabled' ? false : null,
    };
  });
}

// Líneas "InterfaceAlias|IPAddress|Dhcp" de PS_NET_IP_DHCP ->
// [{ alias, ip, dhcp: true|false|null }]. Solo valen las líneas con
// IPv4 usable en el segundo campo (las de 2 campos del script viejo y
// las IPs no usables se descartan).
function parseNetIpDhcp(output) {
  return splitLines(output)
    .map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length !== 3 || !isUsableIpv4(parts[1])) return null;
      const raw = parts[2].toLowerCase();
      return {
        alias: parts[0],
        ip: parts[1],
        dhcp: raw === 'enabled' ? true : raw === 'disabled' ? false : null,
      };
    })
    .filter(Boolean);
}

// Todas las interfaces con IPv4 usable (no interna):
// [{ nombre, ip, ipTipo }] con nombre = iface de systeminformation
// (Ethernet, Wi-Fi, ...), ip la IPv4 e ipTipo 'Estática' | 'Dinámica'
// o '' si el campo dhcp no viene. El orden es el de networkInterfaces().
function listNetworks(ifaces) {
  if (!Array.isArray(ifaces)) return [];
  return ifaces
    .filter((n) => n && !n.internal && isUsableIpv4(n.ip4))
    .map((n) => ({
      nombre: str(n.iface).trim(),
      ip: str(n.ip4).trim(),
      ipTipo: ipTipoFromDhcp(n.dhcp),
    }));
}

// --- AnyDesk: ID (9-10 dígitos) y alias (exportados para pruebas) ---

// Salida de `AnyDesk.exe --get-id`: solo el número, normalmente 9
// dígitos (los hay de 10). Si viene con texto alrededor, se toma la
// primera secuencia de 9-10 dígitos; si no hay ninguna, '' (nunca se
// inventa un número).
function parseAnydeskId(output) {
  const s = String(output || '').trim();
  if (/^\d{9,10}$/.test(s)) return s;
  const m = s.match(/\b\d{9,10}\b/);
  return m ? m[0] : '';
}

// Salida de `AnyDesk.exe --get-alias`: alias tipo 'equipo@ad' (nombre
// + espacio de nombres). Solo se acepta un token sin espacios con '@';
// si no, ''.
function parseAnydeskAlias(output) {
  const s = String(output || '').trim().split(/\r?\n/)[0].trim();
  return /^\S+@\S+$/.test(s) ? s : '';
}

// Líneas "InstallLocation|DisplayIcon" de PS_ANYDESK_LOCATION.
function parseAnydeskLocations(output) {
  return splitLines(output).map((line) => {
    const i = line.lastIndexOf('|');
    return {
      installLocation: i >= 0 ? line.slice(0, i).trim() : '',
      displayIcon: i >= 0 ? line.slice(i + 1).trim() : line,
    };
  });
}

// Contenido de service.conf / user.conf / system.conf de AnyDesk:
// ad.anynet.id=<9-10 dígitos> y ad.anynet.alias=<nombre>@<espacio>.
// Devuelve { id, alias } con '' en lo que no aparezca.
function parseAnydeskConf(text) {
  const s = String(text || '');
  const idMatch = s.match(/^ad\.anynet\.id\s*=\s*(\d{9,10})\s*$/im);
  const aliasMatch = s.match(/^ad\.anynet\.alias\s*=\s*(\S+)\s*$/im);
  const alias = aliasMatch ? aliasMatch[1].trim() : '';
  return {
    id: idMatch ? idMatch[1] : '',
    alias: /^\S+@\S+$/.test(alias) ? alias : '',
  };
}

// --- AnyDesk: conectar (277) ---
// Valida el ID (9-10 dígitos, como parseAnydeskId). Devuelve true
// solo con 9 o 10 dígitos exactos (sin letras ni espacios; los
// espacios y guiones se ignoran antes de validar).
function validarAnydeskId(id) {
  return /^\d{9,10}$/.test(String(id || '').replace(/\D/g, ''));
}

// Lanza AnyDesk con el ID (277). deps inyectables para pruebas:
// { platform, execFile, openExternal }. En Windows intenta
// AnyDesk.exe <id> y cae al esquema anydesk:<id>; fuera de Windows
// va directo al esquema. Si nada abre (openExternal devuelve false
// o falla), error claro de que AnyDesk no está instalado. Nunca
// ejecuta nada con el ID como shell (execFile sin shell, con el ID
// como argumento único ya validado).
async function conectarAnydesk(id, deps) {
  const d = String(id || '').replace(/\D/g, '');
  if (!validarAnydeskId(d)) throw new Error('ID de AnyDesk inválido: deben ser 9 o 10 dígitos.');
  const dep = deps || {};
  const platform = dep.platform || process.platform;
  const openExternal = dep.openExternal;
  const execFileFn = dep.execFile;
  if (platform === 'win32' && execFileFn) {
    try {
      await new Promise((resolve, reject) => {
        execFileFn('AnyDesk.exe', [d], { windowsHide: true }, (err) => (err ? reject(err) : resolve()));
      });
      return { metodo: 'exe', id: d };
    } catch (e) { /* cae al esquema anydesk:<id> */ }
  }
  try {
    if (!openExternal) throw new Error('sin-openExternal');
    const ok = await openExternal('anydesk:' + d);
    if (ok === false) throw new Error('openExternal devolvió false');
    return { metodo: 'url', id: d };
  } catch (e) {
    throw new Error('AnyDesk no está instalado en esta PC.');
  }
}

// DisplayIcon suele venir como 'C:\...\AnyDesk.exe,0': quita comillas y
// el sufijo ',N' para quedarse con la ruta del exe.
function cleanDisplayIcon(v) {
  let s = str(v).trim().replace(/^"(.*)"$/, '$1');
  s = s.replace(/,\d+$/, '');
  return s;
}

// ospp.vbs /dstatus: activado solo si aparece "LICENSE STATUS: ---LICENSED---".
function parseOsppLicensed(output) {
  return /LICENSE STATUS:\s*---LICENSED---/i.test(String(output || ''));
}


// --- BitLocker (282, corregido en 283): SOLO LECTURA, volumen del
// sistema. Tres vías en orden: Get-BitLockerVolume, CIM
// (Win32_EncryptableVolume, root\cimv2\security\
// microsoftvolumeencryption) y respaldo manage-bde -status.
// Resultado estructurado y sincronizable (detalles.bitlocker):
// { disponible, activado: true|false|null, estadoProteccion:
// 'activada'|'desactivada'|'desconocida', estadoVolumen:
// 'cifrado'|'descifrado'|'cifrando'|'descifrando'|'desconocido',
// porcentajeCifrado: número|null, volumen: 'C:', fuente,
// requiereAdmin: bool, motivo: ''|'sinPermisos'|'sinBitLocker'|'error',
// elevado: true|false|null, detalle: string }
// activado=null cuando no se pudo verificar: nunca se afirma apagado.
//
// 283 (reporte en PC real: «requiere administrador» AUN ejecutando como
// administrador). Causas que la 282 no distinguía y etiquetaba todas
// como falta de admin:
//  1) La regex de admin (/administrat|denied|.../) coincidía con
//     cualquier texto que mencionara «administrador» — p. ej. la NOTA
//     de manage-bde («debe tener privilegios de administrador») que
//     acompaña también a errores de otra causa (edición Home sin
//     BitLocker completo, servicio detenido, política) — y el flujo
//     convertía eso en el mensaje genérico «requiere administrador»
//     perdiendo el error real.
//  2) Edición Home: no trae el cmdlet Get-BitLockerVolume y
//     manage-bde responde error aunque haya admin; la 282 lo
//     reportaba como falta de permisos.
//  3) La salida de manage-bde en español llega en página de códigos
//     OEM y Node la decodifica como UTF-8: «protección/conversión»
//     llegan con mojibake y las regex con acento fallaban (solo el
//     porcentaje, sin acento, salvaba el parseo).
// Corrección: cada script de PowerShell reporta si el proceso va
// ELEVADO de verdad (IsInRole Administrator) y la clasificación final
// usa ese dato: «requiere administrador» (motivo sinPermisos) solo si
// NO va elevado (o no se sabe y el error es de acceso denegado); si va
// elevado y aun así falla, el motivo es sinBitLocker (cmdlet/namespace
// ausentes, característica no disponible) o error con el detalle real.
// El parseo de manage-bde es independiente del idioma y de acentos:
// normaliza diacríticos/mojibake y cae al porcentaje numérico.
const PS_ELEVADO = `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)`;
const PS_BITLOCKER = `$elev = ${PS_ELEVADO}; try { if (-not (Get-Command Get-BitLockerVolume -ErrorAction SilentlyContinue)) { "BITLOCKER|NO-CMDLET|ELEV=$elev" } else { $v = Get-BitLockerVolume -MountPoint $env:SystemDrive -ErrorAction Stop; "BITLOCKER|$($v.MountPoint)|$($v.VolumeStatus)|$($v.ProtectionStatus)|$($v.EncryptionPercentage)|$($v.EncryptionMethod)|ELEV=$elev" } } catch { "BITLOCKER|ERROR|$($_.Exception.Message)|ELEV=$elev" }`;
const PS_BITLOCKER_CIM = `$elev = ${PS_ELEVADO}; try { $v = Get-CimInstance -Namespace 'root\\cimv2\\security\\microsoftvolumeencryption' -ClassName Win32_EncryptableVolume -ErrorAction Stop | Where-Object { $_.DriveLetter -eq $env:SystemDrive } | Select-Object -First 1; if (-not $v) { "BITLOCKER-CIM|SIN-VOLUMEN|ELEV=$elev" } else { $cs = Invoke-CimMethod -InputObject $v -MethodName GetConversionStatus -ErrorAction Stop; "BITLOCKER-CIM|$($v.DriveLetter)|$($cs.ConversionStatus)|$($v.ProtectionStatus)|$($cs.EncryptionPercentage)|ELEV=$elev" } } catch { "BITLOCKER-CIM|ERROR|$($_.Exception.Message)|ELEV=$elev" }`;
function bitlockerNoVerificado(detalle, requiereAdmin, fuente, motivo, elevado) {
  return {
    disponible: false,
    activado: null,
    estadoProteccion: 'desconocida',
    estadoVolumen: 'desconocido',
    porcentajeCifrado: null,
    volumen: '',
    fuente: fuente || '',
    requiereAdmin: !!requiereAdmin,
    motivo: motivo || (requiereAdmin ? 'sinPermisos' : 'error'),
    elevado: elevado === true || elevado === false ? elevado : null,
    detalle: detalle || 'no se pudo verificar',
  };
}
// Solo acceso denegado de verdad; ya NO basta que el texto mencione
// «administrador» (la nota de manage-bde lo menciona siempre).
function bitlockerAccesoDenegado(texto) {
  return /0x80070005|access is denied|acceso denegado|access.*denied|denied.*access|se denego el acceso|privilegios de administrador|administrator privileges are required|administrative rights|requiere.*administrador|requires elevation|elevacion requerida/i.test(bitlockerSinAcentos(texto));
}
function bitlockerRequiereAdmin(texto) {
  return bitlockerAccesoDenegado(texto);
}
function bitlockerSinBitLocker(texto) {
  return /no esta disponible|not available|no disponible|not supported|no es compatible|no se admite|0x80310000|feature.*not.*(available|installed)|caracteristica.*no|namespace.*(invalid|no valido)|invalid namespace|clase no valida|invalid class/i.test(bitlockerSinAcentos(texto));
}
// Quita acentos y el carácter de reemplazo del mojibake OEM->UTF-8
// para comparar palabras clave en cualquier idioma/codificación.
function bitlockerSinAcentos(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\ufffd/g, '');
}
function bitlockerElevadoDe(texto) {
  const m = String(texto || '').match(/ELEV=(true|false|1|0)/i);
  if (!m) return null;
  return /^(true|1)$/i.test(m[1]);
}
function bitlockerMotivoError(msg, elevado) {
  if (bitlockerSinBitLocker(msg)) return 'sinBitLocker';
  if (bitlockerAccesoDenegado(msg)) return elevado === true ? 'error' : 'sinPermisos';
  return 'error';
}
function parseBitLockerOutput(output) {
  const lines = splitLines(output);
  const line = lines.find((l) => l.indexOf('BITLOCKER|') === 0);
  if (!line) return bitlockerNoVerificado('sin respuesta de Get-BitLockerVolume', false, 'Get-BitLockerVolume', 'error', bitlockerElevadoDe(output));
  const elevado = bitlockerElevadoDe(line);
  const parts = line.split('|');
  if (parts[1] === 'NO-CMDLET') return bitlockerNoVerificado('Get-BitLockerVolume no está disponible', false, 'Get-BitLockerVolume', 'sinBitLocker', elevado);
  if (parts[1] === 'ERROR') {
    const msg = parts.slice(2).join('|').replace(/\|?ELEV=(true|false|1|0)\s*$/i, '').trim();
    const motivo = bitlockerMotivoError(msg, elevado);
    return bitlockerNoVerificado(msg || 'error al leer BitLocker', motivo === 'sinPermisos', 'Get-BitLockerVolume', motivo, elevado);
  }
  const volumen = str(parts[1]).trim();
  const volumeStatus = str(parts[2]).trim();
  const protectionStatus = str(parts[3]).trim();
  const pctRaw = str(parts[4]).trim().replace(',', '.');
  const pct = pctRaw === '' ? null : Number(pctRaw);
  const porcentajeCifrado = pct !== null && Number.isFinite(pct) ? Math.round(pct) : null;
  let estadoVolumen = 'desconocido';
  if (/FullyEncrypted/i.test(volumeStatus)) estadoVolumen = 'cifrado';
  else if (/FullyDecrypted/i.test(volumeStatus)) estadoVolumen = 'descifrado';
  else if (/EncryptionInProgress/i.test(volumeStatus)) estadoVolumen = 'cifrando';
  else if (/DecryptionInProgress/i.test(volumeStatus)) estadoVolumen = 'descifrando';
  let estadoProteccion = 'desconocida';
  if (/^On$/i.test(protectionStatus)) estadoProteccion = 'activada';
  else if (/^Off$/i.test(protectionStatus)) estadoProteccion = 'desactivada';
  let activado = null;
  if (estadoVolumen === 'cifrado' || estadoVolumen === 'cifrando' || estadoVolumen === 'descifrando') activado = true;
  else if (estadoVolumen === 'descifrado') activado = false;
  else if (estadoProteccion === 'activada') activado = true;
  if (activado === null) return bitlockerNoVerificado('estado no reconocido: ' + volumeStatus, false, 'Get-BitLockerVolume', 'error', elevado);
  return {
    disponible: true,
    activado,
    estadoProteccion,
    estadoVolumen,
    porcentajeCifrado,
    volumen,
    fuente: 'Get-BitLockerVolume',
    requiereAdmin: false,
    motivo: '',
    elevado,
    detalle: volumeStatus,
  };
}
// CIM Win32_EncryptableVolume: ConversionStatus 0=descifrado,
// 1=cifrado, 2=cifrando, 3=descifrando, 4=cifrado en pausa,
// 5=descifrado en pausa; ProtectionStatus 0=desactivada, 1=activada,
// 2=desconocida. También acepta los nombres si vinieran como texto.
function parseBitLockerCimOutput(output) {
  const lines = splitLines(output);
  const line = lines.find((l) => l.indexOf('BITLOCKER-CIM|') === 0);
  if (!line) return bitlockerNoVerificado('sin respuesta de Win32_EncryptableVolume', false, 'Win32_EncryptableVolume', 'error', bitlockerElevadoDe(output));
  const elevado = bitlockerElevadoDe(line);
  const parts = line.split('|');
  if (parts[1] === 'SIN-VOLUMEN') return bitlockerNoVerificado('Win32_EncryptableVolume no reporta el volumen del sistema', false, 'Win32_EncryptableVolume', 'sinBitLocker', elevado);
  if (parts[1] === 'ERROR') {
    const msg = parts.slice(2).join('|').replace(/\|?ELEV=(true|false|1|0)\s*$/i, '').trim();
    const motivo = bitlockerMotivoError(msg, elevado);
    return bitlockerNoVerificado(msg || 'error al leer Win32_EncryptableVolume', motivo === 'sinPermisos', 'Win32_EncryptableVolume', motivo, elevado);
  }
  const volumen = str(parts[1]).trim();
  const convRaw = str(parts[2]).trim();
  const protRaw = str(parts[3]).trim();
  const pctRaw = str(parts[4]).trim().replace(',', '.');
  const pct = pctRaw === '' ? null : Number(pctRaw);
  const porcentajeCifrado = pct !== null && Number.isFinite(pct) ? Math.round(pct) : null;
  let estadoVolumen = 'desconocido';
  if (convRaw === '1' || /FullyEncrypted/i.test(convRaw)) estadoVolumen = 'cifrado';
  else if (convRaw === '0' || /FullyDecrypted/i.test(convRaw)) estadoVolumen = 'descifrado';
  else if (convRaw === '2' || convRaw === '4' || /EncryptionInProgress|EncryptionPaused/i.test(convRaw)) estadoVolumen = 'cifrando';
  else if (convRaw === '3' || convRaw === '5' || /DecryptionInProgress|DecryptionPaused/i.test(convRaw)) estadoVolumen = 'descifrando';
  let estadoProteccion = 'desconocida';
  if (protRaw === '1' || /^On$/i.test(protRaw)) estadoProteccion = 'activada';
  else if (protRaw === '0' || /^Off$/i.test(protRaw)) estadoProteccion = 'desactivada';
  let activado = null;
  if (estadoVolumen === 'cifrado' || estadoVolumen === 'cifrando' || estadoVolumen === 'descifrando') activado = true;
  else if (estadoVolumen === 'descifrado') activado = false;
  else if (estadoProteccion === 'activada') activado = true;
  if (activado === null) return bitlockerNoVerificado('estado CIM no reconocido: ' + convRaw, false, 'Win32_EncryptableVolume', 'error', elevado);
  return {
    disponible: true,
    activado,
    estadoProteccion,
    estadoVolumen,
    porcentajeCifrado,
    volumen,
    fuente: 'Win32_EncryptableVolume',
    requiereAdmin: false,
    motivo: '',
    elevado,
    detalle: 'ConversionStatus ' + convRaw,
  };
}
// manage-bde -status (respaldo): salida en inglés o español, con o
// sin acentos (mojibake OEM incluido). Independiente del idioma: el
// porcentaje numérico manda si las palabras clave no aparecen.
function parseManageBdeOutput(output) {
  const raw = String(output || '');
  if (!raw.trim()) return bitlockerNoVerificado('sin respuesta de manage-bde', false, 'manage-bde', 'error', null);
  // El mojibake OEM se come la vocal acentuada («proteccin»,
  // «conversin»): se reponen las palabras clave conocidas.
  const text = bitlockerSinAcentos(raw)
    .replace(/proteccin/gi, 'proteccion')
    .replace(/conversin/gi, 'conversion');
  const pctMatch = text.match(/(?:Percentage Encrypted|Porcentaje cifrado)\s*:\s*([\d.,]+)\s*%/i)
    || text.match(/([\d]+(?:[.,]\d+)?)\s*%/);
  const convMatch = text.match(/(?:Conversion Status|Estado de conversion)\s*:\s*(.+)/i);
  const protMatch = text.match(/(?:Protection Status|Estado de proteccion)\s*:\s*(.+)/i);
  if (!pctMatch && !convMatch && !protMatch) {
    // Error: el detalle es la línea ERROR real, no el encabezado
    // («Cifrado de unidad BitLocker: herramienta de configuración…»)
    // que la 282 mostraba como si fuera la causa.
    const errLine = splitLines(text).map((l) => l.trim()).find((l) => /ERROR/i.test(l))
      || splitLines(text).map((l) => l.trim()).filter(Boolean)[0] || 'error de manage-bde';
    const motivo = bitlockerMotivoError(text, null);
    return bitlockerNoVerificado(errLine.slice(0, 160), motivo === 'sinPermisos', 'manage-bde', motivo, null);
  }
  const volMatch = text.match(/(?:Volume|Volumen)\s+([A-Za-z]:)/i);
  const porcentajeCifrado = pctMatch ? Math.round(Number(pctMatch[1].replace(',', '.'))) : null;
  const conv = convMatch ? convMatch[1].trim() : '';
  const prot = protMatch ? protMatch[1].trim() : '';
  let estadoVolumen = 'desconocido';
  if (/Fully Encrypted|Totalmente cifrado/i.test(conv)) estadoVolumen = 'cifrado';
  else if (/Fully Decrypted|Totalmente descifrado/i.test(conv)) estadoVolumen = 'descifrado';
  else if (/Encryption in Progress|Cifrado en curso/i.test(conv)) estadoVolumen = 'cifrando';
  else if (/Decryption in Progress|Descifrado en curso/i.test(conv)) estadoVolumen = 'descifrando';
  else if (porcentajeCifrado === 100) estadoVolumen = 'cifrado';
  else if (porcentajeCifrado === 0) estadoVolumen = 'descifrado';
  else if (porcentajeCifrado !== null) estadoVolumen = 'cifrando';
  let estadoProteccion = 'desconocida';
  if (/Protection On|Proteccion activada/i.test(prot)) estadoProteccion = 'activada';
  else if (/Protection Off|Proteccion desactivada/i.test(prot)) estadoProteccion = 'desactivada';
  let activado = null;
  if (estadoVolumen === 'cifrado' || estadoVolumen === 'cifrando' || estadoVolumen === 'descifrando') activado = true;
  else if (estadoVolumen === 'descifrado') activado = false;
  else if (estadoProteccion === 'activada') activado = true;
  if (activado === null) return bitlockerNoVerificado('estado no reconocido', false, 'manage-bde', 'error', null);
  return {
    disponible: true,
    activado,
    estadoProteccion,
    estadoVolumen,
    porcentajeCifrado,
    volumen: volMatch ? volMatch[1].toUpperCase() : '',
    fuente: 'manage-bde',
    requiereAdmin: false,
    motivo: '',
    elevado: null,
    detalle: conv || prot,
  };
}
async function detectBitLocker(overrides = {}) {
  const platform = overrides.platform || process.platform;
  if (platform !== 'win32') return bitlockerNoVerificado('BitLocker solo está disponible en Windows', false, '', 'sinBitLocker', null);
  const runPs = overrides.runPs || runPowerShell;
  const runCmd = overrides.runCmd || runCommand;
  let drive = str(overrides.systemDrive || process.env.SystemDrive || 'C:').trim();
  if (!/^[A-Za-z]:$/.test(drive)) drive = 'C:';
  const intentos = [];
  const registrar = (r) => { if (r) intentos.push(r); return r; };
  // 1) Get-BitLockerVolume (trae también si el proceso va elevado).
  try {
    const r = registrar(parseBitLockerOutput(await withTimeout(runPs(PS_BITLOCKER), CHECK_TIMEOUT_MS)));
    if (r.disponible) return r;
  } catch (e) {
    const msg = str(e && e.message ? e.message : e).slice(0, 160);
    registrar(bitlockerNoVerificado(msg, false, 'Get-BitLockerVolume', bitlockerMotivoError(msg, null), null));
  }
  // 2) CIM Win32_EncryptableVolume (existe también donde el cmdlet
  //    no: p. ej. ediciones con cifrado de dispositivo).
  try {
    const r = registrar(parseBitLockerCimOutput(await withTimeout(runPs(PS_BITLOCKER_CIM), CHECK_TIMEOUT_MS)));
    if (r.disponible) return r;
  } catch (e) {
    const msg = str(e && e.message ? e.message : e).slice(0, 160);
    registrar(bitlockerNoVerificado(msg, false, 'Win32_EncryptableVolume', bitlockerMotivoError(msg, null), null));
  }
  // 3) manage-bde -status (respaldo clásico).
  try {
    const r = registrar(parseManageBdeOutput(await withTimeout(runCmd('manage-bde', ['-status', drive]), CHECK_TIMEOUT_MS)));
    if (r.disponible) return r;
  } catch (e) {
    const msg = str(e && e.message ? e.message : e).slice(0, 160);
    registrar(bitlockerNoVerificado(msg, false, 'manage-bde', bitlockerMotivoError(msg, null), null));
  }
  // Clasificación final con la elevación REAL del proceso:
  const elevado = intentos.map((r) => r.elevado).find((v) => v === true || v === false);
  const elevadoFinal = elevado === undefined ? null : elevado;
  const fuente = (intentos[intentos.length - 1] || {}).fuente || 'manage-bde';
  if (elevadoFinal === false) {
    // De verdad faltan permisos: único caso del mensaje de admin.
    return bitlockerNoVerificado('requiere administrador', true, fuente, 'sinPermisos', false);
  }
  if (elevadoFinal === true) {
    // Va como administrador y aun así no se pudo: la causa NO es
    // permisos. Si las vías dicen que BitLocker no está (cmdlet o
    // namespace ausentes, característica no disponible), se dice eso;
    // si no, se muestra el error real de la última vía que lo traiga.
    const sinBl = intentos.filter((r) => r.motivo === 'sinBitLocker');
    const conErrorReal = intentos.filter((r) => r.detalle && r.detalle !== 'requiere administrador'
      && !/sin respuesta|no esta disponible|no está disponible/i.test(bitlockerSinAcentos(r.detalle)));
    if (sinBl.length >= 2 || (sinBl.length >= 1 && !conErrorReal.length)) {
      return bitlockerNoVerificado('BitLocker no está disponible en esta edición de Windows', false, fuente, 'sinBitLocker', true);
    }
    const ultimo = conErrorReal[conErrorReal.length - 1] || intentos[intentos.length - 1];
    return bitlockerNoVerificado(ultimo.detalle, false, ultimo.fuente || fuente, 'error', true);
  }
  // Elevación desconocida (ningún script respondió): se conserva el
  // criterio viejo solo si alguna vía reportó acceso denegado.
  if (intentos.some((r) => r.motivo === 'sinPermisos')) {
    return bitlockerNoVerificado('requiere administrador', true, fuente, 'sinPermisos', null);
  }
  if (intentos.some((r) => r.motivo === 'sinBitLocker')) {
    return bitlockerNoVerificado('BitLocker no está disponible en esta edición de Windows', false, fuente, 'sinBitLocker', null);
  }
  const ultimo = intentos[intentos.length - 1] || bitlockerNoVerificado('no se pudo verificar', false, fuente, 'error', null);
  return bitlockerNoVerificado(ultimo.detalle, false, ultimo.fuente || fuente, 'error', null);
}

// --- Ejecución real (PowerShell / cscript) ---

function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout: CHECK_TIMEOUT_MS, windowsHide: true, maxBuffer: 1024 * 1024 },
      (err, stdout) => (err ? reject(err) : resolve(String(stdout || '')))
    );
  });
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { timeout: CHECK_TIMEOUT_MS, windowsHide: true, maxBuffer: 1024 * 1024 },
      (err, stdout) => (err ? reject(err) : resolve(String(stdout || '')))
    );
  });
}

// --- Contraseña del usuario local de Windows (257) ---
// Windows no permite leer la contraseña actual (solo hashes): la única
// forma de "comparar" una contraseña vieja es intentar validarla con
// ValidateCredentials. La contraseña nueva nunca se guarda, no va a
// Firestore, no se registra en logs ni se imprime: solo viaja a
// PowerShell en esta PC. El cambio exige elevación: si la app ya corre
// elevada, Set-LocalUser directo; si no, un .ps1 temporal ejecutado con
// UAC (Start-Process -Verb RunAs) que se borra inmediatamente después.

// Escape para cadenas PowerShell entre comillas simples: ' -> ''.
function psEscape(s) {
  return String(s || '').replace(/'/g, "''");
}

// Script de verificación: PS-OK (correcta), PS-FAIL (incorrecta),
// PS-NOUSER (el usuario no existe), PS-ERR (no se pudo verificar).
function buildVerificarPasswordScript(usuario, actual) {
  const u = psEscape(usuario);
  const p = psEscape(actual);
  return "try { " +
    "$lu = Get-LocalUser -Name '" + u + "' -ErrorAction SilentlyContinue; " +
    "if (-not $lu) { 'PS-NOUSER' } else { " +
    "Add-Type -AssemblyName System.DirectoryServices.AccountManagement; " +
    "$pc = [System.DirectoryServices.AccountManagement.PrincipalContext]::new([System.DirectoryServices.AccountManagement.ContextType]::Machine); " +
    "if ($pc.ValidateCredentials('" + u + "', '" + p + "')) { 'PS-OK' } else { 'PS-FAIL' } } " +
    "} catch { 'PS-ERR' }";
}

function parseVerificarPasswordOutput(out) {
  const s = String(out || '');
  if (s.indexOf('PS-OK') !== -1) return { ok: true };
  if (s.indexOf('PS-NOUSER') !== -1) return { ok: false, error: 'Usuario no encontrado.' };
  if (s.indexOf('PS-FAIL') !== -1) return { ok: false, error: 'Contraseña actual incorrecta.' };
  return { ok: false, error: 'No se pudo verificar la contraseña.' };
}

async function verificarPasswordSistemas(overrides, usuario, actual) {
  const user = String(usuario || '').trim();
  if (!user) return { ok: false, error: 'Escribe el nombre del usuario.' };
  if (!actual) return { ok: false, error: 'Escribe la contraseña actual.' };
  const runPs = (overrides && overrides.runPs) || runPowerShell;
  try {
    const out = await withTimeout(runPs(buildVerificarPasswordScript(user, actual)), CHECK_TIMEOUT_MS);
    return parseVerificarPasswordOutput(out);
  } catch (e) {
    return { ok: false, error: 'No se pudo verificar la contraseña.' };
  }
}

// Script de cambio: PS-OK + exit 0, o PS-FAIL + exit 2. La contraseña
// va como SecureString (ConvertTo-SecureString) y la variable se limpia.
function buildCambiarPasswordScript(usuario, nueva) {
  const u = psEscape(usuario);
  const p = psEscape(nueva);
  return "try { " +
    "$s = ConvertTo-SecureString '" + p + "' -AsPlainText -Force; " +
    "Set-LocalUser -Name '" + u + "' -Password $s; " +
    "Remove-Variable s -ErrorAction SilentlyContinue; 'PS-OK'; exit 0 " +
    "} catch { 'PS-FAIL'; exit 2 }";
}

const PS_IS_ADMIN = "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)";

// UAC: el usuario tarda en pulsar Sí, así que el tiempo de espera es
// mucho mayor que el de un chequeo normal. Devuelve el código de salida
// del .ps1 (0 = cambió, 2 = falló el cambio). El .ps1 temporal se borra
// siempre, aunque el UAC se cancele o el cambio falle.
const ELEVATED_TIMEOUT_MS = 120000;
async function runElevatedPsFile(script) {
  const tmp = path.join(os.tmpdir(), 'checklist-pass-' + crypto.randomBytes(8).toString('hex') + '.ps1');
  fs.writeFileSync(tmp, script + "\n", 'utf8');
  try {
    const out = await new Promise((resolve, reject) => {
      execFile('powershell',
        ['-NoProfile', '-NonInteractive', '-Command',
         "$p = Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File','" + tmp.replace(/'/g, "''") + "' -Wait -PassThru; 'PS-EXIT:' + $p.ExitCode"],
        { timeout: ELEVATED_TIMEOUT_MS, windowsHide: true, maxBuffer: 1024 * 1024 },
        (err, stdout) => (err ? reject(err) : resolve(String(stdout || ''))));
    });
    const m = /PS-EXIT:(-?\d+)/.exec(out);
    return m ? parseInt(m[1], 10) : -1;
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) { /* ya borrado */ }
  }
}

async function cambiarPasswordSistemas(overrides, usuario, actual, nueva) {
  const user = String(usuario || '').trim();
  if (!user) return { ok: false, error: 'Escribe el nombre del usuario.' };
  if (!actual) return { ok: false, error: 'Escribe la contraseña actual.' };
  if (!nueva) return { ok: false, error: 'Escribe la contraseña nueva.' };
  const ver = await verificarPasswordSistemas(overrides, user, actual);
  if (!ver.ok) return ver; // sin la actual correcta, no se intenta el cambio
  const runPs = (overrides && overrides.runPs) || runPowerShell;
  let elevado = false;
  try {
    const out = await withTimeout(runPs(PS_IS_ADMIN), CHECK_TIMEOUT_MS);
    elevado = String(out || '').trim().toLowerCase().indexOf('true') !== -1;
  } catch (e) { elevado = false; }
  const script = buildCambiarPasswordScript(user, nueva);
  if (elevado) {
    try {
      const out = await withTimeout(runPs(script), CHECK_TIMEOUT_MS);
      if (String(out || '').indexOf('PS-OK') !== -1) return { ok: true };
      return { ok: false, error: 'No se pudo cambiar la contraseña.' };
    } catch (e) {
      return { ok: false, error: 'No se pudo cambiar la contraseña.' };
    }
  }
  const runElevated = (overrides && overrides.runElevated) || runElevatedPsFile;
  try {
    const code = await runElevated(script);
    if (code === 0) return { ok: true };
    if (code === 2) return { ok: false, error: 'No se pudo cambiar la contraseña.' };
    return { ok: false, error: 'Se necesita permiso de administrador para cambiar la contraseña.' };
  } catch (e) {
    return { ok: false, error: 'Se necesita permiso de administrador para cambiar la contraseña.' };
  }
}

// --- Actualizaciones de Windows (258) ---
// Sin el módulo PSWindowsUpdate (no viene instalado en Windows): se usa
// la API de Windows Update Agent vía COM. La búsqueda NO necesita
// elevación; la instalación sí (directo si la app corre elevada, si no
// un .ps1 temporal con UAC que se borra al terminar, como en 257).
// La búsqueda puede tardar minutos y la instalación mucho más, así que
// los tiempos de espera son generosos y la UI nunca se bloquea: el
// renderer solo recibe el resultado cuando termina. La app NUNCA
// reinicia sola: si Windows pide reinicio, solo se avisa.
const WUA_SEARCH_TIMEOUT_MS = 15 * 60 * 1000;
const WUA_INSTALL_TIMEOUT_MS = 120 * 60 * 1000;

function runPowerShellLong(script, timeoutMs) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
      (err, stdout) => (err ? reject(err) : resolve(String(stdout || '')))
    );
  });
}

// Búsqueda WUA: una línea WUA-UPDATE:<KB>|<título> por actualización,
// luego WUA-COUNT:<n> y WUA-OK. Si algo falla, WUA-ERR.
function buildBuscarActualizacionesScript() {
  return "try { " +
    "$s = New-Object -ComObject Microsoft.Update.Session; " +
    "$sr = $s.CreateUpdateSearcher(); " +
    "$res = $sr.Search(\"IsInstalled=0 and Type='Software'\"); " +
    "foreach ($u in $res.Updates) { $kb = ($u.KBArticleIDs -join ','); 'WUA-UPDATE:' + $kb + '|' + $u.Title } " +
    "'WUA-COUNT:' + $res.Updates.Count; 'WUA-OK' " +
    "} catch { 'WUA-ERR' }";
}

// Última actualización instalada (Get-HotFix, InstalledOn más reciente).
function buildUltimaActualizacionScript() {
  return "try { $h = Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1; " +
    "if ($h -and $h.InstalledOn) { 'WUA-LAST:' + $h.InstalledOn.ToString('yyyy-MM-dd') } else { 'WUA-LAST:' } } catch { 'WUA-LAST:' }";
}

function parseUltimaActualizacion(output) {
  const m = String(output || '').match(/WUA-LAST:(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function parseBuscarActualizacionesOutput(out) {
  const s = String(out || '');
  if (s.indexOf('WUA-ERR') !== -1 || s.indexOf('WUA-OK') === -1) return { ok: false, pendientes: [], error: 'Windows Update no respondió.' };
  const pendientes = [];
  s.split(/\r?\n/).forEach(function (line) {
    const m = /^WUA-UPDATE:([^|]*)\|(.*)$/.exec(line.trim());
    if (m) pendientes.push({ kb: m[1].trim(), titulo: m[2].trim() });
  });
  return { ok: true, pendientes: pendientes };
}

async function buscarActualizaciones(overrides) {
  const runLong = (overrides && overrides.runPsLong) || runPowerShellLong;
  const runPs = (overrides && overrides.runPs) || runPowerShell;
  try {
    const out = await runLong(buildBuscarActualizacionesScript(), WUA_SEARCH_TIMEOUT_MS);
    const parsed = parseBuscarActualizacionesOutput(out);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    let ultima = '';
    try {
      const hot = await withTimeout(runPs(buildUltimaActualizacionScript()), CHECK_TIMEOUT_MS);
      ultima = parseUltimaActualizacion(hot);
    } catch (e) { ultima = ''; }
    return { ok: true, pendientes: parsed.pendientes, ultimaInstalada: ultima, ultimaBusqueda: new Date().toISOString().slice(0, 10) };
  } catch (e) {
    return { ok: false, error: 'Windows Update no respondió.' };
  }
}

// Instalación WUA: vuelve a buscar las pendientes en la misma sesión y
// las instala (ResultCode 2 = instalada). Tokens WUA-INST-OK:<n>,
// WUA-INST-FAIL:<n>, WUA-REBOOT:SI|NO; si no hay pendientes, 0/0/NO.
function buildInstalarActualizacionesScript() {
  return "try { " +
    "$s = New-Object -ComObject Microsoft.Update.Session; " +
    "$sr = $s.CreateUpdateSearcher(); " +
    "$res = $sr.Search(\"IsInstalled=0 and Type='Software'\"); " +
    "if ($res.Updates.Count -eq 0) { 'WUA-INST-OK:0'; 'WUA-INST-FAIL:0'; 'WUA-REBOOT:NO' } else { " +
    "$inst = $s.CreateUpdateInstaller(); $inst.Updates = $res.Updates; " +
    "$r = $inst.Install(); " +
    "$ok = 0; $mal = 0; for ($i = 0; $i -lt $res.Updates.Count; $i++) { if ($r.GetUpdateResult($i).ResultCode -eq 2) { $ok++ } else { $mal++ } } " +
    "'WUA-INST-OK:' + $ok; 'WUA-INST-FAIL:' + $mal; " +
    "if ($r.RebootRequired) { 'WUA-REBOOT:SI' } else { 'WUA-REBOOT:NO' } } " +
    "} catch { 'WUA-ERR' }";
}

function parseInstalarActualizacionesOutput(out) {
  const s = String(out || '');
  if (s.indexOf('WUA-ERR') !== -1) return { ok: false, error: 'No se pudieron instalar las actualizaciones.' };
  const okM = /WUA-INST-OK:(\d+)/.exec(s);
  const failM = /WUA-INST-FAIL:(\d+)/.exec(s);
  if (!okM || !failM) return { ok: false, error: 'No se pudieron instalar las actualizaciones.' };
  return { ok: true, instaladas: parseInt(okM[1], 10), fallidas: parseInt(failM[1], 10), reinicioRequerido: s.indexOf('WUA-REBOOT:SI') !== -1 };
}

async function instalarActualizaciones(overrides) {
  const runLong = (overrides && overrides.runPsLong) || runPowerShellLong;
  const runPs = (overrides && overrides.runPs) || runPowerShell;
  let elevado = false;
  try {
    const out = await withTimeout(runPs(PS_IS_ADMIN), CHECK_TIMEOUT_MS);
    elevado = String(out || '').trim().toLowerCase().indexOf('true') !== -1;
  } catch (e) { elevado = false; }
  const script = buildInstalarActualizacionesScript();
  if (elevado) {
    try {
      const out = await runLong(script, WUA_INSTALL_TIMEOUT_MS);
      return parseInstalarActualizacionesOutput(out);
    } catch (e) {
      return { ok: false, error: 'No se pudieron instalar las actualizaciones.' };
    }
  }
  // Sin elevación: .ps1 temporal con UAC que devuelve su salida por un
  // archivo temporal (el proceso elevado no puede devolver stdout por
  // Start-Process). Ambos temporales se borran al terminar.
  const runElevatedOut = (overrides && overrides.runElevatedOutput) || runElevatedPsFileOutput;
  try {
    const res = await runElevatedOut(script, WUA_INSTALL_TIMEOUT_MS);
    if (!res || res.code !== 0) return { ok: false, error: 'Se necesita permiso de administrador para instalar las actualizaciones.' };
    return parseInstalarActualizacionesOutput(res.output || '');
  } catch (e) {
    return { ok: false, error: 'Se necesita permiso de administrador para instalar las actualizaciones.' };
  }
}

// Variante de runElevatedPsFile que captura la salida del .ps1 elevado
// en un archivo temporal (Start-Process no devuelve el stdout del hijo).
// Devuelve { code, output }. Los dos temporales se borran siempre.
async function runElevatedPsFileOutput(script, timeoutMs) {
  const tmp = path.join(os.tmpdir(), 'checklist-wua-' + crypto.randomBytes(8).toString('hex') + '.ps1');
  const outFile = path.join(os.tmpdir(), 'checklist-wua-' + crypto.randomBytes(8).toString('hex') + '.txt');
  fs.writeFileSync(tmp, script + "\n", 'utf8');
  const timeout = timeoutMs || ELEVATED_TIMEOUT_MS;
  try {
    const out = await new Promise((resolve, reject) => {
      execFile('powershell',
        ['-NoProfile', '-NonInteractive', '-Command',
         "$p = Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File','" + tmp.replace(/'/g, "''") + "' -Wait -PassThru -RedirectStandardOutput '" + outFile.replace(/'/g, "''") + "'; 'PS-EXIT:' + $p.ExitCode"],
        { timeout: timeout, windowsHide: true, maxBuffer: 1024 * 1024 },
        (err, stdout) => (err ? reject(err) : resolve(String(stdout || ''))));
    });
    const m = /PS-EXIT:(-?\d+)/.exec(out);
    let output = '';
    try { output = fs.readFileSync(outFile, 'utf8'); } catch (e) { output = ''; }
    return { code: m ? parseInt(m[1], 10) : -1, output: output };
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) { /* ya borrado */ }
    try { fs.unlinkSync(outFile); } catch (e) { /* ya borrado */ }
  }
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// overrides (gancho de pruebas; en producción se llama sin argumentos):
// {
//   platform, now, serial,
//   runPs: async (script) => stdout, runCmd: async (cmd, args) => stdout,
//   fileExists: (p) => bool, listDir: (dir) => [nombres],
//   readFileBin: (p) => Buffer (Registry.pol y el .inf de secedit),
//   battery: {...} | async () => {...},
//   programFiles: [rutas], userDesktop, publicDesktop,
//   desktopDirs: [rutas de Escritorio a escanear], oneDriveDesktop,
//   userProfile, startMenuDirs: [rutas de Menú Inicio a escanear],
//   osInfo: {...} | async () => {...} (respaldo de versiones.so en Windows)
// }
// En las pruebas runPs también puede simular Get-Service *invgate*,
// Get-ComputerInfo, la desinstalación con versión (DisplayVersion) y la
// versión de archivo de chrome.exe; detectChecks distingue cada script
// por su contenido (ver scripts/test-detect-checks.js).
async function detectChecks(overrides = {}) {
  try {
    const platform = overrides.platform || process.platform;
    const isWin = platform === 'win32';
    const now = overrides.now || Date.now();
    const runPs = overrides.runPs || runPowerShell;
    const runCmd = overrides.runCmd || runCommand;
    const fileExists = overrides.fileExists || fs.existsSync;
    const listDir = overrides.listDir || ((dir) => {
      try {
        return fs.readdirSync(dir);
      } catch (e) {
        return [];
      }
    });
    const readFileBin = overrides.readFileBin || ((p) => fs.readFileSync(p));
    // Rutas Windows con path.win32 aunque la prueba corra en Linux.
    const pth = isWin ? path.win32 : path;
    const programFiles =
      overrides.programFiles ||
      (isWin
        ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean)
        : []);
    const userProfile =
      overrides.userProfile ||
      (isWin && process.env.USERPROFILE ? process.env.USERPROFILE : '');
    const userDesktop =
      overrides.userDesktop ||
      (userProfile ? pth.join(userProfile, 'Desktop') : '');
    const publicDesktop =
      overrides.publicDesktop ||
      (isWin && process.env.PUBLIC ? pth.join(process.env.PUBLIC, 'Desktop') : '');
    const readFile =
      overrides.readFile ||
      ((p) => fs.readFileSync(p, 'utf8'));
    const programData =
      overrides.programData ||
      (isWin && process.env.ProgramData ? process.env.ProgramData : '');
    const appData =
      overrides.appData ||
      (isWin && process.env.APPDATA ? process.env.APPDATA : '');
    // Escritorio de OneDrive (respaldo cuando el Escritorio está
    // redirigido, habitual en equipos corporativos).
    const oneDriveDesktop =
      overrides.oneDriveDesktop ||
      (isWin && process.env.USERPROFILE
        ? pth.join(process.env.USERPROFILE, 'OneDrive', 'Desktop')
        : '');
    // Variables para expandir el valor del registro User Shell Folders
    // (2.3.5): el registro suele traer %USERPROFILE%\OneDrive -
    // <Empresa>\Desktop sin expandir.
    const envVars = {
      USERPROFILE: userProfile,
      APPDATA: appData,
      PROGRAMDATA: programData,
      PUBLIC: publicDesktop
        ? publicDesktop.replace(/\\Desktop$/i, '')
        : isWin && process.env.PUBLIC
          ? process.env.PUBLIC
          : '',
    };

    const checks = {};
    const detalles = {};
    const versiones = {};
    // anydeskInfo: { id, alias } solo si se pudieron determinar.
    const anydeskInfo = {};
    const mark = (id, value) => {
      if (ALLOWED_CHECK_IDS.has(id)) checks[id] = value === undefined ? true : value;
    };
    const exeInProgramFiles = (rel) =>
      programFiles.some((pf) => {
        try {
          return fileExists(pth.join(pf, rel));
        } catch (e) {
          return false;
        }
      });

    // Listas compartidas: una sola llamada a PowerShell cada una, aunque
    // varios chequeos las usen.
    let uninstallPromise = null;
    const getUninstallNames = () => {
      if (!uninstallPromise) {
        uninstallPromise = withTimeout(runPs(PS_UNINSTALL), CHECK_TIMEOUT_MS).then(
          parseUninstallNames,
          () => []
        );
      }
      return uninstallPromise;
    };
    // Desinstalación con versión (una sola llamada aunque varios chequeos
    // la usen: versiones de antivirus y Chrome, detalles.invgate).
    let uninstallVersionsPromise = null;
    const getUninstallVersions = () => {
      if (!uninstallVersionsPromise) {
        uninstallVersionsPromise = withTimeout(runPs(PS_UNINSTALL_VERSIONS), CHECK_TIMEOUT_MS).then(
          parseUninstallVersions,
          () => []
        );
      }
      return uninstallVersionsPromise;
    };
    let processesPromise = null;
    const getProcessNames = () => {
      if (!processesPromise) {
        processesPromise = withTimeout(runPs(PS_PROCESSES), CHECK_TIMEOUT_MS).then(
          splitLines,
          () => []
        );
      }
      return processesPromise;
    };
    // Impresoras (nombres tal cual, incluidas las virtuales): una sola
    // llamada aunque la usen t9 y t23.
    let printersPromise = null;
    const getPrinterNames = () => {
      if (!printersPromise) {
        printersPromise = withTimeout(runPs(PS_PRINTERS), CHECK_TIMEOUT_MS).then(
          splitLines,
          () => []
        );
      }
      return printersPromise;
    };
    // Accesos directos del Escritorio (2.3.3, ampliado en 2.3.5): una
    // sola exploración aunque la usen t22, t23 y t24. Rutas de Escritorio,
    // TODAS las que existan (no solo la primera): (a) las que devuelve
    // PowerShell ([Environment]::GetFolderPath('Desktop') y
    // CommonDesktopDirectory), (b) el registro User Shell
    // Folders\Desktop (PS_DESKTOP_REGISTRY, expandiendo %USERPROFILE%),
    // (c) glob de carpetas '%USERPROFILE%\OneDrive*\Desktop' (en equipos
    // corporativos OneDrive es 'OneDrive - <Empresa>'), (d)
    // %USERPROFILE%\Desktop y (e) Escritorio público.
    // overrides.desktopDirs las sustituye en pruebas (entonces no se
    // consultan PowerShell, registro ni glob). Además se escanea el
    // Menú Inicio (%APPDATA%\Microsoft\Windows\Start Menu\Programs, un
    // nivel de subcarpetas; overrides.startMenuDirs lo sustituye) para
    // t22, t23 y t24. Se escanean .lnk Y .url; el destino se lee del
    // .url (URL=) y, si se puede, de las cadenas del .lnk. Si una ruta
    // no existe o un archivo no se puede leer, se ignora sin romper.
    // Diagnóstico en detalles (2.3.5): escritorioRutas = rutas de
    // Escritorio realmente escaneadas (las que existen); atajosVistos =
    // nº de .lnk/.url revisados (Escritorio + Menú Inicio). Solo van
    // cuando se escaneó al menos una ruta (escritorioRutas solo si se
    // escaneó al menos una ruta de Escritorio); en Linux/Mac no van
    // porque este escaneo no corre.
    let desktopScanPromise = null;
    const getDesktopScan = () => {
      if (!desktopScanPromise) {
        desktopScanPromise = (async () => {
          try {
            const dirs = [];
            const addDir = (d) => {
              const s = str(d).trim();
              if (s && !dirs.some((x) => x.toLowerCase() === s.toLowerCase())) dirs.push(s);
            };
            if (Array.isArray(overrides.desktopDirs)) {
              overrides.desktopDirs.forEach(addDir);
            } else {
              try {
                const out = await withTimeout(runPs(PS_DESKTOP_PATHS), CHECK_TIMEOUT_MS);
                splitLines(out).forEach(addDir);
              } catch (e) {
                /* respaldo con las rutas conocidas */
              }
              try {
                const regOut = await withTimeout(runPs(PS_DESKTOP_REGISTRY), CHECK_TIMEOUT_MS);
                splitLines(regOut)
                  .map((p) => expandEnvVars(p, envVars))
                  .forEach(addDir);
              } catch (e) {
                /* respaldo con las rutas conocidas */
              }
              [userDesktop, publicDesktop, oneDriveDesktop].forEach(addDir);
              if (userProfile) {
                let profileEntries = [];
                try {
                  profileEntries = listDir(userProfile);
                } catch (e) {
                  profileEntries = [];
                }
                for (const name of profileEntries) {
                  if (/^onedrive/i.test(str(name))) {
                    addDir(pth.join(userProfile, name, 'Desktop'));
                  }
                }
              }
            }
            const startMenuDirs = [];
            const addStartMenuDir = (d) => {
              const s = str(d).trim();
              if (s && !startMenuDirs.some((x) => x.toLowerCase() === s.toLowerCase())) startMenuDirs.push(s);
            };
            if (Array.isArray(overrides.startMenuDirs)) {
              overrides.startMenuDirs.forEach(addStartMenuDir);
            } else if (appData) {
              addStartMenuDir(pth.join(appData, 'Microsoft\\Windows\\Start Menu\\Programs'));
            }
            const dirExists = (d) => {
              try {
                return !!fileExists(d);
              } catch (e) {
                return false;
              }
            };
            const listNames = (d) => {
              try {
                return listDir(d);
              } catch (e) {
                return [];
              }
            };
            const readShortcut = (dir, name) => {
              let target = '';
              try {
                const content = readFile(pth.join(dir, name));
                if (/\.url$/i.test(name)) target = parseUrlFile(content);
                else target = extractLnkTargets(content).join(' ');
              } catch (e) {
                /* solo vale el nombre del archivo */
              }
              return { name, target };
            };
            const entries = [];
            const scannedDesktopDirs = [];
            let shortcutCount = 0;
            for (const dir of dirs) {
              if (!dirExists(dir)) continue;
              scannedDesktopDirs.push(dir);
              for (const name of listNames(dir)) {
                if (!/\.(lnk|url)$/i.test(name)) continue;
                shortcutCount++;
                entries.push(readShortcut(dir, name));
              }
            }
            let scannedStartMenuDirs = 0;
            for (const dir of startMenuDirs) {
              if (!dirExists(dir)) continue;
              scannedStartMenuDirs++;
              for (const name of listNames(dir)) {
                if (/\.(lnk|url)$/i.test(name)) {
                  shortcutCount++;
                  entries.push(readShortcut(dir, name));
                  continue;
                }
                // Subcarpeta del Menú Inicio (un nivel): p. ej. los
                // accesos suelen estar en 'Programs\<App>\'.
                const sub = pth.join(dir, name);
                if (!dirExists(sub)) continue;
                for (const subName of listNames(sub)) {
                  if (!/\.(lnk|url)$/i.test(subName)) continue;
                  shortcutCount++;
                  entries.push(readShortcut(sub, subName));
                }
              }
            }
            if (scannedDesktopDirs.length) {
              detalles.escritorioRutas = scannedDesktopDirs;
            }
            if (scannedDesktopDirs.length || scannedStartMenuDirs) {
              detalles.atajosVistos = shortcutCount;
            }
            return scanDesktopEntries(entries);
          } catch (e) {
            return { historia: false, gabinete: false, alfaweb: false, alfaprinter: false };
          }
        })();
      }
      return desktopScanPromise;
    };
    const hasName = (names, re) => names.some((n) => re.test(n));

    const tasks = [];

    // t3 — Batería y cargador: solo laptop con batería presente y
    // (cargando o >= 50%). En escritorio sin batería NO se marca.
    tasks.push(
      (async () => {
        try {
          const batt =
            typeof overrides.battery === 'function'
              ? await overrides.battery()
              : overrides.battery ||
                (await safe(() => si.battery(), null));
          if (!batt || !batt.hasBattery) return;
          if (typeof batt.percent === 'number') detalles.bateriaPorcentaje = batt.percent;
          if (batt.isCharging || batt.percent >= 50) mark('t3');
        } catch (e) {
          /* sin marcar */
        }
      })()
    );

    // t4 — Serie registrada: serie real (no de relleno) detectada.
    tasks.push(
      (async () => {
        try {
          const rawSerial =
            overrides.serial !== undefined
              ? overrides.serial
              : (await safe(() => si.system(), {})).serial;
          if (cleanSerial(rawSerial)) mark('t4');
        } catch (e) {
          /* sin marcar */
        }
      })()
    );

    // versiones.so en Linux/Mac: distro + release de systeminformation.
    // En Windows la da Get-ComputerInfo (tarea dentro de isWin); si esa
    // falla, versiones.so se omite en vez de poner un valor distinto.
    if (!isWin) {
      tasks.push(
        (async () => {
          try {
            const info = await safe(() => si.osInfo(), {});
            const soVer = [str(info.distro), str(info.release)].filter(Boolean).join(' ');
            if (soVer) {
              versiones.so = soVer;
              detalles.osFuente = 'si';
            }
          } catch (e) {
            /* sin versión */
          }
        })()
      );
    }

    if (isWin) {
      // BitLocker (282): solo lectura, volumen del sistema; va en
      // detalles.bitlocker aunque no se pueda verificar (activado=null
      // y detalle claro), para que la tarjeta lo diga sin inventar.
      tasks.push(
        (async () => {
          try {
            detalles.bitlocker = await detectBitLocker({ platform, runPs, runCmd, systemDrive: overrides.systemDrive });
          } catch (e) {
            detalles.bitlocker = bitlockerNoVerificado('no se pudo verificar', false, '');
          }
        })()
      );
      // versiones.so (Windows, 2.3.6): registro primero (rápido, con
      // UBR) -> 'Windows 11 Pro 26H2 (compilación 26200.6899)'; si el
      // registro viene vacío, CimInstance; si también falla,
      // Get-ComputerInfo; si también falla, si.osInfo() con la
      // corrección por build (>= 22000 -> Windows 11). El mismo origen
      // que detectMachine().so (resolveWindowsOsNameDetailed) y la
      // fuente queda en detalles.osFuente.
      tasks.push(
        (async () => {
          try {
            const res = await resolveWindowsOsNameDetailed(runPs, async () => {
              if (overrides.osInfo !== undefined) {
                return typeof overrides.osInfo === 'function'
                  ? await overrides.osInfo()
                  : overrides.osInfo;
              }
              return safe(() => si.osInfo(), {});
            });
            if (res.nombre) {
              versiones.so = res.nombre;
              if (res.fuente) detalles.osFuente = res.fuente;
            }
          } catch (e) {
            /* sin versión */
          }
        })()
      );

      // t18 — Google Chrome (y versiones.chrome).
      tasks.push(
        (async () => {
          try {
            const names = await getUninstallNames();
            if (
              hasName(names, /google chrome/i) ||
              exeInProgramFiles('Google\\Chrome\\Application\\chrome.exe')
            ) mark('t18');
            // Versión: DisplayVersion de la clave de desinstalación; si
            // no hay, versión del archivo chrome.exe.
            let chromeVersion = '';
            try {
              const entries = await getUninstallVersions();
              const entry = entries.find((e) => /google chrome/i.test(String(e.name || '')));
              chromeVersion = entry ? str(entry.version).trim() : '';
            } catch (e) {
              /* seguir al respaldo por archivo */
            }
            if (!chromeVersion) {
              for (const pf of programFiles) {
                const exe = pth.join(pf, 'Google\\Chrome\\Application\\chrome.exe');
                try {
                  if (fileExists(exe)) {
                    const out = await withTimeout(
                      runPs(`(Get-Item '${exe.replace(/'/g, "''")}').VersionInfo.FileVersion`),
                      CHECK_TIMEOUT_MS
                    );
                    chromeVersion = parseFileVersion(out);
                    if (chromeVersion) break;
                  }
                } catch (e) {
                  /* sin versión */
                }
              }
            }
            if (chromeVersion) versiones.chrome = chromeVersion;
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t19 — Adobe Reader o Adobe Acrobat (cualquier edición: DC/Pro/
      // Standard). detalles.adobe guarda 'Acrobat' o 'Reader'.
      // OJO: 'Adobe Acrobat Reader DC' contiene 'Adobe Acrobat', así que
      // Acrobat por nombre exige que NO diga Reader.
      tasks.push(
        (async () => {
          try {
            const names = await getUninstallNames();
            const acrobatByName = names.some(
              (n) => /adobe acrobat/i.test(n) && !/reader/i.test(n)
            );
            const readerByName = hasName(names, /adobe (acrobat )?reader/i);
            const acrobatByExe =
              exeInProgramFiles('Adobe\\Acrobat DC\\Acrobat\\Acrobat.exe') ||
              exeInProgramFiles('Adobe\\Acrobat\\Acrobat.exe');
            const readerByExe =
              exeInProgramFiles('Adobe\\Acrobat Reader DC\\Reader\\AcroRd32.exe') ||
              exeInProgramFiles('Adobe\\Reader 11.0\\Reader\\AcroRd32.exe');
            if (acrobatByName || acrobatByExe) {
              detalles.adobe = 'Acrobat';
              mark('t19');
            } else if (readerByName || readerByExe) {
              detalles.adobe = 'Reader';
              mark('t19');
            }
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t20 — WinRAR.
      tasks.push(
        (async () => {
          try {
            const names = await getUninstallNames();
            if (
              hasName(names, /winrar/i) ||
              exeInProgramFiles('WinRAR\\WinRAR.exe')
            ) mark('t20');
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t25 — AnyDesk (la variante Gris no se distingue; presencia basta).
      // Si está instalado, además se lee su ID (9-10 dígitos) y su alias:
      // primero `AnyDesk.exe --get-id` / `--get-alias`; si el CLI falla o
      // no devuelve nada, respaldo en service.conf / user.conf (también
      // system.conf) buscando ad.anynet.id / ad.anynet.alias. Si nada
      // funciona, anydeskId/anydeskAlias quedan sin determinar: nunca se
      // inventa un número.
      tasks.push(
        (async () => {
          try {
            const names = await getUninstallNames();
            const installed =
              hasName(names, /anydesk/i) ||
              exeInProgramFiles('AnyDesk\\AnyDesk.exe');
            if (!installed) return;
            mark('t25');
            // Localizar el exe: InstallLocation/DisplayIcon de su clave
            // de desinstalación, o las rutas comunes de Program Files.
            let exe = '';
            try {
              const out = await withTimeout(runPs(PS_ANYDESK_LOCATION), CHECK_TIMEOUT_MS);
              const locs = parseAnydeskLocations(out);
              const candidates = [];
              for (const loc of locs) {
                if (loc.installLocation) {
                  candidates.push(pth.join(loc.installLocation, 'AnyDesk.exe'));
                }
                if (loc.displayIcon) {
                  const iconExe = cleanDisplayIcon(loc.displayIcon);
                  if (/\.exe$/i.test(iconExe)) candidates.push(iconExe);
                }
              }
              for (const pf of programFiles) {
                candidates.push(pth.join(pf, 'AnyDesk\\AnyDesk.exe'));
              }
              for (const c of candidates) {
                try {
                  if (fileExists(c)) {
                    exe = c;
                    break;
                  }
                } catch (e) {
                  /* seguir buscando */
                }
              }
            } catch (e) {
              /* sin exe por registro: probar rutas comunes */
              for (const pf of programFiles) {
                const c = pth.join(pf, 'AnyDesk\\AnyDesk.exe');
                try {
                  if (fileExists(c)) {
                    exe = c;
                    break;
                  }
                } catch (e2) {
                  /* seguir */
                }
              }
            }
            let id = '';
            let alias = '';
            if (exe) {
              try {
                const out = await withTimeout(
                  runCmd(exe, ['--get-id']),
                  CHECK_TIMEOUT_MS
                );
                id = parseAnydeskId(out);
              } catch (e) {
                /* respaldo en .conf */
              }
              try {
                const out = await withTimeout(
                  runCmd(exe, ['--get-alias']),
                  CHECK_TIMEOUT_MS
                );
                alias = parseAnydeskAlias(out);
              } catch (e) {
                /* respaldo en .conf */
              }
            }
            // Respaldo: archivos de configuración de AnyDesk.
            if (!id || !alias) {
              const confDirs = [programData, appData].filter(Boolean);
              const confNames = ['service.conf', 'system.conf', 'user.conf'];
              for (const dir of confDirs) {
                if (id && alias) break;
                for (const name of confNames) {
                  if (id && alias) break;
                  try {
                    const parsed = parseAnydeskConf(
                      readFile(pth.join(dir, 'AnyDesk', name))
                    );
                    if (!id && parsed.id) id = parsed.id;
                    if (!alias && parsed.alias) alias = parsed.alias;
                  } catch (e) {
                    /* archivo ausente o ilegible: probar el siguiente */
                  }
                }
              }
            }
            if (id) anydeskInfo.id = id;
            if (alias) anydeskInfo.alias = alias;
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t8 — Office instalado y activado. LibreOffice basta por sí solo;
      // Office 365 solo si la activación se confirma con ospp.vbs.
      // Si Office está pero no se confirma activación, NO se marca t8 y
      // queda la pista en detalles.officeDetectado.
      tasks.push(
        (async () => {
          try {
            const names = await getUninstallNames();
            const hasLibre =
              hasName(names, /libreoffice/i) ||
              exeInProgramFiles('LibreOffice\\program\\soffice.exe');
            const officeFound =
              hasName(names, /microsoft\s+(office|365)/i) ||
              exeInProgramFiles('Microsoft Office\\root\\Office16\\WINWORD.EXE') ||
              exeInProgramFiles('Microsoft Office\\Office16\\WINWORD.EXE') ||
              exeInProgramFiles('Microsoft Office\\root\\Office15\\WINWORD.EXE') ||
              exeInProgramFiles('Microsoft Office\\Office15\\WINWORD.EXE');
            if (hasLibre) {
              mark('t8', 'LibreOffice');
              return;
            }
            if (!officeFound) return;
            detalles.officeDetectado = 'Office 365';
            const osppCandidates = [
              'Microsoft Office\\root\\Office16\\OSPP.VBS',
              'Microsoft Office\\Office16\\OSPP.VBS',
              'Microsoft Office\\root\\Office15\\OSPP.VBS',
              'Microsoft Office\\Office15\\OSPP.VBS',
            ];
            let osppPath = '';
            for (const pf of programFiles) {
              for (const rel of osppCandidates) {
                const full = pth.join(pf, rel);
                try {
                  if (fileExists(full)) {
                    osppPath = full;
                    break;
                  }
                } catch (e) {
                  /* seguir buscando */
                }
              }
              if (osppPath) break;
            }
            // Sin ospp.vbs localizable no se puede confirmar activación.
            if (!osppPath) return;
            const out = await withTimeout(
              runCmd('cscript', ['//Nologo', osppPath, '/dstatus']),
              CHECK_TIMEOUT_MS
            );
            if (parseOsppLicensed(out)) mark('t8', 'Office 365');
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t6 — SO actualizado: último hotfix dentro de 90 días.
      tasks.push(
        (async () => {
          try {
            const out = await withTimeout(runPs(PS_HOTFIX), CHECK_TIMEOUT_MS);
            const fecha = parseHotfixDate(out);
            if (fecha) {
              detalles.ultimoHotfix = fecha;
              if (isHotfixRecent(fecha, now, HOTFIX_MAX_DAYS)) mark('t6');
            }
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t7 — Antivirus instalado y actualizado (SecurityCenter2).
      // Si SecurityCenter2 lista varios, se prefiere el habilitado y al
      // día y nunca Windows Defender cuando hay otro activo. La versión
      // se busca por nombre normalizado + publisher en desinstalación;
      // para ESET, la fuente fiable es su registro (ProductVersion) y,
      // si no, la versión de egui.exe/ekrn.exe, ANTES que la de
      // desinstalación (que no siempre es la del producto). La fuente
      // queda en detalles.antivirusFuente; si ninguna fuente da una
      // versión segura, versiones.antivirus lleva solo el nombre.
      tasks.push(
        (async () => {
          try {
            const out = await withTimeout(runPs(PS_ANTIVIRUS), CHECK_TIMEOUT_MS);
            const products = parseAntivirusProducts(out);
            const selected = selectAntivirusProduct(products);
            if (!selected) return;
            let avVersion = '';
            let avFuente = '';
            // ESET: registro primero (fuente del producto).
            if (/eset/i.test(selected.name)) {
              try {
                const regOut = await withTimeout(runPs(PS_ESET_VERSION), CHECK_TIMEOUT_MS);
                const regVersion = parseEsetRegistryVersion(regOut);
                if (regVersion) {
                  avVersion = regVersion;
                  avFuente =
                    'registro ESET (HKLM\\SOFTWARE\\ESET\\ESET Security\\CurrentVersion\\Info\\ProductVersion)';
                }
              } catch (e) {
                /* respaldo por archivo / desinstalación */
              }
              // Respaldo por archivo: egui.exe / ekrn.exe.
              if (!avVersion) {
                const esetExes = [
                  'ESET\\ESET Security\\egui.exe',
                  'ESET\\ESET Security\\ekrn.exe',
                  'ESET\\ESET NOD32 Antivirus\\egui.exe',
                  'ESET\\ESET NOD32 Antivirus\\ekrn.exe',
                ];
                for (const pf of programFiles) {
                  if (avVersion) break;
                  for (const rel of esetExes) {
                    const exe = pth.join(pf, rel);
                    try {
                      if (fileExists(exe)) {
                        const fvOut = await withTimeout(
                          runPs(`(Get-Item '${exe.replace(/'/g, "''")}').VersionInfo.FileVersion`),
                          CHECK_TIMEOUT_MS
                        );
                        const fv = parseFileVersion(fvOut);
                        if (fv) {
                          avVersion = fv;
                          avFuente = 'archivo ' + rel.split('\\').pop();
                          break;
                        }
                      }
                    } catch (e) {
                      /* siguiente exe */
                    }
                  }
                }
              }
            }
            // Desinstalación (nombre normalizado + publisher).
            if (!avVersion) {
              try {
                const found = findAntivirusVersion(selected.name, await getUninstallVersions());
                avVersion = found.version;
                avFuente = found.source;
              } catch (e) {
                /* sin versión */
              }
            }
            versiones.antivirus = avVersion
              ? selected.name + ' ' + avVersion
              : selected.name;
            if (avVersion && avFuente) detalles.antivirusFuente = avFuente;
            if (selected.enabled && selected.upToDate) {
              detalles.antivirus = selected.name;
              mark('t7');
            }
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // Agente ESET Management Agent (2.3.8): NO es antivirus y NO
      // afecta a t7. Se detecta por su clave de desinstalación
      // (DisplayName 'ESET Management Agent', DisplayVersion), con
      // respaldo en la versión de archivo de ERAAgent.exe; el servicio
      // EraAgentSvc o el proceso ERAAgent.exe confirman que el agente
      // está presente. versiones.esetAgent lleva solo la versión
      // ('11.1.1234.0'); si no está instalado, no va nada (nunca se
      // inventa una versión). La fuente queda en
      // detalles.esetAgentFuente. La desinstalación o el exe ya
      // acreditan que está instalado; la confirmación por
      // servicio/proceso solo se registra, no condiciona la versión.
      tasks.push(
        (async () => {
          try {
            let agentVersion = '';
            let agentFuente = '';
            // 1) Desinstalación: DisplayName + DisplayVersion.
            try {
              const v = findEsetAgentVersion(await getUninstallVersions());
              if (v) {
                agentVersion = v;
                agentFuente = 'desinstalación';
              }
            } catch (e) {
              /* respaldo por archivo */
            }
            // 2) Respaldo por archivo: ERAAgent.exe (FileVersion).
            if (!agentVersion) {
              for (const pf of programFiles) {
                if (agentVersion) break;
                const exe = pth.join(pf, 'ESET\\ESET Management Agent\\ERAAgent.exe');
                try {
                  if (fileExists(exe)) {
                    const fvOut = await withTimeout(
                      runPs(`(Get-Item '${exe.replace(/'/g, "''")}').VersionInfo.FileVersion`),
                      CHECK_TIMEOUT_MS
                    );
                    const fv = parseFileVersion(fvOut);
                    if (fv) {
                      agentVersion = fv;
                      agentFuente = 'archivo ERAAgent.exe';
                      break;
                    }
                  }
                } catch (e) {
                  /* siguiente ruta */
                }
              }
            }
            if (!agentVersion) return;
            // 3) Confirmación: servicio EraAgentSvc o proceso ERAAgent.exe.
            let confirmed = false;
            try {
              const svcOut = await withTimeout(runPs(PS_SERVICES_ESET_AGENT), CHECK_TIMEOUT_MS);
              if (/EraAgentSvc/i.test(svcOut)) confirmed = true;
            } catch (e) {
              /* sin servicios */
            }
            if (!confirmed) {
              try {
                const procs = await getProcessNames();
                if (procs.some((n) => /eraagent/i.test(n))) confirmed = true;
              } catch (e) {
                /* sin procesos */
              }
            }
            versiones.esetAgent = agentVersion;
            detalles.esetAgentFuente =
              agentFuente + (confirmed ? ' (confirmado por servicio/proceso)' : '');
          } catch (e) {
            /* sin agente */
          }
        })()
      );

      // t11 — Inicio rápido desactivado (HiberbootEnabled == 0).
      tasks.push(
        (async () => {
          try {
            const out = await withTimeout(runPs(PS_HIBERBOOT), CHECK_TIMEOUT_MS);
            if (parseHiberbootEnabled(out) === true) mark('t11');
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t9 — Impresoras configuradas (al menos una real, sin virtuales).
      tasks.push(
        (async () => {
          try {
            // getPrinterNames() ya devuelve un array: se filtra directo
            // (parsePrinters() espera texto y haría String(array)).
            const real = (await getPrinterNames()).filter((n) => !isVirtualPrinter(n));
            if (real.length) {
              detalles.impresoras = real.length;
              // 2.5.0: el nombre de la primera impresora real (la app
              // del teléfono lo lee en d.impresora/detalles.impresora
              // para el mantenimiento).
              detalles.impresora = real[0];
              mark('t9');
            }
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t10 — VPN configurada (cliente conocido o adaptador VPN/TAP).
      tasks.push(
        (async () => {
          try {
            const names = await getUninstallNames();
            if (hasName(names, VPN_CLIENT_RE)) {
              mark('t10');
              return;
            }
            const out = await withTimeout(runPs(PS_VPN_ADAPTERS), CHECK_TIMEOUT_MS);
            if (parseVpnAdapters(out).length) mark('t10');
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t21/t22/t23 — Lapi Fox / Alfaweb / Alfaprinter: desinstalación,
      // procesos o carpetas de Program Files. Alfaweb (2.3.5) acepta las
      // variantes 'Alfa Web', 'AlfaLab' y 'Alfa Lab' (ALFAWEB_RE), pero
      // NUNCA un nombre que case con /print/i: un 'Alfaprinter' no es
      // Alfaweb. Alfaweb ADEMÁS se busca como acceso directo (.lnk o
      // .url, por nombre o destino) en el Escritorio real (PowerShell +
      // registro + OneDrive con empresa + público) y en el Menú Inicio:
      // en los equipos de Gerardo se accede por icono, no está instalado.
      // Alfaprinter ADEMÁS cuenta como impresora instalada (Get-Printer,
      // /alfa/i).
      tasks.push(
        (async () => {
          try {
            const [names, procs, scan] = await Promise.all([
              getUninstallNames(),
              getProcessNames(),
              getDesktopScan(),
            ]);
            const pfEntries = programFiles.flatMap((pf) => listDir(pf));
            const found = (re) =>
              hasName(names, re) || hasName(procs, re) || hasName(pfEntries, re);
            // Alfaweb por nombre en desinstalación/procesos/carpetas,
            // con las variantes y sin los nombres de impresora.
            const foundAlfaweb = (arr) =>
              arr.some((n) => ALFAWEB_RE.test(n) && !/print/i.test(n));
            if (found(/lapi/i)) mark('t21');
            if (
              foundAlfaweb(names) ||
              foundAlfaweb(procs) ||
              foundAlfaweb(pfEntries) ||
              scan.alfaweb
            ) mark('t22');
            let printerAlfa = false;
            try {
              const printers = await getPrinterNames();
              printerAlfa = printers.some((n) => /alfa/i.test(n));
            } catch (e) {
              /* sin impresoras */
            }
            if (found(/alfaprinter/i) || scan.alfaprinter || printerAlfa) mark('t23');
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t12 — Invgate Insight (agente): servicio de Windows
      // (Get-Service *invgate*), proceso, clave de desinstalación que
      // coincida con /invgate/i, o carpeta en Program Files. Si se
      // encuentra, detalles.invgate guarda el nombre y la versión del
      // agente cuando se conocen (ej. 'Invgate Insight Agent 2.5.1');
      // si solo se conoce el nombre, solo el nombre.
      tasks.push(
        (async () => {
          try {
            const [names, procs] = await Promise.all([
              getUninstallNames(),
              getProcessNames(),
            ]);
            const pfEntries = programFiles.flatMap((pf) => listDir(pf));
            let services = [];
            try {
              const out = await withTimeout(runPs(PS_SERVICES_INVGATE), CHECK_TIMEOUT_MS);
              services = parseInvgateServices(out);
            } catch (e) {
              /* sin servicios */
            }
            let invgateVersion = '';
            try {
              const entries = await getUninstallVersions();
              const invgateEntry =
                entries.find((e) => /invgate/i.test(String(e.name || ''))) || null;
              invgateVersion = invgateEntry ? str(invgateEntry.version).trim() : '';
            } catch (e) {
              /* sin versión */
            }
            const uninstallEntry = names.find((n) => /invgate/i.test(n));
            const serviceEntry = services.length ? services[0] : null;
            const procEntry = procs.find((n) => /invgate/i.test(n));
            const folderEntry = pfEntries.find((n) => /invgate/i.test(n));
            const foundName =
              uninstallEntry ||
              (serviceEntry && (serviceEntry.displayName || serviceEntry.name)) ||
              procEntry ||
              folderEntry ||
              '';
            if (foundName) {
              detalles.invgate = invgateVersion
                ? (uninstallEntry || foundName) + ' ' + invgateVersion
                : foundName;
              mark('t12');
            }
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // t24 — Accesos directos de historia clínica Y estudios de gabinete
      // (.lnk o .url, por nombre o destino, en el Escritorio real y en
      // el Menú Inicio). Historia acepta 'hcweb', 'HC Web' (con espacio)
      // e 'historia (clínica)'; hacen falta los dos, pueden ser archivos
      // distintos.
      tasks.push(
        (async () => {
          try {
            const scan = await getDesktopScan();
            if (scan.historia && scan.gabinete) mark('t24');
          } catch (e) {
            /* sin marcar */
          }
        })()
      );

      // Políticas de seguridad (2.5.0, Mantenimientos Preventivos;
      // 2.5.5 lee además la directiva local de gpedit.msc):
      // 1) Registry.pol (Machine + User) para InactivityTimeoutSecs y
      //    ScreenSaveTimeOut/ScreenSaveActive — fuente 'gpedit
      //    (Registry.pol)'.
      // 2) `secedit /export` para las directivas de cuenta
      //    (MaximumPasswordAge, MinimumPasswordLength, PasswordComplexity,
      //    LockoutBadCount, LockoutDuration) — fuente 'directiva
      //    (secedit)'. secedit necesita administrador: si falla, se cae
      //    a `net accounts` — fuente 'net accounts'.
      // 3) Respaldo: las lecturas de registro actuales (PS
      //    InactivityTimeoutSecs y ScreenSaveTimeOut) — fuente 'registro'.
      // El bloqueo efectivo es el menor de los valores presentes y > 0
      // (el que se dispara primero); si ninguno se puede leer,
      // bloqueoSegundos va null (sin dato, no inventado). LockoutDuration
      // 0 = bloqueo hasta desbloqueo manual (bloqueoManual: true, cumple
      // el bloqueo). detalles.politicas lleva los valores crudos + los
      // campos cumple* (misma lógica que la app del teléfono);
      // detalles.politicasFuente dice de dónde salió cada valor. Solo se
      // escribe detalles.politicas si al menos un valor se pudo leer. No
      // es un punto del checklist: no marca ningún t*.
      tasks.push(
        (async () => {
          try {
            // (2.5.5) Directiva local: Registry.pol de equipo y usuario.
            let gpol = {};
            try {
              const windir = process.env.SystemRoot || 'C:\\Windows';
              const polMachine = pth.join(windir, 'System32', 'GroupPolicy', 'Machine', 'Registry.pol');
              const polUser = pth.join(windir, 'System32', 'GroupPolicy', 'User', 'Registry.pol');
              const bMachine = await readFileBin(polMachine);
              const bUser = await readFileBin(polUser);
              gpol = Object.assign({}, parseRegistryPol(bMachine), parseRegistryPol(bUser));
            } catch (e) {
              /* sin almacén de directiva local */
            }
            // (2.5.5) Directivas de cuenta: secedit (admin) o net accounts.
            let sec = null;
            try {
              const tmpDir = process.env.TEMP || process.env.TMP || 'C:\\Windows\\Temp';
              const cfg = pth.join(tmpDir, 'checklist-soporte-secedit.inf');
              await withTimeout(runCmd('secedit', ['/export', '/cfg', cfg, '/quiet']), CHECK_TIMEOUT_MS);
              const inf = await readFileBin(cfg);
              sec = parseSeceditInf(inf);
            } catch (e) {
              /* secedit sin permisos o sin archivo: cae a net accounts */
            }
            let na = { cambioDias: null, minLongitud: null, bloqueoIntentos: null };
            try {
              const out = await withTimeout(runCmd('net', ['accounts']), CHECK_TIMEOUT_MS);
              na = parseNetAccounts(out);
            } catch (e) {
              /* sin política de cuentas */
            }
            // Por valor: secedit manda si trae el dato; si no, net accounts.
            const secVal = (k) => (sec && sec[k] !== null && sec[k] !== undefined ? sec[k] : null);
            const cuenta = {
              cambioDias: secVal('cambioDias') !== null ? secVal('cambioDias') : na.cambioDias,
              minLongitud: secVal('minLongitud') !== null ? secVal('minLongitud') : na.minLongitud,
              bloqueoIntentos: secVal('bloqueoIntentos') !== null ? secVal('bloqueoIntentos') : na.bloqueoIntentos,
            };
            const srcCuenta = (k, v) => {
              if (v === null) return null;
              return secVal(k) !== null ? 'directiva (secedit)' : 'net accounts';
            };
            // Inactividad y protector: Registry.pol primero, registro (PS) después.
            let inactivity = null;
            let inactivityFuente = null;
            if (gpol.InactivityTimeoutSecs !== undefined && gpol.InactivityTimeoutSecs !== null) {
              inactivity = Number(gpol.InactivityTimeoutSecs);
              if (!Number.isFinite(inactivity)) inactivity = null;
              else inactivityFuente = 'gpedit (Registry.pol)';
            }
            if (inactivity === null) {
              try {
                const out = await withTimeout(runPs(PS_INACTIVITY_TIMEOUT), CHECK_TIMEOUT_MS);
                inactivity = parseInactivityTimeout(out);
                if (inactivity !== null) inactivityFuente = 'registro';
              } catch (e) {
                /* sin directiva de grupo */
              }
            }
            let screen = { active: null, timeout: null };
            let screenFuente = null;
            if (gpol.ScreenSaveTimeOut !== undefined && gpol.ScreenSaveTimeOut !== null) {
              screen.timeout = Number(gpol.ScreenSaveTimeOut);
              if (!Number.isFinite(screen.timeout)) screen.timeout = null;
              else {
                screenFuente = 'gpedit (Registry.pol)';
                screen.active = gpol.ScreenSaveActive !== undefined && gpol.ScreenSaveActive !== null
                  ? Number(gpol.ScreenSaveActive) !== 0
                  : true;
              }
            }
            if (screen.timeout === null) {
              try {
                const out = await withTimeout(runPs(PS_SCREENSAVE), CHECK_TIMEOUT_MS);
                screen = parseScreenSave(out);
                if (screen.timeout !== null) screenFuente = 'registro';
              } catch (e) {
                /* sin protector */
              }
            }
            // Bloqueo efectivo: el menor de los valores presentes y > 0.
            const cands = [];
            if (inactivity !== null && inactivity > 0) cands.push(inactivity);
            if (screen.active && screen.timeout !== null && screen.timeout > 0) {
              cands.push(screen.timeout);
            }
            const bloqueo = cands.length ? Math.min.apply(null, cands) : null;
            const bloqueoManual = !!(sec && sec.bloqueoManual);
            const fuentes = [];
            const addFuente = (f) => { if (f && fuentes.indexOf(f) < 0) fuentes.push(f); };
            addFuente(srcCuenta('cambioDias', cuenta.cambioDias));
            addFuente(srcCuenta('minLongitud', cuenta.minLongitud));
            addFuente(srcCuenta('bloqueoIntentos', cuenta.bloqueoIntentos));
            if (inactivity !== null && inactivity > 0) addFuente(inactivityFuente);
            if (screen.active && screen.timeout !== null && screen.timeout > 0) addFuente(screenFuente);
            if (bloqueoManual) addFuente('directiva (secedit)');
            if (
              cuenta.cambioDias !== null ||
              cuenta.minLongitud !== null ||
              cuenta.bloqueoIntentos !== null ||
              bloqueo !== null ||
              bloqueoManual
            ) {
              detalles.politicas = politicasCumple({
                cambioDias: cuenta.cambioDias,
                minLongitud: cuenta.minLongitud,
                bloqueoIntentos: cuenta.bloqueoIntentos,
                bloqueoSegundos: bloqueo,
                bloqueoManual: bloqueoManual,
                lockoutSegundos: sec ? sec.lockoutSegundos : null,
                complejidad: sec ? sec.complejidad : null,
              });
              if (fuentes.length) detalles.politicasFuente = fuentes.join(' + ');
            }
          } catch (e) {
            /* sin políticas */
          }
        })()
      );

      // Usuario 'sistemas' (2.5.0, Mantenimientos Preventivos): cuenta
      // local Get-LocalUser 'sistemas' o perfil C:\Users\sistemas
      // (Gerardo: "cuenta/perfil de Windows con el nombre de sistemas").
      // detalles.usuarioSistemas es booleano; la fuente queda en
      // detalles.usuarioSistemasFuente. Solo se escribe si al menos una
      // de las dos pruebas se pudo correr (si PowerShell está roto, sin
      // dato, no un falso "No"). No es un punto del checklist.
      tasks.push(
        (async () => {
          try {
            let cuenta = { existe: false, habilitada: null };
            let cuentaProbada = false;
            try {
              const out = await withTimeout(runPs(PS_LOCAL_USER_SISTEMAS), CHECK_TIMEOUT_MS);
              cuenta = parseLocalUserSistemas(out);
              cuentaProbada = true;
            } catch (e) {
              /* sin cuenta local */
            }
            let perfil = false;
            let perfilProbado = false;
            try {
              const usersDir = userProfile ? pth.dirname(userProfile) : '';
              if (usersDir) {
                perfil = fileExists(pth.join(usersDir, 'sistemas'));
                perfilProbado = true;
              }
            } catch (e) {
              /* sin perfil */
            }
            if (cuenta.existe || perfil) {
              detalles.usuarioSistemas = true;
              const fuentes = [];
              if (cuenta.existe) {
                fuentes.push(
                  'cuenta local' + (cuenta.habilitada === false ? ' (deshabilitada)' : '')
                );
              }
              if (perfil) fuentes.push('perfil C:\\Users\\sistemas');
              detalles.usuarioSistemasFuente = fuentes.join(' + ');
            } else if (cuentaProbada && perfilProbado) {
              detalles.usuarioSistemas = false;
              detalles.usuarioSistemasFuente = 'sin cuenta ni perfil';
            }
          } catch (e) {
            /* sin dato */
          }
        })()
      );
    }

    await Promise.allSettled(tasks);
    // anydeskId / anydeskAlias solo van si se determinaron; si AnyDesk
    // no está instalado o no se pudo leer el ID, no van (nunca inventado).
    return {
      checks,
      detalles,
      versiones,
      ...(anydeskInfo.id ? { anydeskId: anydeskInfo.id } : {}),
      ...(anydeskInfo.alias ? { anydeskAlias: anydeskInfo.alias } : {}),
    };
  } catch (e) {
    return { checks: {}, detalles: {}, versiones: {} };
  }
}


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
// Solucionar problemas (275): áreas nuevas. Red: adaptadores, IP,
// puerta de enlace, ping al router y a internet, DNS. Audio:
// dispositivos de sonido + servicio Audiosrv. Pantalla azul:
// eventos 1001 del registro del sistema + minidumps. Arranque:
// LastBootUpTime + programas de inicio. Antivirus: estado de
// Defender (o del producto de SecurityCenter2). Video:
// controladoras de video + monitores.
const PS_SOL_RED = `Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)|$($_.MacAddress)" }`;
const PS_SOL_IPCONF = `Get-NetIPConfiguration -ErrorAction SilentlyContinue | ForEach-Object { $ip = ($_.IPv4Address | Select-Object -First 1).IPAddress; $gw = ($_.IPv4DefaultGateway | Select-Object -First 1).NextHop; $dns = ($_.DNSServer.ServerAddresses -join ','); "$($_.InterfaceAlias)|$ip|$gw|$dns" }`;
const PS_SOL_DNS = `try { $r = Resolve-DnsName 'www.google.com' -ErrorAction Stop; 'SOL-DNS-OK' } catch { 'SOL-DNS-NO' }`;
const PS_SOL_AUDIO = `Get-CimInstance Win32_SoundDevice -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)" }; Get-Service Audiosrv -ErrorAction SilentlyContinue | ForEach-Object { "SERVICIO|$($_.Status)" }`;
const PS_SOL_BSOD = `Get-WinEvent -FilterHashtable @{LogName='System'; ID=1001} -MaxEvents 5 -ErrorAction SilentlyContinue | ForEach-Object { "$($_.TimeCreated.ToString('yyyy-MM-dd HH:mm'))|$($_.Properties[0].Value)" }; $m = Get-ChildItem 'C:\\Windows\\Minidump\\*.dmp' -ErrorAction SilentlyContinue; "MINIDUMP|$($m.Count)"`;
const PS_SOL_ARRANQUE = `$o = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue; if ($o) { $o.LastBootUpTime }`;
const PS_SOL_ANTIVIRUS = `$m = Get-MpComputerStatus -ErrorAction SilentlyContinue; if ($m) { "DEFENDER|$($m.AntivirusEnabled)|$($m.RealTimeProtectionEnabled)|$($m.AntivirusSignatureLastUpdated)" } else { Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct -ErrorAction SilentlyContinue | ForEach-Object { "AV|$($_.displayName)|$($_.productState)" } }`;
const PS_SOL_VIDEO = `Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)" }; $mon = Get-CimInstance Win32_DesktopMonitor -ErrorAction SilentlyContinue; "MONITOR|$($mon.Count)"`;
// Solucionar problemas (276): revisiones en vivo de SOLO LECTURA.
// Procesos top por % de CPU (Win32_PerfFormattedData; los duplicados
// vienen como "chrome#2"), servicios clave, últimos errores del
// registro del sistema y espacio por unidad. Nada de esto escribe,
// borra ni cambia nada: solo lee el estado actual de la PC.
const PS_SOL_PROC_TOP = `Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' } | Sort-Object PercentProcessorTime -Descending | Select-Object -First 5 | ForEach-Object { "$($_.Name)|$($_.PercentProcessorTime)|$([math]::Round($_.WorkingSet/1MB))" }`;
const PS_SOL_SERVICIOS = `Get-Service Spooler,Audiosrv,WinDefend,wuauserv,Dhcp,Dnscache -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Status)|$($_.DisplayName)" }`;
const PS_SOL_EVENTOS_ERROR = `Get-WinEvent -FilterHashtable @{LogName='System'; Level=2} -MaxEvents 8 -ErrorAction SilentlyContinue | ForEach-Object { "$($_.TimeCreated.ToString('yyyy-MM-dd HH:mm'))|$($_.ProviderName)|$($_.Id)" }`;
const PS_SOL_DISCOS = `Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Name)|$($_.Used)|$($_.Free)" }`;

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
// Líneas "Nombre|Status|MacAddress" de Get-NetAdapter.
function parseSolRed(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { nombre: parts[0] || '', estado: parts[1] || '', conectado: /^(up|conectado)$/i.test(parts[1] || ''), ip: '' };
  }).filter((x) => x.nombre);
}

// Líneas "Alias|IP|PuertaEnlace|DNS" de Get-NetIPConfiguration.
function parseSolIpConfig(output) {
  return splitLines(output).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { alias: parts[0] || '', ip: parts[1] || '', puertaEnlace: parts[2] || '', dns: parts[3] || '' };
  }).filter((x) => x.alias);
}

// Salida de Test-Connection -Quiet: 'True' -> true, 'False' -> false.
function parseSolPing(output) {
  const s = String(output || '').trim().toLowerCase();
  if (s.indexOf('true') !== -1) return true;
  if (s.indexOf('false') !== -1) return false;
  return null;
}

function buildSolPingScript(destino) {
  const d = String(destino || '').replace(/'/g, '');
  return "Test-Connection -ComputerName '" + d + "' -Count 1 -Quiet -ErrorAction SilentlyContinue";
}

// Líneas "Nombre|Status" de Win32_SoundDevice + "SERVICIO|Status".
function parseSolAudio(output) {
  const dispositivos = [];
  let servicioAudio = '';
  splitLines(output).forEach((line) => {
    const parts = line.split('|').map((p) => p.trim());
    if (parts[0] === 'SERVICIO') { servicioAudio = parts[1] || ''; return; }
    if (parts[0]) dispositivos.push({ nombre: parts[0], estado: parts[1] || '' });
  });
  return { dispositivos, servicioAudio };
}

// Líneas "yyyy-MM-dd HH:mm|código" de los eventos 1001 + "MINIDUMP|n".
function parseSolEventosAzules(output) {
  const eventos = [];
  let minidumps = 0;
  splitLines(output).forEach((line) => {
    const parts = line.split('|').map((p) => p.trim());
    if (parts[0] === 'MINIDUMP') { minidumps = Number(parts[1]) || 0; return; }
    if (parts[0]) eventos.push({ fecha: parts[0], codigo: parts[1] || '' });
  });
  return { eventos, minidumps };
}

// Fecha WMI "AAAAMMDDHHMMSS.mmmmmm+UUU" -> segundos desde el arranque
// (null si no se puede leer).
function parseSolArranqueSeg(output) {
  const m = String(output || '').match(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
  if (!m) return null;
  const boot = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  const seg = Math.round((Date.now() - boot) / 1000);
  return Number.isFinite(seg) && seg >= 0 ? seg : null;
}

// "DEFENDER|AntivirusEnabled|RealTimeProtectionEnabled|FechaFirma" o
// "AV|Nombre|productState" (SecurityCenter2, con decodeProductState).
// definicionesViejas: firma de más de 7 días.
function parseSolAntivirus(output) {
  let antivirus = null;
  splitLines(output).forEach((line) => {
    const parts = line.split('|').map((p) => p.trim());
    if (parts[0] === 'DEFENDER') {
      const firma = parts[3] ? new Date(parts[3]).getTime() : NaN;
      antivirus = { nombre: 'Windows Defender', activo: /^true$/i.test(parts[1] || ''), proteccionTiempoReal: /^true$/i.test(parts[2] || ''), definicionesViejas: Number.isFinite(firma) ? (Date.now() - firma > 7 * 86400000) : null };
    } else if (parts[0] === 'AV' && parts[1]) {
      const dec = decodeProductState(parts[2]);
      antivirus = { nombre: parts[1], activo: dec.enabled, proteccionTiempoReal: null, definicionesViejas: dec.upToDate === false ? true : null };
    }
  });
  return antivirus;
}

// Líneas "Nombre|Status" de Win32_VideoController + "MONITOR|n".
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
}

function buildSolAccesosScript(nombre) {
  const n = psEscape(nombre);
  return "$sh = New-Object -ComObject WScript.Shell; Get-ChildItem \"$env:USERPROFILE\\Desktop\\*.lnk\" -ErrorAction SilentlyContinue | Where-Object { $_.Name -like '*" + n + "*' } | ForEach-Object { $t = $sh.CreateShortcut($_.FullName).TargetPath; \"$($_.Name)|$t|$(Test-Path $t)\" }";
}

// Detalle de un proceso por nombre (solo lectura): "Nombre|PID|
// cpuSeg|memMB|inicio". El nombre va escapado con psEscape; el chat
// además solo pide procesos que la app ya haya listado.
function buildSolProcesoDetalleScript(nombre) {
  const n = psEscape(nombre);
  return "$p = Get-Process -Name '" + n + "' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($p) { \"$($p.ProcessName)|$($p.Id)|$([math]::Round($p.CPU,1))|$([math]::Round($p.WorkingSet/1MB))|$($p.StartTime.ToString('yyyy-MM-dd HH:mm'))\" }";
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
// Renovar IP: soltar y volver a pedir la dirección (solo red local,
// reversible). Limpieza de DNS: solo la caché, nada del usuario.
function buildRenovarIpScript() {
  return "try { ipconfig /release | Out-Null; ipconfig /renew | Out-Null; 'SOL-IP-OK' } catch { 'SOL-IP-FAIL' }";
}
function buildLimpiarDnsScript() {
  return "try { ipconfig /flushdns | Out-Null; 'SOL-DNS-OK' } catch { 'SOL-DNS-FAIL' }";
}
// Reiniciar el adaptador: apagar y encender (desconecta unos segundos;
// reversible). Requiere administrador si la app no está elevada.
function buildReiniciarAdaptadorScript(nombre) {
  const n = psEscape(nombre);
  return "try { Disable-NetAdapter -Name '" + n + "' -Confirm:$false -ErrorAction Stop; Start-Sleep -Seconds 2; Enable-NetAdapter -Name '" + n + "' -Confirm:$false -ErrorAction Stop; 'SOL-RED-OK' } catch { 'SOL-RED-FAIL' }";
}
function buildReiniciarAudioScript() {
  return "try { Restart-Service Audiosrv -Force -ErrorAction Stop; 'SOL-AUDIO-OK' } catch { 'SOL-AUDIO-FAIL' }";
}
// Antivirus (Defender): actualizar firmas, activar la protección en
// tiempo real y escaneo rápido (el escaneo corre en segundo plano y
// Start-MpScan vuelve de inmediato). Requieren administrador si la
// app no está elevada.
function buildActualizarAntivirusScript() {
  return "try { Update-MpSignature -ErrorAction Stop; 'SOL-AV-OK' } catch { 'SOL-AV-FAIL' }";
}
function buildActivarProteccionScript() {
  return "try { Set-MpPreference -DisableRealtimeMonitoring $false -ErrorAction Stop; 'SOL-AVP-OK' } catch { 'SOL-AVP-FAIL' }";
}
function buildEscaneoRapidoScript() {
  return "try { Start-MpScan -ScanType QuickScan -ErrorAction Stop; 'SOL-SCAN-OK' } catch { 'SOL-SCAN-FAIL' }";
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
    if (area === 'internet') {
      if (isWin) {
        const results = await Promise.all([
          withTimeout(runPs(PS_SOL_RED), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_IPCONF), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_DNS), CHECK_TIMEOUT_MS).catch(() => ''),
        ]);
        const adaptadores = parseSolRed(results[0]);
        const ipc = parseSolIpConfig(results[1]);
        ipc.forEach((c) => {
          const a = adaptadores.find((x) => x.nombre.toLowerCase() === String(c.alias || '').toLowerCase());
          if (a) a.ip = c.ip;
        });
        const puerta = (ipc.find((c) => c.puertaEnlace) || {}).puertaEnlace || '';
        let pingPuerta = null;
        if (puerta) pingPuerta = parseSolPing(await withTimeout(runPs(buildSolPingScript(puerta)), CHECK_TIMEOUT_MS).catch(() => ''));
        const pingInternet = parseSolPing(await withTimeout(runPs(buildSolPingScript('8.8.8.8')), CHECK_TIMEOUT_MS).catch(() => ''));
        const dnsOut = String(results[2] || '');
        return { ok: true, datos: { adaptadores, puertaEnlace: puerta, pingPuerta, pingInternet, dnsOk: dnsOut.indexOf('SOL-DNS-OK') !== -1 ? true : (dnsOut.indexOf('SOL-DNS-NO') !== -1 ? false : null) } };
      }
      const ifaces = await safe(() => si.networkInterfaces(), []);
      const adaptadores = (Array.isArray(ifaces) ? ifaces : []).filter((i) => i && i.iface && i.ip4 !== '127.0.0.1').map((i) => ({ nombre: i.iface, estado: i.operstate || '', conectado: String(i.operstate || '').toLowerCase() === 'up', ip: i.ip4 || '' }));
      const puerta = await safe(() => si.networkGatewayDefault(), '');
      const lat = await withTimeout(safe(() => si.inetLatency('8.8.8.8'), null), 10000).catch(() => null);
      return { ok: true, datos: { adaptadores, puertaEnlace: puerta || '', pingPuerta: null, pingInternet: (typeof lat === 'number' && lat >= 0) ? true : null, dnsOk: null, nota: 'En Linux no se hace ping a la puerta de enlace ni se revisa el DNS.' } };
    }
    if (area === 'sonido') {
      if (!isWin) return { ok: false, error: 'La revisión de audio solo funciona en Windows.' };
      const out = await withTimeout(runPs(PS_SOL_AUDIO), CHECK_TIMEOUT_MS).catch(() => '');
      const audio = parseSolAudio(out);
      return { ok: true, datos: { dispositivos: audio.dispositivos, servicioAudio: audio.servicioAudio } };
    }
    if (area === 'pantallaAzul') {
      if (!isWin) return { ok: false, error: 'La revisión de pantalla azul solo funciona en Windows.' };
      const out = await withTimeout(runPs(PS_SOL_BSOD), CHECK_TIMEOUT_MS).catch(() => '');
      return { ok: true, datos: parseSolEventosAzules(out) };
    }
    if (area === 'inicioLento') {
      if (isWin) {
        const results = await Promise.all([
          withTimeout(runPs(PS_SOL_ARRANQUE), CHECK_TIMEOUT_MS).catch(() => ''),
          withTimeout(runPs(PS_SOL_INICIO), CHECK_TIMEOUT_MS).catch(() => ''),
        ]);
        return { ok: true, datos: { arranqueSeg: parseSolArranqueSeg(results[0]), inicio: parseSolInicio(results[1]) } };
      }
      return { ok: true, datos: { arranqueSeg: null, inicio: [], nota: 'En Linux no se mide el tiempo de arranque ni los programas de inicio.' } };
    }
    if (area === 'virus') {
      if (!isWin) return { ok: false, error: 'La revisión del antivirus solo funciona en Windows.' };
      const out = await withTimeout(runPs(PS_SOL_ANTIVIRUS), CHECK_TIMEOUT_MS).catch(() => '');
      return { ok: true, datos: { antivirus: parseSolAntivirus(out) } };
    }
    if (area === 'pantallaNegra') {
      if (!isWin) return { ok: false, error: 'La revisión de video solo funciona en Windows.' };
      const out = await withTimeout(runPs(PS_SOL_VIDEO), CHECK_TIMEOUT_MS).catch(() => '');
      return { ok: true, datos: parseSolVideo(out) };
    }
    return { ok: false, error: 'Área desconocida.' };
  } catch (e) {
    return { ok: false, error: 'No se pudo completar la revisión.' };
  }
}

// Revisiones en vivo de SOLO LECTURA (276). Lista fija: la IA del chat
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
      case 'renovarIp': {
        if (!isWin) return { ok: false, error: 'Renovar la IP solo funciona en Windows.' };
        const out = await withTimeout(runPs(buildRenovarIpScript()), CHECK_TIMEOUT_MS);
        if (!parseSolOk(out, 'SOL-IP-OK')) return { ok: false, error: 'No se pudo renovar la dirección IP.', manual: 'Reinicia el módem/router y vuelve a intentarlo.' };
        return { ok: true, mensaje: 'Dirección IP renovada.' };
      }
      case 'limpiarDns': {
        if (!isWin) return { ok: false, error: 'Limpiar el DNS solo funciona en Windows.' };
        const out = await withTimeout(runPs(buildLimpiarDnsScript()), CHECK_TIMEOUT_MS);
        if (!parseSolOk(out, 'SOL-DNS-OK')) return { ok: false, error: 'No se pudo limpiar la caché de DNS.' };
        return { ok: true, mensaje: 'Caché de DNS limpia.' };
      }
      case 'reiniciarAdaptador': {
        if (!isWin) return { ok: false, error: 'Reiniciar el adaptador solo funciona en Windows.' };
        if (!param) return { ok: false, error: 'Falta el nombre del adaptador.' };
        const r = await conAdminSiHaceFalta(buildReiniciarAdaptadorScript(param));
        if (!parseSolOk(r.output, 'SOL-RED-OK')) return { ok: false, error: 'No se pudo reiniciar el adaptador de red.' };
        return { ok: true, mensaje: 'Adaptador de red reiniciado.' };
      }
      case 'reiniciarAudio': {
        if (!isWin) return { ok: false, error: 'Reiniciar el audio solo funciona en Windows.' };
        const r = await conAdminSiHaceFalta(buildReiniciarAudioScript());
        if (!parseSolOk(r.output, 'SOL-AUDIO-OK')) return { ok: false, error: 'No se pudo reiniciar el servicio de audio.' };
        return { ok: true, mensaje: 'Servicio de audio reiniciado.' };
      }
      case 'actualizarAntivirus': {
        if (!isWin) return { ok: false, error: 'Actualizar el antivirus solo funciona en Windows.' };
        const r = await conAdminSiHaceFalta(buildActualizarAntivirusScript());
        if (!parseSolOk(r.output, 'SOL-AV-OK')) return { ok: false, error: 'No se pudieron actualizar las definiciones del antivirus.' };
        return { ok: true, mensaje: 'Definiciones del antivirus actualizadas.' };
      }
      case 'activarProteccion': {
        if (!isWin) return { ok: false, error: 'Activar la protección solo funciona en Windows.' };
        const r = await conAdminSiHaceFalta(buildActivarProteccionScript());
        if (!parseSolOk(r.output, 'SOL-AVP-OK')) return { ok: false, error: 'No se pudo activar la protección en tiempo real.' };
        return { ok: true, mensaje: 'Protección en tiempo real activada.' };
      }
      case 'escaneoRapido': {
        if (!isWin) return { ok: false, error: 'El escaneo solo funciona en Windows.' };
        const r = await conAdminSiHaceFalta(buildEscaneoRapidoScript());
        if (!parseSolOk(r.output, 'SOL-SCAN-OK')) return { ok: false, error: 'No se pudo iniciar el escaneo rápido.' };
        return { ok: true, mensaje: 'Escaneo rápido iniciado: corre en segundo plano, puedes seguir usando la PC.' };
      }
      default:
        return { ok: false, error: 'Arreglo desconocido.' };
    }
  } catch (e) {
    return { ok: false, error: 'No se pudo hacer el arreglo.' };
  }
}


// --- Limpiar menú Inicio de Windows 11 (282) ---
// Quita las apps ancladas y limpia/oculta Recomendaciones para el
// usuario ACTUAL (sin UAC): LayoutModification.json con pinnedList []
// + ConfigureStartPins con pinnedList [] (HKCU PolicyManager) +
// HideRecommendedSection y Start_TrackProgs / Start_TrackDocs /
// Start_IrisRecommendations en 0 (HKCU Explorer\Advanced). Respalda
// LayoutModification.json y start2.bin con marca de tiempo en
// %LOCALAPPDATA%\ChecklistSoporte\respaldo-menu-inicio\<fecha>\ antes
// de reemplazarlos/borrarlos, y reinicia solo el proceso del menú
// Inicio (StartMenuExperienceHost; Windows lo relanza al abrir Inicio).
// NO borra programas ni archivos del usuario: el único Remove-Item es
// sobre la ruta exacta de start2.bin (sin comodines ni -Recurse), que
// Windows regenera. La confirmación la pide la app (showConfirm)
// antes de llamar aquí. Puede requerir cerrar sesión/reiniciar para
// verse completo.
const LIMPIAR_INICIO_TIMEOUT_MS = 60000;
function buildLimpiarMenuInicioScript() {
  return [
    "$ErrorActionPreference = 'Continue'",
    "$pasos = @(); $avisos = @(); $respaldos = @()",
    "$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'",
    "$backupDir = Join-Path $env:LOCALAPPDATA ('ChecklistSoporte\\respaldo-menu-inicio\\' + $stamp)",
    "try { New-Item -ItemType Directory -Path $backupDir -Force | Out-Null } catch { $avisos += 'No se pudo crear la carpeta de respaldo.' }",
    "$shellDir = Join-Path $env:LOCALAPPDATA 'Microsoft\\Windows\\Shell'",
    "$layout = Join-Path $shellDir 'LayoutModification.json'",
    "try {",
    "  if (-not (Test-Path -LiteralPath $shellDir)) { New-Item -ItemType Directory -Path $shellDir -Force | Out-Null }",
    "  if (Test-Path -LiteralPath $layout) { $dest = Join-Path $backupDir ('LayoutModification-' + $stamp + '.json'); Copy-Item -LiteralPath $layout -Destination $dest -Force; $respaldos += $dest }",
    "  $json = '{\"pinnedList\":[]}'",
    "  [System.IO.File]::WriteAllText($layout, $json, (New-Object System.Text.UTF8Encoding($false)))",
    "  $pasos += 'Anclados vacíos (LayoutModification.json con pinnedList []).'",
    "} catch { $avisos += ('No se pudo escribir LayoutModification.json: ' + $_.Exception.Message) }",
    "try {",
    "  $startKey = 'HKCU:\\Software\\Microsoft\\PolicyManager\\current\\device\\Start'",
    "  if (-not (Test-Path $startKey)) { New-Item -Path $startKey -Force | Out-Null }",
    "  New-ItemProperty -Path $startKey -Name 'ConfigureStartPins' -Value '{\"pinnedList\":[]}' -PropertyType String -Force | Out-Null",
    "  New-ItemProperty -Path $startKey -Name 'HideRecommendedSection' -Value 1 -PropertyType DWord -Force | Out-Null",
    "  $pasos += 'ConfigureStartPins vacío y Recomendaciones ocultas (HideRecommendedSection).'",
    "} catch { $avisos += ('No se pudo escribir ConfigureStartPins/HideRecommendedSection: ' + $_.Exception.Message) }",
    "try {",
    "  $advKey = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced'",
    "  foreach ($n in @('Start_TrackProgs','Start_TrackDocs','Start_IrisRecommendations')) { New-ItemProperty -Path $advKey -Name $n -Value 0 -PropertyType DWord -Force | Out-Null }",
    "  $pasos += 'Recomendaciones desactivadas (Start_TrackProgs, Start_TrackDocs, Start_IrisRecommendations en 0).'",
    "} catch { $avisos += ('No se pudieron desactivar las recomendaciones: ' + $_.Exception.Message) }",
    "$start2 = Join-Path $env:LOCALAPPDATA 'Packages\\Microsoft.Windows.StartMenuExperienceHost_cw5n1h2txyewy\\LocalState\\start2.bin'",
    "try { Stop-Process -Name 'StartMenuExperienceHost' -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 800; $pasos += 'Proceso del menú Inicio reiniciado (StartMenuExperienceHost).' } catch { $avisos += 'No se pudo reiniciar el proceso del menú Inicio.' }",
    "try {",
    "  if (Test-Path -LiteralPath $start2) {",
    "    $dest2 = Join-Path $backupDir ('start2-' + $stamp + '.bin')",
    "    Copy-Item -LiteralPath $start2 -Destination $dest2 -Force; $respaldos += $dest2",
    "    Remove-Item -LiteralPath $start2 -Force",
    "    $pasos += 'start2.bin respaldado y regenerado por Windows (sin anclados previos).'",
    "  } else { $pasos += 'Sin start2.bin previo: Windows lo creará limpio.' }",
    "} catch { $avisos += ('No se pudo respaldar/regenerar start2.bin: ' + $_.Exception.Message) }",
    "foreach ($p in $pasos) { 'PASO|' + $p }",
    "foreach ($a in $avisos) { 'AVISO|' + $a }",
    "foreach ($r in $respaldos) { 'RESPALDO|' + $r }",
    "if ($avisos.Count -eq 0) { 'INICIO-OK' } elseif ($pasos.Count -gt 0) { 'INICIO-PARCIAL' } else { 'INICIO-ERROR' }",
  ].join("\n");
}
function parseLimpiarMenuInicioOutput(output) {
  const pasos = [];
  const advertencias = [];
  const respaldos = [];
  let estado = '';
  splitLines(output).forEach((line) => {
    if (line.indexOf('PASO|') === 0) pasos.push(line.slice(5));
    else if (line.indexOf('AVISO|') === 0) advertencias.push(line.slice(6));
    else if (line.indexOf('RESPALDO|') === 0) respaldos.push(line.slice(9));
    else if (line === 'INICIO-OK') estado = 'ok';
    else if (line === 'INICIO-PARCIAL') estado = 'parcial';
    else if (line === 'INICIO-ERROR') estado = 'error';
  });
  return {
    ok: estado === 'ok',
    parcial: estado === 'parcial',
    pasos,
    advertencias,
    respaldos,
    requiereCerrarSesion: true,
    error: estado === 'error' ? 'No se pudo aplicar ningún paso de la limpieza.' : '',
  };
}
async function limpiarMenuInicio(overrides = {}) {
  const platform = overrides.platform || process.platform;
  if (platform !== 'win32') {
    return {
      ok: false,
      parcial: false,
      pasos: [],
      advertencias: ['Solo está disponible en la app de escritorio de Windows.'],
      respaldos: [],
      requiereCerrarSesion: false,
      error: 'Limpiar el menú Inicio solo está disponible en Windows.',
    };
  }
  const runLong = overrides.runPsLong || runPowerShellLong;
  try {
    const out = await runLong(buildLimpiarMenuInicioScript(), LIMPIAR_INICIO_TIMEOUT_MS);
    return parseLimpiarMenuInicioOutput(out);
  } catch (e) {
    return {
      ok: false,
      parcial: false,
      pasos: [],
      advertencias: [],
      respaldos: [],
      requiereCerrarSesion: false,
      error: 'No se pudo limpiar el menú Inicio: ' + str(e && e.message ? e.message : e).slice(0, 200),
    };
  }
}

// Impresión directa de etiqueta a la Zebra GC420t (293). Funciones
// puras para poder probarlas en node con impresoras simuladas; el
// render e impresión reales viven en main.js (BrowserWindow oculta
// + webContents.print por el driver del sistema).
function normalizarNombreImpresora(nombre) {
  return String(nombre || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}
function puntajeImpresoraZebra(impresora) {
  if (!impresora) return 0;
  const texto = normalizarNombreImpresora(
    [impresora.name, impresora.displayName, impresora.description]
      .filter(Boolean).join(' '));
  if (texto.indexOf('gc420t') !== -1) return 100;
  if (texto.indexOf('gc420') !== -1) return 90;
  if (texto.indexOf('zebra') !== -1 &&
      texto.indexOf('zdesigner') !== -1) return 80;
  if (texto.indexOf('zebra') !== -1) return 70;
  return 0;
}
function seleccionarImpresoraZebra(impresoras) {
  let mejor = null, mejorPuntaje = 0;
  (impresoras || []).forEach((impresora) => {
    const puntaje = puntajeImpresoraZebra(impresora);
    if (puntaje > mejorPuntaje) {
      mejor = impresora;
      mejorPuntaje = puntaje;
    }
  });
  return mejor;
}
function escaparHtmlEtiqueta(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function numeroEtiqueta(v, defecto, min, max) {
  const n = Number(v);
  if (!isFinite(n)) return defecto;
  return Math.min(max, Math.max(min, n));
}
// HTML de una etiqueta 56 × 25 mm, mismo contenido y geometría que
// la etiqueta Word: márgenes de página 50/30 twips (0,88/0,53 mm),
// texto a la izquierda y QR a la derecha a 3 puntos de la térmica
// de 203 dpi por módulo (16,89 mm para la URL actual).
function construirHtmlEtiquetaZebra(datos) {
  datos = datos || {};
  const nombrePt = numeroEtiqueta(datos.nombrePt, 10, 6, 14);
  const procedenciaPt = numeroEtiqueta(datos.procedenciaPt, 8.5, 6, 10);
  const qrMm = numeroEtiqueta(datos.qrMm, 16.89, 10, 20);
  const qrBase64 = String(datos.qrPngBase64 || '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const linea = (texto, pt, negrita, clase) => texto
    ? '<div class="' + clase + '" style="font-size:' + pt + 'pt;' +
      (negrita ? 'font-weight:700;' : '') + '">' +
      escaparHtmlEtiqueta(texto) + '</div>'
    : '';
  return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
    '<title>Etiqueta de inventario</title><style>' +
    '@page { size: 56mm 25mm; margin: 0; }' +
    '* { box-sizing: border-box; }' +
    'html, body { margin: 0; padding: 0; width: 56mm; height: 25mm; ' +
    'overflow: hidden; background: #fff; color: #000; ' +
    'font-family: Arial, Helvetica, sans-serif; }' +
    'body { padding: 0.53mm 0.88mm; }' +
    '.etiqueta { display: flex; align-items: center; width: 100%; height: 100%; }' +
    '.texto { flex: 1 1 auto; min-width: 0; padding: 0.7mm 1.1mm 0 0.9mm; }' +
    '.titulo { font-size: 14pt; font-weight: 700; line-height: 1; margin-bottom: 0.35mm; }' +
    '.fecha { font-size: 9.5pt; font-weight: 700; line-height: 1.05; margin-bottom: 0.18mm; }' +
    '.nombre { line-height: 1.05; margin-bottom: 0.14mm; white-space: nowrap; }' +
    '.procedencia { line-height: 1.05; margin-bottom: 0.14mm; white-space: nowrap; }' +
    '.equipo { font-size: 7pt; line-height: 1.05; white-space: nowrap; overflow: hidden; }' +
    '.serie { font-size: 7.5pt; line-height: 1.1; white-space: nowrap; overflow: hidden; }' +
    '.qr { flex: 0 0 auto; padding-right: 0.7mm; }' +
    '.qr img { display: block; width: ' + qrMm + 'mm; height: ' + qrMm +
    'mm; image-rendering: pixelated; }' +
    '</style></head><body><div class="etiqueta"><div class="texto">' +
    linea(datos.titulo || 'REVISADO', 14, true, 'titulo') +
    linea(datos.fechaHora, 9.5, true, 'fecha') +
    linea(datos.nombre, nombrePt, true, 'nombre') +
    linea(datos.procedencia, procedenciaPt, true, 'procedencia') +
    linea(datos.equipo, 7, false, 'equipo') +
    linea(datos.serie, 7.5, false, 'serie') +
    '</div><div class="qr"><img alt="QR" src="data:image/png;base64,' +
    qrBase64 + '"></div></div></body></html>';
}
function opcionesImpresionEtiquetaZebra(impresora, usarDialogo) {
  const opciones = {
    silent: !usarDialogo,
    printBackground: true,
    color: false,
    margins: { marginType: 'none' },
    landscape: false,
    scaleFactor: 100,
    pagesPerSheet: 1,
    collate: false,
    copies: 1,
    duplexMode: 'simplex',
    dpi: { horizontal: 203, vertical: 203 },
    pageSize: { width: 56000, height: 25000 },
  };
  if (impresora && impresora.name) opciones.deviceName = impresora.name;
  return opciones;
}

module.exports = {
  detectMachine,
  detectChecks,
  cleanSerial,
  discoTipoFromDisk,
  ramGBFromMem,
  isUsableIpv4,
  selectPrimaryInterface,
  ipTipoFromDhcp,
  parseIpDhcp,
  parseNetIpDhcp,
  listNetworks,
  parseAnydeskId,
  parseAnydeskAlias,
  parseAnydeskLocations,
  parseAnydeskConf,
  validarAnydeskId,
  conectarAnydesk,
  cleanDisplayIcon,
  parseUninstallNames,
  parseUninstallVersions,
  findUninstallVersion,
  parseInvgateServices,
  parseOsVersion,
  parseOsVersionDetailed,
  windowsBuildFromOsInfo,
  fixWindowsOsName,
  resolveWindowsOsName,
  resolveWindowsOsNameDetailed,
  parseFileVersion,
  decodeProductState,
  parseAntivirusProducts,
  parseHotfixDate,
  isHotfixRecent,
  parseHiberbootEnabled,
  parseNetAccounts,
  parseInactivityTimeout,
  parseScreenSave,
  parseLocalUserSistemas,
  politicasCumple,
  parseRegistryPol,
  parseSeceditInf,
  psEscape,
  buildVerificarPasswordScript,
  parseVerificarPasswordOutput,
  verificarPasswordSistemas,
  buildCambiarPasswordScript,
  runElevatedPsFile,
  cambiarPasswordSistemas,
  PS_IS_ADMIN,
  ELEVATED_TIMEOUT_MS,
  WUA_SEARCH_TIMEOUT_MS,
  WUA_INSTALL_TIMEOUT_MS,
  runPowerShellLong,
  buildBuscarActualizacionesScript,
  buildUltimaActualizacionScript,
  parseUltimaActualizacion,
  parseBuscarActualizacionesOutput,
  buscarActualizaciones,
  buildInstalarActualizacionesScript,
  parseInstalarActualizacionesOutput,
  instalarActualizaciones,
  runElevatedPsFileOutput,
  registryPolValue,
  isVirtualPrinter,
  parsePrinters,
  parseVpnAdapters,
  parseDesktopShortcuts,
  parseOsppLicensed,
  getMachineId,
  normalizeName,
  selectAntivirusProduct,
  findAntivirusVersion,
  parseUrlFile,
  extractLnkTargets,
  scanDesktopEntries,
  parseEsetRegistryVersion,
  findEsetAgentVersion,
  expandEnvVars,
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
  parseSolRed,
  parseSolIpConfig,
  parseSolPing,
  buildSolPingScript,
  parseSolAudio,
  parseSolEventosAzules,
  parseSolArranqueSeg,
  parseSolAntivirus,
  parseSolVideo,
  parseSolProcesosTop,
  parseSolProcesoDetalle,
  parseSolServicios,
  parseSolEventosError,
  parseSolDiscos,
  buildSolProcesoDetalleScript,
  solVivoParamProcesoValido,
  revisarEnVivo,
  SOL_LIVE_IDS,
  buildRenovarIpScript,
  buildLimpiarDnsScript,
  buildReiniciarAdaptadorScript,
  buildReiniciarAudioScript,
  buildActualizarAntivirusScript,
  buildActivarProteccionScript,
  buildEscaneoRapidoScript,
  dirSizeMB,
  diagnosticarProblemas,
  solucionarProblemas,
  PS_BITLOCKER,
  PS_BITLOCKER_CIM,
  parseBitLockerOutput,
  parseBitLockerCimOutput,
  parseManageBdeOutput,
  detectBitLocker,
  buildLimpiarMenuInicioScript,
  parseLimpiarMenuInicioOutput,
  limpiarMenuInicio,
  LIMPIAR_INICIO_TIMEOUT_MS,
  normalizarNombreImpresora,
  puntajeImpresoraZebra,
  seleccionarImpresoraZebra,
  construirHtmlEtiquetaZebra,
  opcionesImpresionEtiquetaZebra,
  ALLOWED_CHECK_IDS: Array.from(ALLOWED_CHECK_IDS),
  CHECK_TIMEOUT_MS,
  HOTFIX_MAX_DAYS,
};
