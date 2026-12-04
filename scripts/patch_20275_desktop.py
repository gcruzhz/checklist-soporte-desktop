# Parche escritorio 2.5.25: chat "Solucionar problemas" MAS LISTO (275).
# - detect.js: areas nuevas en diagnosticarProblemas() + parsers y
#   constructores PS (todo exportado para pruebas):
#   internet: adaptadores (Get-NetAdapter), IP/puerta/DNS
#   (Get-NetIPConfiguration), ping a la puerta y a 8.8.8.8, DNS
#   (Resolve-DnsName); en Linux, systeminformation (adaptadores,
#   puerta por defecto, latencia a 8.8.8.8).
#   sonido: dispositivos Win32_SoundDevice + servicio Audiosrv.
#   pantallaAzul: eventos 1001 del registro del sistema + minidumps.
#   inicioLento: LastBootUpTime + programas de inicio (Win32_StartupCommand).
#   virus: Get-MpComputerStatus (Defender) o SecurityCenter2.
#   pantallaNegra: Win32_VideoController + monitores.
#   En Linux, sonido/pantallaAzul/virus/pantallaNegra solo funcionan
#   en Windows y lo dicen claro; inicioLento en Linux no mide nada.
# - Arreglos seguros nuevos en solucionarProblemas() (con confirmacion
#   en el chat; UAC donde hace falta, mismo patron que reiniciarCola):
#   renovarIp, limpiarDns, reiniciarAdaptador, reiniciarAudio,
#   actualizarAntivirus, activarProteccion, escaneoRapido. Pantalla
#   azul y pantalla negra no tienen arreglo automatico: guia manual.
# - main.js/preload.js NO cambian: diagnosticarProblemas y
#   solucionarProblemas ya son genericos por area/accion.
# - package.json: version 2.5.25.
# Uso: python3 scripts/patch_20275_desktop.py (corre desde scripts/)
import os

BASE = '/home/hatch/workspace/android/checklist-desktop'
DET = os.path.join(BASE, 'detect.js')
PKG = os.path.join(BASE, 'package.json')
det = open(DET, encoding='utf-8').read()
pkg = open(PKG, encoding='utf-8').read()


def repd(old, new, n=1):
    global det
    c = det.count(old)
    assert c == n, 'DETECT NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    det = det.replace(old, new)


def repk(old, new, n=1):
    global pkg
    c = pkg.count(old)
    assert c == n, 'PKG NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    pkg = pkg.replace(old, new)


# --- Constantes PS nuevas (tras PS_SOL_PROGRAMAS).
repd("| ForEach-Object { \"$($_.DisplayName)|$($_.DisplayVersion)|$($_.InstallLocation)\" }`;",
     "| ForEach-Object { \"$($_.DisplayName)|$($_.DisplayVersion)|$($_.InstallLocation)\" }`;\n"
     "// Solucionar problemas (275): áreas nuevas. Red: adaptadores, IP,\n"
     "// puerta de enlace, ping al router y a internet, DNS. Audio:\n"
     "// dispositivos de sonido + servicio Audiosrv. Pantalla azul:\n"
     "// eventos 1001 del registro del sistema + minidumps. Arranque:\n"
     "// LastBootUpTime + programas de inicio. Antivirus: estado de\n"
     "// Defender (o del producto de SecurityCenter2). Video:\n"
     "// controladoras de video + monitores.\n"
     "const PS_SOL_RED = `Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { \"$($_.Name)|$($_.Status)|$($_.MacAddress)\" }`;\n"
     "const PS_SOL_IPCONF = `Get-NetIPConfiguration -ErrorAction SilentlyContinue | ForEach-Object { $ip = ($_.IPv4Address | Select-Object -First 1).IPAddress; $gw = ($_.IPv4DefaultGateway | Select-Object -First 1).NextHop; $dns = ($_.DNSServer.ServerAddresses -join ','); \"$($_.InterfaceAlias)|$ip|$gw|$dns\" }`;\n"
     "const PS_SOL_DNS = `try { $r = Resolve-DnsName 'www.google.com' -ErrorAction Stop; 'SOL-DNS-OK' } catch { 'SOL-DNS-NO' }`;\n"
     "const PS_SOL_AUDIO = `Get-CimInstance Win32_SoundDevice -ErrorAction SilentlyContinue | ForEach-Object { \"$($_.Name)|$($_.Status)\" }; Get-Service Audiosrv -ErrorAction SilentlyContinue | ForEach-Object { \"SERVICIO|$($_.Status)\" }`;\n"
     "const PS_SOL_BSOD = `Get-WinEvent -FilterHashtable @{LogName='System'; ID=1001} -MaxEvents 5 -ErrorAction SilentlyContinue | ForEach-Object { \"$($_.TimeCreated.ToString('yyyy-MM-dd HH:mm'))|$($_.Properties[0].Value)\" }; $m = Get-ChildItem 'C:\\\\Windows\\\\Minidump\\\\*.dmp' -ErrorAction SilentlyContinue; \"MINIDUMP|$($m.Count)\"`;\n"
     "const PS_SOL_ARRANQUE = `$o = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue; if ($o) { $o.LastBootUpTime }`;\n"
     "const PS_SOL_ANTIVIRUS = `$m = Get-MpComputerStatus -ErrorAction SilentlyContinue; if ($m) { \"DEFENDER|$($m.AntivirusEnabled)|$($m.RealTimeProtectionEnabled)|$($m.AntivirusSignatureLastUpdated)\" } else { Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct -ErrorAction SilentlyContinue | ForEach-Object { \"AV|$($_.displayName)|$($_.productState)\" } }`;\n"
     "const PS_SOL_VIDEO = `Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { \"$($_.Name)|$($_.Status)\" }; $mon = Get-CimInstance Win32_DesktopMonitor -ErrorAction SilentlyContinue; \"MONITOR|$($mon.Count)\"`;")

# --- Parsers nuevos (antes de buildSolAccesosScript).
repd("function buildSolAccesosScript(nombre) {",
     "// Líneas \"Nombre|Status|MacAddress\" de Get-NetAdapter.\n"
     "function parseSolRed(output) {\n"
     "  return splitLines(output).map((line) => {\n"
     "    const parts = line.split('|').map((p) => p.trim());\n"
     "    return { nombre: parts[0] || '', estado: parts[1] || '', conectado: /^(up|conectado)$/i.test(parts[1] || ''), ip: '' };\n"
     "  }).filter((x) => x.nombre);\n"
     "}\n"
     "\n"
     "// Líneas \"Alias|IP|PuertaEnlace|DNS\" de Get-NetIPConfiguration.\n"
     "function parseSolIpConfig(output) {\n"
     "  return splitLines(output).map((line) => {\n"
     "    const parts = line.split('|').map((p) => p.trim());\n"
     "    return { alias: parts[0] || '', ip: parts[1] || '', puertaEnlace: parts[2] || '', dns: parts[3] || '' };\n"
     "  }).filter((x) => x.alias);\n"
     "}\n"
     "\n"
     "// Salida de Test-Connection -Quiet: 'True' -> true, 'False' -> false.\n"
     "function parseSolPing(output) {\n"
     "  const s = String(output || '').trim().toLowerCase();\n"
     "  if (s.indexOf('true') !== -1) return true;\n"
     "  if (s.indexOf('false') !== -1) return false;\n"
     "  return null;\n"
     "}\n"
     "\n"
     "function buildSolPingScript(destino) {\n"
     "  const d = String(destino || '').replace(/'/g, '');\n"
     "  return \"Test-Connection -ComputerName '\" + d + \"' -Count 1 -Quiet -ErrorAction SilentlyContinue\";\n"
     "}\n"
     "\n"
     "// Líneas \"Nombre|Status\" de Win32_SoundDevice + \"SERVICIO|Status\".\n"
     "function parseSolAudio(output) {\n"
     "  const dispositivos = [];\n"
     "  let servicioAudio = '';\n"
     "  splitLines(output).forEach((line) => {\n"
     "    const parts = line.split('|').map((p) => p.trim());\n"
     "    if (parts[0] === 'SERVICIO') { servicioAudio = parts[1] || ''; return; }\n"
     "    if (parts[0]) dispositivos.push({ nombre: parts[0], estado: parts[1] || '' });\n"
     "  });\n"
     "  return { dispositivos, servicioAudio };\n"
     "}\n"
     "\n"
     "// Líneas \"yyyy-MM-dd HH:mm|código\" de los eventos 1001 + \"MINIDUMP|n\".\n"
     "function parseSolEventosAzules(output) {\n"
     "  const eventos = [];\n"
     "  let minidumps = 0;\n"
     "  splitLines(output).forEach((line) => {\n"
     "    const parts = line.split('|').map((p) => p.trim());\n"
     "    if (parts[0] === 'MINIDUMP') { minidumps = Number(parts[1]) || 0; return; }\n"
     "    if (parts[0]) eventos.push({ fecha: parts[0], codigo: parts[1] || '' });\n"
     "  });\n"
     "  return { eventos, minidumps };\n"
     "}\n"
     "\n"
     "// Fecha WMI \"AAAAMMDDHHMMSS.mmmmmm+UUU\" -> segundos desde el arranque\n"
     "// (null si no se puede leer).\n"
     "function parseSolArranqueSeg(output) {\n"
     "  const m = String(output || '').match(/(\\d{4})(\\d{2})(\\d{2})(\\d{2})(\\d{2})(\\d{2})/);\n"
     "  if (!m) return null;\n"
     "  const boot = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));\n"
     "  const seg = Math.round((Date.now() - boot) / 1000);\n"
     "  return Number.isFinite(seg) && seg >= 0 ? seg : null;\n"
     "}\n"
     "\n"
     "// \"DEFENDER|AntivirusEnabled|RealTimeProtectionEnabled|FechaFirma\" o\n"
     "// \"AV|Nombre|productState\" (SecurityCenter2, con decodeProductState).\n"
     "// definicionesViejas: firma de más de 7 días.\n"
     "function parseSolAntivirus(output) {\n"
     "  let antivirus = null;\n"
     "  splitLines(output).forEach((line) => {\n"
     "    const parts = line.split('|').map((p) => p.trim());\n"
     "    if (parts[0] === 'DEFENDER') {\n"
     "      const firma = parts[3] ? new Date(parts[3]).getTime() : NaN;\n"
     "      antivirus = { nombre: 'Windows Defender', activo: /^true$/i.test(parts[1] || ''), proteccionTiempoReal: /^true$/i.test(parts[2] || ''), definicionesViejas: Number.isFinite(firma) ? (Date.now() - firma > 7 * 86400000) : null };\n"
     "    } else if (parts[0] === 'AV' && parts[1]) {\n"
     "      const dec = decodeProductState(parts[2]);\n"
     "      antivirus = { nombre: parts[1], activo: dec.enabled, proteccionTiempoReal: null, definicionesViejas: dec.upToDate === false ? true : null };\n"
     "    }\n"
     "  });\n"
     "  return antivirus;\n"
     "}\n"
     "\n"
     "// Líneas \"Nombre|Status\" de Win32_VideoController + \"MONITOR|n\".\n"
     "function parseSolVideo(output) {\n"
     "  const video = [];\n"
     "  let monitores = 0;\n"
     "  splitLines(output).forEach((line) => {\n"
     "    const parts = line.split('|').map((p) => p.trim());\n"
     "    if (parts[0] === 'MONITOR') { monitores = Number(parts[1]) || 0; return; }\n"
     "    if (parts[0]) video.push({ nombre: parts[0], estado: parts[1] || '' });\n"
     "  });\n"
     "  return { video, monitores };\n"
     "}\n"
     "\n"
     "function buildSolAccesosScript(nombre) {")

# --- Constructores de scripts de arreglo nuevos (antes de parseSolOk).
repd("function parseSolOk(out, token) { return String(out || '').indexOf(token) !== -1; }",
     "// Renovar IP: soltar y volver a pedir la dirección (solo red local,\n"
     "// reversible). Limpieza de DNS: solo la caché, nada del usuario.\n"
     "function buildRenovarIpScript() {\n"
     "  return \"try { ipconfig /release | Out-Null; ipconfig /renew | Out-Null; 'SOL-IP-OK' } catch { 'SOL-IP-FAIL' }\";\n"
     "}\n"
     "function buildLimpiarDnsScript() {\n"
     "  return \"try { ipconfig /flushdns | Out-Null; 'SOL-DNS-OK' } catch { 'SOL-DNS-FAIL' }\";\n"
     "}\n"
     "// Reiniciar el adaptador: apagar y encender (desconecta unos segundos;\n"
     "// reversible). Requiere administrador si la app no está elevada.\n"
     "function buildReiniciarAdaptadorScript(nombre) {\n"
     "  const n = psEscape(nombre);\n"
     "  return \"try { Disable-NetAdapter -Name '\" + n + \"' -Confirm:$false -ErrorAction Stop; Start-Sleep -Seconds 2; Enable-NetAdapter -Name '\" + n + \"' -Confirm:$false -ErrorAction Stop; 'SOL-RED-OK' } catch { 'SOL-RED-FAIL' }\";\n"
     "}\n"
     "function buildReiniciarAudioScript() {\n"
     "  return \"try { Restart-Service Audiosrv -Force -ErrorAction Stop; 'SOL-AUDIO-OK' } catch { 'SOL-AUDIO-FAIL' }\";\n"
     "}\n"
     "// Antivirus (Defender): actualizar firmas, activar la protección en\n"
     "// tiempo real y escaneo rápido (el escaneo corre en segundo plano y\n"
     "// Start-MpScan vuelve de inmediato). Requieren administrador si la\n"
     "// app no está elevada.\n"
     "function buildActualizarAntivirusScript() {\n"
     "  return \"try { Update-MpSignature -ErrorAction Stop; 'SOL-AV-OK' } catch { 'SOL-AV-FAIL' }\";\n"
     "}\n"
     "function buildActivarProteccionScript() {\n"
     "  return \"try { Set-MpPreference -DisableRealtimeMonitoring $false -ErrorAction Stop; 'SOL-AVP-OK' } catch { 'SOL-AVP-FAIL' }\";\n"
     "}\n"
     "function buildEscaneoRapidoScript() {\n"
     "  return \"try { Start-MpScan -ScanType QuickScan -ErrorAction Stop; 'SOL-SCAN-OK' } catch { 'SOL-SCAN-FAIL' }\";\n"
     "}\n"
     "function parseSolOk(out, token) { return String(out || '').indexOf(token) !== -1; }")

# --- Ramas nuevas en diagnosticarProblemas (antes de 'Área desconocida').
repd("    return { ok: false, error: 'Área desconocida.' };",
     "    if (area === 'internet') {\n"
     "      if (isWin) {\n"
     "        const results = await Promise.all([\n"
     "          withTimeout(runPs(PS_SOL_RED), CHECK_TIMEOUT_MS).catch(() => ''),\n"
     "          withTimeout(runPs(PS_SOL_IPCONF), CHECK_TIMEOUT_MS).catch(() => ''),\n"
     "          withTimeout(runPs(PS_SOL_DNS), CHECK_TIMEOUT_MS).catch(() => ''),\n"
     "        ]);\n"
     "        const adaptadores = parseSolRed(results[0]);\n"
     "        const ipc = parseSolIpConfig(results[1]);\n"
     "        ipc.forEach((c) => {\n"
     "          const a = adaptadores.find((x) => x.nombre.toLowerCase() === String(c.alias || '').toLowerCase());\n"
     "          if (a) a.ip = c.ip;\n"
     "        });\n"
     "        const puerta = (ipc.find((c) => c.puertaEnlace) || {}).puertaEnlace || '';\n"
     "        let pingPuerta = null;\n"
     "        if (puerta) pingPuerta = parseSolPing(await withTimeout(runPs(buildSolPingScript(puerta)), CHECK_TIMEOUT_MS).catch(() => ''));\n"
     "        const pingInternet = parseSolPing(await withTimeout(runPs(buildSolPingScript('8.8.8.8')), CHECK_TIMEOUT_MS).catch(() => ''));\n"
     "        const dnsOut = String(results[2] || '');\n"
     "        return { ok: true, datos: { adaptadores, puertaEnlace: puerta, pingPuerta, pingInternet, dnsOk: dnsOut.indexOf('SOL-DNS-OK') !== -1 ? true : (dnsOut.indexOf('SOL-DNS-NO') !== -1 ? false : null) } };\n"
     "      }\n"
     "      const ifaces = await safe(() => si.networkInterfaces(), []);\n"
     "      const adaptadores = (Array.isArray(ifaces) ? ifaces : []).filter((i) => i && i.iface && i.ip4 !== '127.0.0.1').map((i) => ({ nombre: i.iface, estado: i.operstate || '', conectado: String(i.operstate || '').toLowerCase() === 'up', ip: i.ip4 || '' }));\n"
     "      const puerta = await safe(() => si.networkGatewayDefault(), '');\n"
     "      const lat = await withTimeout(safe(() => si.inetLatency('8.8.8.8'), null), 10000).catch(() => null);\n"
     "      return { ok: true, datos: { adaptadores, puertaEnlace: puerta || '', pingPuerta: null, pingInternet: (typeof lat === 'number' && lat >= 0) ? true : null, dnsOk: null, nota: 'En Linux no se hace ping a la puerta de enlace ni se revisa el DNS.' } };\n"
     "    }\n"
     "    if (area === 'sonido') {\n"
     "      if (!isWin) return { ok: false, error: 'La revisión de audio solo funciona en Windows.' };\n"
     "      const out = await withTimeout(runPs(PS_SOL_AUDIO), CHECK_TIMEOUT_MS).catch(() => '');\n"
     "      const audio = parseSolAudio(out);\n"
     "      return { ok: true, datos: { dispositivos: audio.dispositivos, servicioAudio: audio.servicioAudio } };\n"
     "    }\n"
     "    if (area === 'pantallaAzul') {\n"
     "      if (!isWin) return { ok: false, error: 'La revisión de pantalla azul solo funciona en Windows.' };\n"
     "      const out = await withTimeout(runPs(PS_SOL_BSOD), CHECK_TIMEOUT_MS).catch(() => '');\n"
     "      return { ok: true, datos: parseSolEventosAzules(out) };\n"
     "    }\n"
     "    if (area === 'inicioLento') {\n"
     "      if (isWin) {\n"
     "        const results = await Promise.all([\n"
     "          withTimeout(runPs(PS_SOL_ARRANQUE), CHECK_TIMEOUT_MS).catch(() => ''),\n"
     "          withTimeout(runPs(PS_SOL_INICIO), CHECK_TIMEOUT_MS).catch(() => ''),\n"
     "        ]);\n"
     "        return { ok: true, datos: { arranqueSeg: parseSolArranqueSeg(results[0]), inicio: parseSolInicio(results[1]) } };\n"
     "      }\n"
     "      return { ok: true, datos: { arranqueSeg: null, inicio: [], nota: 'En Linux no se mide el tiempo de arranque ni los programas de inicio.' } };\n"
     "    }\n"
     "    if (area === 'virus') {\n"
     "      if (!isWin) return { ok: false, error: 'La revisión del antivirus solo funciona en Windows.' };\n"
     "      const out = await withTimeout(runPs(PS_SOL_ANTIVIRUS), CHECK_TIMEOUT_MS).catch(() => '');\n"
     "      return { ok: true, datos: { antivirus: parseSolAntivirus(out) } };\n"
     "    }\n"
     "    if (area === 'pantallaNegra') {\n"
     "      if (!isWin) return { ok: false, error: 'La revisión de video solo funciona en Windows.' };\n"
     "      const out = await withTimeout(runPs(PS_SOL_VIDEO), CHECK_TIMEOUT_MS).catch(() => '');\n"
     "      return { ok: true, datos: parseSolVideo(out) };\n"
     "    }\n"
     "    return { ok: false, error: 'Área desconocida.' };")

# --- Casos nuevos en solucionarProblemas (antes de default).
repd("      default:\n        return { ok: false, error: 'Arreglo desconocido.' };",
     "      case 'renovarIp': {\n"
     "        if (!isWin) return { ok: false, error: 'Renovar la IP solo funciona en Windows.' };\n"
     "        const out = await withTimeout(runPs(buildRenovarIpScript()), CHECK_TIMEOUT_MS);\n"
     "        if (!parseSolOk(out, 'SOL-IP-OK')) return { ok: false, error: 'No se pudo renovar la dirección IP.', manual: 'Reinicia el módem/router y vuelve a intentarlo.' };\n"
     "        return { ok: true, mensaje: 'Dirección IP renovada.' };\n"
     "      }\n"
     "      case 'limpiarDns': {\n"
     "        if (!isWin) return { ok: false, error: 'Limpiar el DNS solo funciona en Windows.' };\n"
     "        const out = await withTimeout(runPs(buildLimpiarDnsScript()), CHECK_TIMEOUT_MS);\n"
     "        if (!parseSolOk(out, 'SOL-DNS-OK')) return { ok: false, error: 'No se pudo limpiar la caché de DNS.' };\n"
     "        return { ok: true, mensaje: 'Caché de DNS limpia.' };\n"
     "      }\n"
     "      case 'reiniciarAdaptador': {\n"
     "        if (!isWin) return { ok: false, error: 'Reiniciar el adaptador solo funciona en Windows.' };\n"
     "        if (!param) return { ok: false, error: 'Falta el nombre del adaptador.' };\n"
     "        const r = await conAdminSiHaceFalta(buildReiniciarAdaptadorScript(param));\n"
     "        if (!parseSolOk(r.output, 'SOL-RED-OK')) return { ok: false, error: 'No se pudo reiniciar el adaptador de red.' };\n"
     "        return { ok: true, mensaje: 'Adaptador de red reiniciado.' };\n"
     "      }\n"
     "      case 'reiniciarAudio': {\n"
     "        if (!isWin) return { ok: false, error: 'Reiniciar el audio solo funciona en Windows.' };\n"
     "        const r = await conAdminSiHaceFalta(buildReiniciarAudioScript());\n"
     "        if (!parseSolOk(r.output, 'SOL-AUDIO-OK')) return { ok: false, error: 'No se pudo reiniciar el servicio de audio.' };\n"
     "        return { ok: true, mensaje: 'Servicio de audio reiniciado.' };\n"
     "      }\n"
     "      case 'actualizarAntivirus': {\n"
     "        if (!isWin) return { ok: false, error: 'Actualizar el antivirus solo funciona en Windows.' };\n"
     "        const r = await conAdminSiHaceFalta(buildActualizarAntivirusScript());\n"
     "        if (!parseSolOk(r.output, 'SOL-AV-OK')) return { ok: false, error: 'No se pudieron actualizar las definiciones del antivirus.' };\n"
     "        return { ok: true, mensaje: 'Definiciones del antivirus actualizadas.' };\n"
     "      }\n"
     "      case 'activarProteccion': {\n"
     "        if (!isWin) return { ok: false, error: 'Activar la protección solo funciona en Windows.' };\n"
     "        const r = await conAdminSiHaceFalta(buildActivarProteccionScript());\n"
     "        if (!parseSolOk(r.output, 'SOL-AVP-OK')) return { ok: false, error: 'No se pudo activar la protección en tiempo real.' };\n"
     "        return { ok: true, mensaje: 'Protección en tiempo real activada.' };\n"
     "      }\n"
     "      case 'escaneoRapido': {\n"
     "        if (!isWin) return { ok: false, error: 'El escaneo solo funciona en Windows.' };\n"
     "        const r = await conAdminSiHaceFalta(buildEscaneoRapidoScript());\n"
     "        if (!parseSolOk(r.output, 'SOL-SCAN-OK')) return { ok: false, error: 'No se pudo iniciar el escaneo rápido.' };\n"
     "        return { ok: true, mensaje: 'Escaneo rápido iniciado: corre en segundo plano, puedes seguir usando la PC.' };\n"
     "      }\n"
     "      default:\n"
     "        return { ok: false, error: 'Arreglo desconocido.' };")

# --- Exportaciones nuevas.
repd("  parseSolOk,\n  dirSizeMB,",
     "  parseSolOk,\n"
     "  parseSolRed,\n"
     "  parseSolIpConfig,\n"
     "  parseSolPing,\n"
     "  buildSolPingScript,\n"
     "  parseSolAudio,\n"
     "  parseSolEventosAzules,\n"
     "  parseSolArranqueSeg,\n"
     "  parseSolAntivirus,\n"
     "  parseSolVideo,\n"
     "  buildRenovarIpScript,\n"
     "  buildLimpiarDnsScript,\n"
     "  buildReiniciarAdaptadorScript,\n"
     "  buildReiniciarAudioScript,\n"
     "  buildActualizarAntivirusScript,\n"
     "  buildActivarProteccionScript,\n"
     "  buildEscaneoRapidoScript,\n"
     "  dirSizeMB,")

# --- package.json: versión 2.5.25 (descripción + version).
repk('Checklist de Soporte 2.5.24 para escritorio', 'Checklist de Soporte 2.5.25 para escritorio')
repk('"version": "2.5.24"', '"version": "2.5.25"')

open(DET, 'w', encoding='utf-8').write(det)
open(PKG, 'w', encoding='utf-8').write(pkg)
print('detect.js:', len(det), 'bytes; 2.5.25 en package.json:', pkg.count('2.5.25'))
