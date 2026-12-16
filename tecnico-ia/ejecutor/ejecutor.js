// Ejecutor de plataforma del Técnico IA (staging, sin dependencias).
// Principio: la IA/UI solo puede pedir ids del catálogo cerrado
// (catalogo.js) con parámetros validados; nunca comandos libres ni
// texto que se concatene a un shell. Todo corre con execFile sin shell
// (mismo estilo que checklist-desktop/detect.js: PowerShell con
// -NoProfile -NonInteractive, timeouts por chequeo, UAC con .ps1
// temporal + Start-Process -Verb RunAs y salida por archivo temporal).
//
// Uso:
//   const { diagnosticar, reparar, listarCatalogo } = require('./ejecutor');
//   const r = await diagnosticar('red_ip_gateway_dns');
//   const r2 = await reparar('vaciar_cache_dns');
//   const sim = await reparar('sfc_scannow', {}, { simulado: true }); // dry-run
//
// overrides (pruebas / integración): { platform, runner, elevado,
//   onRegistro, uid, unidadSistema, ahora, simulado/dryRun,
//   puntoRestauracion, timeoutMs }
// runner inyectado: async (paso) => ({ stdout, stderr, codigo })
//   paso = { file, args, psScript, descripcion, timeoutMs, elevado, rol }
'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const catalogo = require('./catalogo');

const DIAGNOSTICOS = catalogo.DIAGNOSTICOS;
const REPARACIONES = catalogo.REPARACIONES;
const SERVICIOS_PERMITIDOS = catalogo.SERVICIOS_PERMITIDOS;
const psEscape = catalogo.psEscape;

const TIMEOUT_ADMIN_MS = 15000; // como CHECK_TIMEOUT_MS de detect.js
const GRACIA_UAC_MS = 5 * 60 * 1000; // tiempo para aceptar el UAC
const PS_IS_ADMIN = '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)';

function porId(lista, id) {
  return lista.find((d) => d.id === id) || null;
}

function metadatos(def, plataforma) {
  return {
    id: def.id,
    tipo: def.tipo,
    nombre: def.nombre,
    descripcion: def.descripcion,
    riesgo: def.riesgo,
    requiereAdmin: !!def.requiereAdmin,
    reinicio: def.reinicio,
    timeoutMs: def.timeoutMs,
    puntoRestauracion: !!def.puntoRestauracion,
    advertencias: (def.advertencias || []).slice(),
    verificacionSugerida: (def.verificacionSugerida || []).slice(),
    parametros: JSON.parse(JSON.stringify(def.parametros || {})),
    plataformasLista: (def.plataformas || []).slice(),
    plataformas: {
      win32: !!def.comandos.win32,
      linux: !!def.comandos.linux,
      motivoLinux: def.comandos.linux ? '' : (def.comandos.motivoLinux || 'No disponible en Linux.'),
    },
    disponibleEnPlataforma: plataforma ? !!def.comandos[plataforma] : null,
  };
}

function listarCatalogo(plataforma) {
  const plat = plataforma || process.platform;
  return {
    plataforma: plat,
    diagnosticos: DIAGNOSTICOS.map((d) => metadatos(d, plat)),
    reparaciones: REPARACIONES.map((d) => metadatos(d, plat)),
  };
}

// ---------------------------------------------------------------------
// Validación / saneado de parámetros. Rechaza claves desconocidas,
// tipos incorrectos y cualquier metacarácter de shell. Nunca "limpia"
// en silencio un valor peligroso: lo rechaza.
// ---------------------------------------------------------------------
function validarParametros(def, params) {
  const errores = [];
  const valores = {};
  if (params === undefined || params === null) params = {};
  if (typeof params !== 'object' || Array.isArray(params)) {
    return { ok: false, valores: {}, errores: [{ parametro: '', mensaje: 'Los parámetros deben ser un objeto.' }] };
  }
  const spec = def.parametros || {};
  Object.keys(params).forEach((k) => {
    if (!Object.prototype.hasOwnProperty.call(spec, k)) {
      errores.push({ parametro: k, mensaje: 'Parámetro no permitido para ' + def.id + '.' });
    }
  });
  Object.keys(spec).forEach((nombre) => {
    const s = spec[nombre];
    let v = params[nombre];
    if (v === undefined || v === null) {
      if (s.requerido) {
        errores.push({ parametro: nombre, mensaje: 'Parámetro requerido.' });
      } else {
        valores[nombre] = s.defecto === undefined ? null : s.defecto;
      }
      return;
    }
    if (s.tipo === 'entero') {
      if (typeof v !== 'number' || !Number.isInteger(v)) {
        errores.push({ parametro: nombre, mensaje: 'Debe ser un número entero.' });
        return;
      }
      if (s.min !== undefined && v < s.min) errores.push({ parametro: nombre, mensaje: 'Debe ser >= ' + s.min + '.' });
      else if (s.max !== undefined && v > s.max) errores.push({ parametro: nombre, mensaje: 'Debe ser <= ' + s.max + '.' });
      else valores[nombre] = v;
    } else if (s.tipo === 'booleano') {
      if (typeof v !== 'boolean') errores.push({ parametro: nombre, mensaje: 'Debe ser true o false.' });
      else valores[nombre] = v;
    } else if (s.tipo === 'unidad') {
      if (typeof v !== 'string' || !/^[A-Za-z]:?$/.test(v.trim())) {
        errores.push({ parametro: nombre, mensaje: 'Unidad inválida; formato esperado: C:' });
      } else valores[nombre] = v.trim().charAt(0).toUpperCase() + ':';
    } else if (s.tipo === 'servicio_reparable' || s.tipo === 'servicio') {
      if (typeof v !== 'string' || !Object.prototype.hasOwnProperty.call(SERVICIOS_PERMITIDOS, v)) {
        errores.push({
          parametro: nombre,
          mensaje: 'Servicio no permitido. Lista blanca: ' + Object.keys(SERVICIOS_PERMITIDOS).join(', ') + '.',
        });
      } else valores[nombre] = v;
    } else if (s.tipo === 'enum') {
      if (typeof v !== 'string' || (s.valores || []).indexOf(v) === -1) {
        errores.push({ parametro: nombre, mensaje: 'Solo admite: ' + (s.valores || []).join(', ') + '.' });
      } else valores[nombre] = v;
    } else if (s.tipo === 'impresora') {
      const t = typeof v === 'string' ? v.trim() : '';
      // Sin comillas ni metacaracteres de shell/PowerShell, sin controles,
      // sin empezar por '-' (inyección de opción). Se permiten espacios,
      // paréntesis, guiones, puntos y demás signos típicos de impresoras.
      if (!t || t.length > (s.maxLongitud || 80) ||
          !/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 _.\-(),]*$/.test(t)) {
        errores.push({ parametro: nombre, mensaje: 'Nombre de impresora inválido.' });
      } else valores[nombre] = t;
    } else {
      errores.push({ parametro: nombre, mensaje: 'Tipo de parámetro no soportado: ' + s.tipo });
    }
  });
  return { ok: errores.length === 0, valores: valores, errores: errores };
}

function resumirSalida(texto, maximo) {
  const max = maximo || 2000;
  const s = String(texto || '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim(); // SFC emite UTF-16 con nulos
  if (s.length <= max) return s;
  const cabeza = Math.floor(max * 0.6);
  const cola = max - cabeza - 40;
  return s.slice(0, cabeza) + '\n…[resumen truncado]…\n' + s.slice(s.length - cola);
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const e = new Error('timeout');
        e.codigo = 'TIMEOUT';
        reject(e);
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// Lanzador UAC (patrón de detect.js): .ps1 temporal fijo ejecutado con
// Start-Process -Verb RunAs; la salida del proceso elevado vuelve por
// archivos temporales porque Start-Process no devuelve su stdout.
function construirLanzadorElevado(tmpPs1, outFile, errFile) {
  return "try { $p = Start-Process powershell -Verb RunAs -WindowStyle Hidden -ArgumentList " +
    "'-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File','" + psEscape(tmpPs1) + "' " +
    "-Wait -PassThru -RedirectStandardOutput '" + psEscape(outFile) + "' " +
    "-RedirectStandardError '" + psEscape(errFile) + "'; 'PS-EXIT:' + $p.ExitCode } " +
    "catch { 'PS-EXIT:-1223'; $_.Exception.Message }";
}

function execFileCaptura(file, args, timeoutMs) {
  return new Promise((resolve) => {
    execFile(file, args, {
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
      shell: false,
    }, (err, stdout, stderr) => {
      resolve({
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        codigo: err ? (typeof err.code === 'number' ? err.code : null) : 0,
        error: err ? String(err.message || err) : '',
        timeout: !!(err && err.killed),
      });
    });
  });
}

// Runner real. Con paso.elevado en Windows usa UAC; si no, execFile
// directo sin shell. Nunca lanza: devuelve { stdout, stderr, codigo }.
async function runnerReal(paso) {
  const timeoutMs = paso.timeoutEfectivoMs || paso.timeoutMs || 30000;
  if (paso.elevado && paso.plataforma === 'win32' && paso.psScript) {
    const base = 'checklist-tecnico-ia-' + crypto.randomBytes(8).toString('hex');
    const tmp = path.join(os.tmpdir(), base + '.ps1');
    const outFile = path.join(os.tmpdir(), base + '.out.txt');
    const errFile = path.join(os.tmpdir(), base + '.err.txt');
    fs.writeFileSync(tmp, paso.psScript + '\n', 'utf8');
    try {
      const lanzador = construirLanzadorElevado(tmp, outFile, errFile);
      const r = await execFileCaptura('powershell',
        ['-NoProfile', '-NonInteractive', '-Command', lanzador], timeoutMs);
      const m = /PS-EXIT:(-?\d+)/.exec(r.stdout);
      let stdout = '';
      let stderr = '';
      try { stdout = fs.readFileSync(outFile, 'utf8'); } catch (e) { stdout = ''; }
      try { stderr = fs.readFileSync(errFile, 'utf8'); } catch (e) { stderr = ''; }
      if (!m) {
        return { stdout: stdout, stderr: stderr || r.stderr || r.stdout, codigo: null, error: r.error || 'Sin respuesta del proceso elevado.', timeout: r.timeout };
      }
      const codigo = parseInt(m[1], 10);
      return {
        stdout: stdout,
        stderr: stderr || (codigo === -1223 ? r.stdout.replace(/PS-EXIT:-?\d+/, '').trim() : ''),
        codigo: codigo,
        error: codigo === -1223 ? 'UAC cancelado o elevación rechazada.' : '',
        timeout: r.timeout,
      };
    } finally {
      [tmp, outFile, errFile].forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* ya borrado */ } });
    }
  }
  return execFileCaptura(paso.file, paso.args, timeoutMs);
}

// ---------------------------------------------------------------------
// BitLocker: mismo enfoque en tres vías que detect.js (2.5.33). Solo
// lectura; activado=null si no se pudo verificar, nunca se afirma
// apagado. «Requiere administrador» solo si el proceso NO va elevado.
// ---------------------------------------------------------------------
function sinAcentos(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\ufffd/g, '');
}
function blNoVerificado(detalle, requiereAdmin, fuente, motivo, elevado) {
  return {
    disponible: false, activado: null, estadoProteccion: 'desconocida',
    estadoVolumen: 'desconocido', porcentajeCifrado: null, volumen: '',
    fuente: fuente || '', requiereAdmin: !!requiereAdmin,
    motivo: motivo || (requiereAdmin ? 'sinPermisos' : 'error'),
    elevado: elevado === true || elevado === false ? elevado : null,
    detalle: detalle || 'no se pudo verificar',
  };
}
function blAccesoDenegado(t) {
  return /0x80070005|access is denied|acceso denegado|access.*denied|denied.*access|se denego el acceso|privilegios de administrador|administrator privileges are required|administrative rights|requiere.*administrador|requires elevation|elevacion requerida/i.test(sinAcentos(t));
}
function blSinBitLocker(t) {
  return /no esta disponible|not available|no disponible|not supported|no es compatible|no se admite|0x80310000|feature.*not.*(available|installed)|caracteristica.*no|namespace.*(invalid|no valido)|invalid namespace|clase no valida|invalid class/i.test(sinAcentos(t));
}
function blMotivo(msg, elevado) {
  if (blSinBitLocker(msg)) return 'sinBitLocker';
  if (blAccesoDenegado(msg)) return elevado === true ? 'error' : 'sinPermisos';
  return 'error';
}
function blElevadoDe(texto) {
  const m = String(texto || '').match(/ELEV=(true|false|1|0)/i);
  if (!m) return null;
  return /^(true|1)$/i.test(m[1]);
}
function blEstado(estadoVolumen, estadoProteccion) {
  if (estadoVolumen === 'cifrado' || estadoVolumen === 'cifrando' || estadoVolumen === 'descifrando') return true;
  if (estadoVolumen === 'descifrado') return false;
  if (estadoProteccion === 'activada') return true;
  return null;
}
function parseBitLockerPs(output, esCim) {
  const prefijo = esCim ? 'BITLOCKER-CIM|' : 'BITLOCKER|';
  const fuente = esCim ? 'Win32_EncryptableVolume' : 'Get-BitLockerVolume';
  const line = String(output || '').split(/\r?\n/).find((l) => l.indexOf(prefijo) === 0);
  if (!line) return blNoVerificado('sin respuesta de ' + fuente, false, fuente, 'error', blElevadoDe(output));
  const elevado = blElevadoDe(line);
  const parts = line.split('|');
  if (parts[1] === 'NO-CMDLET') return blNoVerificado('Get-BitLockerVolume no está disponible', false, fuente, 'sinBitLocker', elevado);
  if (parts[1] === 'SIN-VOLUMEN') return blNoVerificado('Win32_EncryptableVolume no reporta el volumen del sistema', false, fuente, 'sinBitLocker', elevado);
  if (parts[1] === 'ERROR') {
    const msg = parts.slice(2).join('|').replace(/\|?ELEV=(true|false|1|0)\s*$/i, '').trim();
    const motivo = blMotivo(msg, elevado);
    return blNoVerificado(msg || 'error al leer BitLocker', motivo === 'sinPermisos', fuente, motivo, elevado);
  }
  const volumen = String(parts[1] || '').trim();
  const conv = String(parts[2] || '').trim();
  const prot = String(parts[3] || '').trim();
  const pctRaw = String(parts[4] || '').trim().replace(',', '.');
  const pct = pctRaw === '' ? null : Number(pctRaw);
  const porcentaje = pct !== null && Number.isFinite(pct) ? Math.round(pct) : null;
  let estadoVolumen = 'desconocido';
  if (conv === '1' || /FullyEncrypted/i.test(conv)) estadoVolumen = 'cifrado';
  else if (conv === '0' || /FullyDecrypted/i.test(conv)) estadoVolumen = 'descifrado';
  else if (conv === '2' || conv === '4' || /EncryptionInProgress|EncryptionPaused/i.test(conv)) estadoVolumen = 'cifrando';
  else if (conv === '3' || conv === '5' || /DecryptionInProgress|DecryptionPaused/i.test(conv)) estadoVolumen = 'descifrando';
  let estadoProteccion = 'desconocida';
  if (prot === '1' || /^On$/i.test(prot)) estadoProteccion = 'activada';
  else if (prot === '0' || /^Off$/i.test(prot)) estadoProteccion = 'desactivada';
  const activado = blEstado(estadoVolumen, estadoProteccion);
  if (activado === null) return blNoVerificado('estado no reconocido: ' + conv, false, fuente, 'error', elevado);
  return {
    disponible: true, activado: activado, estadoProteccion: estadoProteccion,
    estadoVolumen: estadoVolumen, porcentajeCifrado: porcentaje, volumen: volumen,
    fuente: fuente, requiereAdmin: false, motivo: '', elevado: elevado, detalle: conv,
  };
}
function parseManageBde(output) {
  const raw = String(output || '');
  if (!raw.trim()) return blNoVerificado('sin respuesta de manage-bde', false, 'manage-bde', 'error', null);
  const text = sinAcentos(raw).replace(/proteccin/gi, 'proteccion').replace(/conversin/gi, 'conversion');
  const pctMatch = text.match(/(?:Percentage Encrypted|Porcentaje cifrado)\s*:\s*([\d.,]+)\s*%/i)
    || text.match(/([\d]+(?:[.,]\d+)?)\s*%/);
  const convMatch = text.match(/(?:Conversion Status|Estado de conversion)\s*:\s*(.+)/i);
  const protMatch = text.match(/(?:Protection Status|Estado de proteccion)\s*:\s*(.+)/i);
  if (!pctMatch && !convMatch && !protMatch) {
    const errLine = text.split(/\r?\n/).map((l) => l.trim()).find((l) => /ERROR/i.test(l))
      || text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[0] || 'error de manage-bde';
    const motivo = blMotivo(text, null);
    return blNoVerificado(errLine.slice(0, 160), motivo === 'sinPermisos', 'manage-bde', motivo, null);
  }
  const volMatch = text.match(/(?:Volume|Volumen)\s+([A-Za-z]:)/i);
  const porcentaje = pctMatch ? Math.round(Number(pctMatch[1].replace(',', '.'))) : null;
  const conv = convMatch ? convMatch[1].trim() : '';
  const prot = protMatch ? protMatch[1].trim() : '';
  let estadoVolumen = 'desconocido';
  if (/Fully Encrypted|Totalmente cifrado/i.test(conv)) estadoVolumen = 'cifrado';
  else if (/Fully Decrypted|Totalmente descifrado/i.test(conv)) estadoVolumen = 'descifrado';
  else if (/Encryption in Progress|Cifrado en curso/i.test(conv)) estadoVolumen = 'cifrando';
  else if (/Decryption in Progress|Descifrado en curso/i.test(conv)) estadoVolumen = 'descifrando';
  else if (porcentaje === 100) estadoVolumen = 'cifrado';
  else if (porcentaje === 0) estadoVolumen = 'descifrado';
  else if (porcentaje !== null) estadoVolumen = 'cifrando';
  let estadoProteccion = 'desconocida';
  if (/Protection On|Proteccion activada/i.test(prot)) estadoProteccion = 'activada';
  else if (/Protection Off|Proteccion desactivada/i.test(prot)) estadoProteccion = 'desactivada';
  const activado = blEstado(estadoVolumen, estadoProteccion);
  if (activado === null) return blNoVerificado('estado no reconocido', false, 'manage-bde', 'error', null);
  return {
    disponible: true, activado: activado, estadoProteccion: estadoProteccion,
    estadoVolumen: estadoVolumen, porcentajeCifrado: porcentaje,
    volumen: volMatch ? volMatch[1].toUpperCase() : '',
    fuente: 'manage-bde', requiereAdmin: false, motivo: '', elevado: null, detalle: conv || prot,
  };
}
function clasificarBitLocker(intentos) {
  const elevado = intentos.map((r) => r.elevado).find((v) => v === true || v === false);
  const elevadoFinal = elevado === undefined ? null : elevado;
  const fuente = (intentos[intentos.length - 1] || {}).fuente || 'manage-bde';
  if (elevadoFinal === false) return blNoVerificado('requiere administrador', true, fuente, 'sinPermisos', false);
  if (elevadoFinal === true) {
    const sinBl = intentos.filter((r) => r.motivo === 'sinBitLocker');
    const conErrorReal = intentos.filter((r) => r.detalle && r.detalle !== 'requiere administrador'
      && !/sin respuesta|no esta disponible|no está disponible/i.test(sinAcentos(r.detalle)));
    if (sinBl.length >= 2 || (sinBl.length >= 1 && !conErrorReal.length)) {
      return blNoVerificado('BitLocker no está disponible en esta edición de Windows', false, fuente, 'sinBitLocker', true);
    }
    const ultimo = conErrorReal[conErrorReal.length - 1] || intentos[intentos.length - 1];
    return blNoVerificado(ultimo.detalle, false, ultimo.fuente || fuente, 'error', true);
  }
  if (intentos.some((r) => r.motivo === 'sinPermisos')) {
    return blNoVerificado('requiere administrador', true, fuente, 'sinPermisos', null);
  }
  if (intentos.some((r) => r.motivo === 'sinBitLocker')) {
    return blNoVerificado('BitLocker no está disponible en esta edición de Windows', false, fuente, 'sinBitLocker', null);
  }
  const ultimo = intentos[intentos.length - 1] || blNoVerificado('no se pudo verificar', false, fuente, 'error', null);
  return blNoVerificado(ultimo.detalle, false, ultimo.fuente || fuente, 'error', null);
}

// ---------------------------------------------------------------------
// Núcleo
// ---------------------------------------------------------------------
async function ejecutar(tipo, id, params, overrides) {
  const ov = overrides || {};
  const plataforma = ov.platform || process.platform;
  const simulado = !!(ov.simulado || ov.dryRun);
  const ahora = typeof ov.ahora === 'function' ? ov.ahora : Date.now;
  const inicioMs = ahora();
  const lista = tipo === 'diagnostico' ? DIAGNOSTICOS : REPARACIONES;
  const def = typeof id === 'string' ? porId(lista, id) : null;

  function terminar(parcial) {
    const duracionMs = Math.max(0, ahora() - inicioMs);
    const resultado = Object.assign({
      ok: false,
      disponible: true,
      id: typeof id === 'string' ? id : '',
      tipo: tipo,
      plataforma: plataforma,
      simulado: simulado,
      inicio: new Date(inicioMs).toISOString(),
      duracionMs: duracionMs,
      datos: null,
      salidaResumen: '',
      codigoSalida: null,
      error: null,
      verificacionSugerida: def ? (def.verificacionSugerida || []).slice() : [],
      metadatos: def ? metadatos(def, plataforma) : null,
      puntoRestauracion: null,
      pasos: [],
    }, parcial);
    resultado.registro = {
      ts: resultado.inicio,
      id: resultado.id,
      tipo: tipo,
      plataforma: plataforma,
      simulado: simulado,
      ok: resultado.ok,
      disponible: resultado.disponible,
      codigoSalida: resultado.codigoSalida,
      duracionMs: resultado.duracionMs,
      errorCodigo: resultado.error ? resultado.error.codigo : null,
    };
    const onRegistro = ov.onRegistro || ov.log;
    if (typeof onRegistro === 'function') {
      try { onRegistro(resultado.registro); } catch (e) { /* el registro nunca rompe la ejecución */ }
    }
    return resultado;
  }

  if (!def) {
    return terminar({
      disponible: false,
      error: {
        codigo: 'ID_DESCONOCIDO',
        mensaje: 'Id no permitido: solo se aceptan ids del catálogo de ' +
          (tipo === 'diagnostico' ? 'diagnósticos' : 'reparaciones') + '.',
      },
    });
  }

  const validacion = validarParametros(def, params);
  if (!validacion.ok) {
    return terminar({
      error: {
        codigo: 'PARAMETRO_INVALIDO',
        mensaje: validacion.errores.map((e) => (e.parametro ? e.parametro + ': ' : '') + e.mensaje).join(' '),
        detalle: validacion.errores,
      },
    });
  }
  const valores = validacion.valores;

  if (plataforma !== 'win32' && plataforma !== 'linux') {
    return terminar({
      disponible: false,
      error: { codigo: 'NO_DISPONIBLE', mensaje: 'Plataforma no soportada: ' + plataforma + '. Solo Windows y Linux.' },
    });
  }
  const constructor = def.comandos[plataforma];
  if (!constructor) {
    const motivo = plataforma === 'linux'
      ? (def.comandos.motivoLinux || 'No disponible en Linux.')
      : 'No disponible en Windows.';
    return terminar({
      disponible: false,
      datos: { disponible: false, motivo: motivo },
      error: { codigo: 'NO_DISPONIBLE', mensaje: motivo },
    });
  }

  const ctx = {
    plataforma: plataforma,
    uid: ov.uid !== undefined ? ov.uid
      : (typeof process.getuid === 'function' ? process.getuid() : 0),
    unidadSistema: ov.unidadSistema
      || (plataforma === 'win32' && /^[A-Za-z]:$/.test(String(process.env.SystemDrive || ''))
        ? String(process.env.SystemDrive).toUpperCase() : 'C:'),
  };

  let pasosBase;
  try {
    pasosBase = constructor(valores, ctx);
  } catch (e) {
    return terminar({
      error: { codigo: e.codigo || 'PARAMETRO_INVALIDO', mensaje: String(e.message || e) },
    });
  }

  const timeoutOverride = ov.timeoutMs !== undefined ? ov.timeoutMs : null;
  if (timeoutOverride !== null &&
      (!Number.isInteger(timeoutOverride) || timeoutOverride < 10 || timeoutOverride > 2 * 60 * 60 * 1000)) {
    return terminar({
      error: { codigo: 'PARAMETRO_INVALIDO', mensaje: 'timeoutMs debe ser un entero entre 10 y 7200000.' },
    });
  }

  const quierePunto = tipo === 'reparacion' && def.puntoRestauracion &&
    plataforma === 'win32' && ov.puntoRestauracion !== false;

  function pasoPuntoRestauracion(elevado) {
    const script = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; " +
      "try { Checkpoint-Computer -Description 'Checklist Tecnico IA - antes de " + def.id + "' " +
      "-RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop; " +
      "@{ ok = $true } | ConvertTo-Json -Compress; exit 0 } " +
      "catch { @{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress; exit 1 }";
    return {
      file: 'powershell',
      args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      psScript: script,
      descripcion: 'Punto de restauración previo',
      rol: 'punto-restauracion',
      timeoutMs: timeoutOverride || 10 * 60 * 1000,
      elevado: !!elevado,
      plataforma: plataforma,
    };
  }

  function prepararPasos(elevado) {
    const pasos = [];
    if (quierePunto) pasos.push(pasoPuntoRestauracion(elevado));
    pasosBase.forEach((p) => {
      pasos.push(Object.assign({}, p, {
        rol: p.rol || 'principal',
        timeoutMs: timeoutOverride || p.timeoutMs || def.timeoutMs,
        elevado: !!elevado,
        plataforma: plataforma,
      }));
    });
    return pasos;
  }

  function pasosPublicos(pasos, salidasPorPaso) {
    return pasos.map((p, i) => ({
      descripcion: p.descripcion,
      rol: p.rol,
      file: p.file,
      args: p.args.slice(),
      timeoutMs: p.timeoutMs,
      elevado: !!p.elevado,
      codigoSalida: salidasPorPaso && salidasPorPaso[i] ? salidasPorPaso[i].codigo : null,
      duracionMs: salidasPorPaso && salidasPorPaso[i] ? salidasPorPaso[i].duracionMs : null,
    }));
  }

  // Dry-run: no se llama al runner; se devuelve el plan exacto.
  if (simulado) {
    const pasos = prepararPasos(def.requiereAdmin && plataforma === 'win32');
    return terminar({
      ok: true,
      datos: { simulado: true, nota: 'Modo simulado: no se ejecutó ningún comando.' },
      salidaResumen: 'Simulado: ' + pasos.map((p) => p.descripcion).join(' → '),
      pasos: pasosPublicos(pasos, null),
      puntoRestauracion: quierePunto ? { intentado: false, simulado: true, ok: null } : null,
    });
  }

  const runner = typeof ov.runner === 'function' ? ov.runner : runnerReal;

  async function correrPaso(paso) {
    const t0 = ahora();
    paso.timeoutEfectivoMs = timeoutOverride
      ? paso.timeoutMs
      : paso.timeoutMs + (paso.elevado ? GRACIA_UAC_MS : 0);
    let salida;
    try {
      salida = await withTimeout(
        Promise.resolve().then(() => runner(paso)), paso.timeoutEfectivoMs);
    } catch (e) {
      salida = {
        stdout: '', stderr: '',
        codigo: null,
        error: String((e && e.message) || e),
        timeout: !!(e && e.codigo === 'TIMEOUT'),
      };
    }
    if (!salida || typeof salida !== 'object') {
      salida = { stdout: String(salida || ''), stderr: '', codigo: 0 };
    }
    return {
      stdout: String(salida.stdout || ''),
      stderr: String(salida.stderr || ''),
      codigo: salida.codigo === undefined ? 0 : salida.codigo,
      error: salida.error || '',
      timeout: !!salida.timeout,
      duracionMs: Math.max(0, ahora() - t0),
    };
  }

  // ¿Hace falta UAC? Solo reparaciones que piden admin en Windows y si
  // el proceso no va ya elevado (misma comprobación que detect.js).
  let elevadoProceso = null;
  let necesitaUac = false;
  const pasosExtra = [];
  const salidasExtra = [];
  if (tipo === 'reparacion' && def.requiereAdmin && plataforma === 'win32') {
    if (ov.elevado === true || ov.elevado === false) {
      elevadoProceso = ov.elevado;
    } else {
      const pasoAdmin = {
        file: 'powershell',
        args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_IS_ADMIN],
        psScript: PS_IS_ADMIN,
        descripcion: 'Comprobar si el proceso va elevado',
        rol: 'comprobacion-admin',
        timeoutMs: timeoutOverride || TIMEOUT_ADMIN_MS,
        elevado: false,
        plataforma: plataforma,
      };
      const salidaAdmin = await correrPaso(pasoAdmin);
      pasosExtra.push(pasoAdmin);
      salidasExtra.push(salidaAdmin);
      elevadoProceso = /true/i.test(salidaAdmin.stdout);
    }
    necesitaUac = !elevadoProceso;
  }

  const pasos = prepararPasos(necesitaUac);
  const salidas = [];
  let puntoRestauracion = null;

  // BitLocker: tres vías en orden hasta verificar (como detect.js).
  if (def.estrategia === 'bitlocker') {
    const intentos = [];
    for (let i = 0; i < pasos.length; i++) {
      const salida = await correrPaso(pasos[i]);
      salidas.push(salida);
      let intento;
      if (salida.timeout) {
        intento = blNoVerificado('timeout en ' + pasos[i].descripcion, false, '', 'error', null);
      } else if (i === 0) intento = parseBitLockerPs(salida.stdout, false);
      else if (i === 1) intento = parseBitLockerPs(salida.stdout, true);
      else intento = parseManageBde(salida.stdout || salida.stderr);
      intentos.push(intento);
      if (intento.disponible) {
        return terminar({
          ok: true,
          datos: intento,
          salidaResumen: resumirSalida(salida.stdout || salida.stderr),
          codigoSalida: salida.codigo,
          pasos: pasosPublicos(pasos.slice(0, salidas.length), salidas),
        });
      }
    }
    const datos = clasificarBitLocker(intentos);
    return terminar({
      ok: true, // se ejecutó y se interpretó; disponible=false explica el porqué
      disponible: false,
      datos: datos,
      salidaResumen: datos.detalle,
      codigoSalida: salidas.length ? salidas[salidas.length - 1].codigo : null,
      pasos: pasosPublicos(pasos, salidas),
    });
  }

  for (let i = 0; i < pasos.length; i++) {
    const paso = pasos[i];
    const salida = await correrPaso(paso);
    salidas.push(salida);
    if (paso.rol === 'punto-restauracion') {
      // Mejor esfuerzo: si Windows no lo permite (restauración
      // desactivada, límite de 24 h, etc.) se registra y se sigue.
      puntoRestauracion = {
        intentado: true,
        ok: salida.codigo === 0 && !salida.timeout,
        codigoSalida: salida.codigo,
        detalle: resumirSalida(salida.stdout || salida.stderr || salida.error, 500),
      };
      continue;
    }
    if (salida.timeout) {
      return terminar({
        error: { codigo: 'TIMEOUT', mensaje: 'Se agotó el tiempo de espera en: ' + paso.descripcion + '.' },
        salidaResumen: resumirSalida(salida.stdout || salida.stderr),
        codigoSalida: salida.codigo,
        puntoRestauracion: puntoRestauracion,
        pasos: pasosPublicos(pasosExtra.concat(pasos.slice(0, salidas.length)),
          salidasExtra.concat(salidas)),
      });
    }
    const codigosOk = def.codigosAceptados || [0];
    const fallo = !codigosOk.includes(salida.codigo) && !paso.permitirCodigoNoCero;
    if (fallo && !paso.opcional) {
      let datos = null;
      try { datos = def.parsear ? def.parsear(salidas.filter((s, j) => pasos[j].rol === 'principal'), valores, ctx) : null; }
      catch (e) { datos = null; }
      const esUac = salida.codigo === 1223 || salida.codigo === -1223 ||
        /cancel.*(user|usuario)|operaci.n cancelada|canceled by the user/i.test(salida.stderr + ' ' + salida.error);
      return terminar({
        datos: datos,
        error: {
          codigo: esUac ? 'UAC_CANCELADO' : 'COMANDO_FALLO',
          mensaje: esUac
            ? 'Se canceló el permiso de administrador (UAC); no se hizo ningún cambio.'
            : 'El comando falló en: ' + paso.descripcion +
              (salida.codigo !== null ? ' (código ' + salida.codigo + ').' : '.'),
        },
        salidaResumen: resumirSalida(salida.stdout || salida.stderr || salida.error),
        codigoSalida: salida.codigo,
        puntoRestauracion: puntoRestauracion,
        pasos: pasosPublicos(pasosExtra.concat(pasos.slice(0, salidas.length)),
          salidasExtra.concat(salidas)),
      });
    }
  }

  const salidasPrincipales = salidas.filter((s, j) => pasos[j].rol === 'principal');
  let datos;
  try {
    datos = def.parsear ? def.parsear(salidasPrincipales, valores, ctx) : null;
  } catch (e) {
    return terminar({
      error: { codigo: 'SALIDA_INVALIDA', mensaje: 'No se pudo interpretar la salida: ' + String(e.message || e) },
      salidaResumen: resumirSalida(salidasPrincipales.map((s) => s.stdout || s.stderr).join('\n')),
      codigoSalida: salidasPrincipales.length ? salidasPrincipales[salidasPrincipales.length - 1].codigo : null,
      puntoRestauracion: puntoRestauracion,
      pasos: pasosPublicos(pasosExtra.concat(pasos), salidasExtra.concat(salidas)),
    });
  }

  const codigoSalida = salidasPrincipales.length
    ? salidasPrincipales[salidasPrincipales.length - 1].codigo : null;
  const resumen = def.resumir
    ? def.resumir(salidasPrincipales, datos)
    : resumirSalida(salidasPrincipales.map((s) => s.stdout || s.stderr).join('\n'));

  if (datos && datos.error) {
    return terminar({
      datos: datos,
      error: { codigo: 'COMANDO_FALLO', mensaje: String(datos.error) },
      salidaResumen: resumen,
      codigoSalida: codigoSalida,
      puntoRestauracion: puntoRestauracion,
      pasos: pasosPublicos(pasosExtra.concat(pasos), salidasExtra.concat(salidas)),
    });
  }
  if (tipo === 'reparacion' && datos && datos.ok === false) {
    return terminar({
      datos: datos,
      error: { codigo: 'COMANDO_FALLO', mensaje: 'La reparación no se completó.' },
      salidaResumen: resumen,
      codigoSalida: codigoSalida,
      puntoRestauracion: puntoRestauracion,
      pasos: pasosPublicos(pasosExtra.concat(pasos), salidasExtra.concat(salidas)),
    });
  }

  return terminar({
    ok: true,
    disponible: !(datos && datos.disponible === false),
    datos: datos,
    salidaResumen: resumen,
    codigoSalida: codigoSalida,
    puntoRestauracion: puntoRestauracion,
    pasos: pasosPublicos(pasosExtra.concat(pasos), salidasExtra.concat(salidas)),
  });
}

function diagnosticar(id, params, overrides) {
  return ejecutar('diagnostico', id, params, overrides);
}
function reparar(id, params, overrides) {
  return ejecutar('reparacion', id, params, overrides);
}

// Fábrica para integración/tests: fija dependencias (runner, plataforma,
// registro) y deja llamadas cortas diagnosticar(id, params, opts).
function crearEjecutor(deps) {
  const base = deps || {};
  return {
    listarCatalogo: () => listarCatalogo(base.platform),
    diagnosticar: (id, params, opts) => diagnosticar(id, params, Object.assign({}, base, opts || {})),
    reparar: (id, params, opts) => reparar(id, params, Object.assign({}, base, opts || {})),
  };
}

module.exports = {
  listarCatalogo: listarCatalogo,
  diagnosticar: diagnosticar,
  reparar: reparar,
  crearEjecutor: crearEjecutor,
  validarParametros: validarParametros,
  resumirSalida: resumirSalida,
  construirLanzadorElevado: construirLanzadorElevado,
  runnerReal: runnerReal,
  psEscape: psEscape,
  SERVICIOS_PERMITIDOS: SERVICIOS_PERMITIDOS,
  _bitlocker: {
    parseBitLockerPs: parseBitLockerPs,
    parseManageBde: parseManageBde,
    clasificarBitLocker: clasificarBitLocker,
  },
};
