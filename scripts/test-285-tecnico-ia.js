// Tests del ejecutor con runner simulado: NO se ejecutan comandos
// reales del sistema, salvo una lectura inocua en Linux (cpu-ram con
// free/uptime/ps/nproc) si la plataforma es Linux.
// Adaptado al árbol real (285): scripts/test-285-tecnico-ia.js
// Correr: node scripts/test-285-tecnico-ia.js
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ejecutor = require('../tecnico-ia/ejecutor');
const catalogo = require('../tecnico-ia/ejecutor/catalogo');

let pass = 0;
let fail = 0;
const fallos = [];

async function test(nombre, fn) {
  try {
    await fn();
    pass++;
    console.log('PASS ' + nombre);
  } catch (e) {
    fail++;
    fallos.push(nombre + ': ' + (e && e.message ? e.message : e));
    console.log('FAIL ' + nombre + ' — ' + (e && e.message ? e.message : e));
  }
}

// Runner falso: registra pasos y responde según la función dada.
function runnerFalso(responder) {
  const pasos = [];
  const runner = async (paso) => {
    pasos.push(paso);
    const r = responder ? responder(paso, pasos.length) : null;
    return r || { stdout: '{}', stderr: '', codigo: 0 };
  };
  runner.pasos = pasos;
  return runner;
}
const WIN = { platform: 'win32' };
const LIN = { platform: 'linux', uid: 1000 };
function conRunner(base, runner, extra) {
  return Object.assign({}, base, { runner: runner }, extra || {});
}

async function main() {
  // ---------- Catálogo ----------
  await test('catalogo: 13 diagnosticos y 10 reparaciones con ids unicos', () => {
    const c = ejecutor.listarCatalogo('win32');
    assert.strictEqual(c.diagnosticos.length, 13);
    assert.strictEqual(c.reparaciones.length, 10);
    const ids = c.diagnosticos.concat(c.reparaciones).map((d) => d.id);
    assert.strictEqual(new Set(ids).size, ids.length);
    assert.deepStrictEqual(c.diagnosticos.map((d) => d.id), [
      'red_ip_gateway_dns', 'impresoras_cola_spooler', 'servicios_clave', 'disco_espacio_salud', 'cpu_ram', 'programas_arranque',
      'windows_update', 'defender_estado', 'eventos_errores_recientes', 'dispositivos_problema',
      'pantallas_azules_recientes', 'bateria', 'bitlocker_estado',
    ]);
    assert.deepStrictEqual(c.reparaciones.map((d) => d.id), [
      'vaciar_cache_dns', 'renovar_ip', 'limpiar_cola_impresion_reiniciar_spooler', 'reiniciar_servicio',
      'sfc_scannow', 'dism_restorehealth', 'chkdsk_escaneo', 'limpieza_temporales',
      'analisis_rapido_defender', 'pagina_prueba_impresora',
    ]);
  });

  await test('catalogo: metadatos completos y verificacion valida', () => {
    const c = ejecutor.listarCatalogo('linux');
    const diagIds = new Set(c.diagnosticos.map((d) => d.id));
    c.diagnosticos.concat(c.reparaciones).forEach((d) => {
      assert.ok(d.nombre && d.descripcion, d.id);
      assert.ok(['ninguno', 'bajo', 'medio', 'alto'].includes(d.riesgo), d.id);
      assert.strictEqual(typeof d.requiereAdmin, 'boolean', d.id);
      assert.ok(['no', 'posible', 'si'].includes(d.reinicio), d.id);
      assert.ok(d.timeoutMs > 0, d.id);
      d.verificacionSugerida.forEach((v) => assert.ok(diagIds.has(v), d.id + ' -> ' + v));
      if (!d.plataformas.linux) assert.ok(d.plataformas.motivoLinux.length > 10, d.id);
    });
    c.reparaciones.forEach((d) => assert.ok(d.verificacionSugerida.length >= 1, d.id));
  });

  await test('catalogo: SFC/DISM timeout largo, admin y punto de restauracion', () => {
    const c = ejecutor.listarCatalogo('win32');
    const sfc = c.reparaciones.find((d) => d.id === 'sfc_scannow');
    const dism = c.reparaciones.find((d) => d.id === 'dism_restorehealth');
    [sfc, dism].forEach((d) => {
      assert.ok(d.timeoutMs >= 30 * 60 * 1000, d.id);
      assert.strictEqual(d.requiereAdmin, true);
      assert.strictEqual(d.puntoRestauracion, true);
      assert.strictEqual(d.riesgo, 'alto');
    });
  });

  await test('seguridad: el codigo no usa shell ni exec de texto libre', () => {
    const fuentes = ['ejecutor.js', 'catalogo.js'].map((f) =>
      fs.readFileSync(path.join(__dirname, '..', 'tecnico-ia', 'ejecutor', f), 'utf8')).join('\n');
    assert.ok(!/shell\s*:\s*true/.test(fuentes));
    assert.ok(!/(?<![\w.])exec\s*\(/.test(fuentes.replace(/execFile/g, '')));
    assert.ok(!/child_process'\)\.exec\b/.test(fuentes));
  });

  // ---------- Ids desconocidos / inyección ----------
  await test('id desconocido se rechaza sin llamar al runner', async () => {
    const runner = runnerFalso();
    const r = await ejecutor.diagnosticar('formatear-disco', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'ID_DESCONOCIDO');
    assert.strictEqual(runner.pasos.length, 0);
  });

  await test('id con inyeccion de shell se rechaza sin llamar al runner', async () => {
    const runner = runnerFalso();
    const r = await ejecutor.reparar('vaciar-dns; Remove-Item C:\\ -Recurse', {}, conRunner(WIN, runner));
    assert.strictEqual(r.error.codigo, 'ID_DESCONOCIDO');
    assert.strictEqual(runner.pasos.length, 0);
    const r2 = await ejecutor.reparar(123, {}, conRunner(WIN, runner));
    assert.strictEqual(r2.error.codigo, 'ID_DESCONOCIDO');
    assert.strictEqual(runner.pasos.length, 0);
  });

  await test('diagnosticar un id de reparacion (y viceversa) se rechaza', async () => {
    const runner = runnerFalso();
    assert.strictEqual((await ejecutor.diagnosticar('sfc_scannow', {}, conRunner(WIN, runner))).error.codigo, 'ID_DESCONOCIDO');
    assert.strictEqual((await ejecutor.reparar('red_ip_gateway_dns', {}, conRunner(WIN, runner))).error.codigo, 'ID_DESCONOCIDO');
    assert.strictEqual(runner.pasos.length, 0);
  });

  await test('parametro con inyeccion PowerShell se rechaza sin runner', async () => {
    const runner = runnerFalso();
    const r = await ejecutor.reparar('pagina_prueba_impresora',
      { impresora: "HP'; Remove-Item C:\\ -Recurse; '" }, conRunner(WIN, runner));
    assert.strictEqual(r.error.codigo, 'PARAMETRO_INVALIDO');
    assert.strictEqual(runner.pasos.length, 0);
  });

  await test('parametros invalidos: servicio fuera de lista, unidad, entero, extra', async () => {
    const runner = runnerFalso();
    const casos = [
      ['reiniciar_servicio', { servicio: 'Spooler; evil' }],
      ['reiniciar_servicio', { servicio: 'servicio-inventado' }],
      ['reiniciar_servicio', {}],
      ['chkdsk_escaneo', { unidad: 'C: & del /q C:\\' }],
      ['chkdsk_escaneo', { unidad: 'CC:' }],
      ['limpieza_temporales', { antiguedadDias: -1 }],
      ['limpieza_temporales', { antiguedadDias: 1.5 }],
      ['limpieza_temporales', { antiguedadDias: '7; rm -rf /' }],
      ['vaciar_cache_dns', { comando: 'whoami' }],
      ['pagina_prueba_impresora', { impresora: '-oProxyCommand=evil' }],
      ['pagina_prueba_impresora', { impresora: 'HP\nEvil' }],
      ['pagina_prueba_impresora', { impresora: 'HP $(evil)' }],
    ];
    for (const [id, params] of casos) {
      const r = await ejecutor.reparar(id, params, conRunner(WIN, runner));
      assert.strictEqual(r.error.codigo, 'PARAMETRO_INVALIDO', id + ' ' + JSON.stringify(params));
    }
    const rEv = await ejecutor.diagnosticar('eventos_errores_recientes', { horas: 99999 }, conRunner(WIN, runner));
    assert.strictEqual(rEv.error.codigo, 'PARAMETRO_INVALIDO');
    assert.strictEqual(runner.pasos.length, 0);
  });

  await test('validarParametros: defectos y normalizacion', () => {
    const def = catalogo.DIAGNOSTICOS.find((d) => d.id === 'eventos_errores_recientes');
    const v = ejecutor.validarParametros(def, {});
    assert.strictEqual(v.ok, true);
    assert.deepStrictEqual(v.valores, { horas: 24, limite: 30 });
    const defChk = catalogo.REPARACIONES.find((d) => d.id === 'chkdsk_escaneo');
    assert.strictEqual(ejecutor.validarParametros(defChk, { unidad: 'd:' }).valores.unidad, 'D:');
  });

  // ---------- Diagnósticos Windows / Linux ----------
  await test('diag red Windows: PowerShell fijo -NoProfile -NonInteractive y JSON', async () => {
    const runner = runnerFalso(() => ({
      stdout: JSON.stringify({ adaptadores: [{ nombre: 'Ethernet', ip: ['192.168.1.50'] }], resolucionDns: true }),
      stderr: '', codigo: 0,
    }));
    const r = await ejecutor.diagnosticar('red_ip_gateway_dns', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.resolucionDns, true);
    assert.strictEqual(runner.pasos.length, 1);
    assert.strictEqual(runner.pasos[0].file, 'powershell');
    assert.ok(runner.pasos[0].args.includes('-NoProfile'));
    assert.ok(runner.pasos[0].args.includes('-NonInteractive'));
    assert.ok(runner.pasos[0].args.join(' ').includes('ConvertTo-Json'));
    assert.strictEqual(r.registro.id, 'red_ip_gateway_dns');
    assert.strictEqual(r.registro.ok, true);
  });

  await test('diag red Linux: ip -j y parseo de gateway/DNS', async () => {
    const runner = runnerFalso((paso) => {
      if (paso.args[1] === 'addr') return { stdout: JSON.stringify([{ ifname: 'eth0', operstate: 'UP', addr_info: [{ family: 'inet', local: '192.168.1.60' }] }]), stderr: '', codigo: 0 };
      if (paso.args[1] === 'route') return { stdout: JSON.stringify([{ gateway: '192.168.1.1', dev: 'eth0' }]), stderr: '', codigo: 0 };
      return { stdout: 'Link 2 (eth0)\n    DNS Servers: 192.168.1.1 8.8.8.8\n', stderr: '', codigo: 0 };
    });
    const r = await ejecutor.diagnosticar('red_ip_gateway_dns', {}, conRunner(LIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.puertaEnlacePrincipal, '192.168.1.1');
    assert.deepStrictEqual(r.datos.dns, ['192.168.1.1', '8.8.8.8']);
    assert.strictEqual(r.datos.adaptadores[0].ip[0], '192.168.1.60');
  });

  await test('diag eventos Linux: journalctl JSON con horas validadas como argumento', async () => {
    const runner = runnerFalso(() => ({
      stdout: JSON.stringify({ __REALTIME_TIMESTAMP: '1767225600000000', PRIORITY: '3', _SYSTEMD_UNIT: 'cups.service', MESSAGE: 'fallo de prueba' }) + '\n',
      stderr: '', codigo: 0,
    }));
    const r = await ejecutor.diagnosticar('eventos_errores_recientes', { horas: 48, limite: 5 }, conRunner(LIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.eventos[0].origen, 'cups.service');
    assert.deepStrictEqual(runner.pasos[0].args.slice(0, 2), ['--since', '-48 hours']);
  });

  await test('diag bateria Linux: parseo de /sys/class/power_supply', async () => {
    const runner = runnerFalso(() => ({
      stdout: [
        '/sys/class/power_supply/BAT0/type:Battery',
        '/sys/class/power_supply/BAT0/capacity:87',
        '/sys/class/power_supply/BAT0/status:Discharging',
        '/sys/class/power_supply/BAT0/charge_full:4000000',
        '/sys/class/power_supply/BAT0/charge_full_design:5000000',
        '/sys/class/power_supply/AC/type:Mains',
      ].join('\n'),
      stderr: '', codigo: 0,
    }));
    const r = await ejecutor.diagnosticar('bateria', {}, conRunner(LIN, runner));
    assert.strictEqual(r.datos.presente, true);
    assert.strictEqual(r.datos.baterias[0].cargaPorcentaje, 87);
    assert.strictEqual(r.datos.baterias[0].saludPorcentaje, 80);
  });

  await test('diag bateria Linux sin bateria: presente=false, ok=true', async () => {
    const runner = runnerFalso(() => ({ stdout: '', stderr: '', codigo: 1 }));
    const r = await ejecutor.diagnosticar('bateria', {}, conRunner(LIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.presente, false);
  });

  // ---------- BitLocker ----------
  await test('bitlocker: primera via OK (cifrado)', async () => {
    const runner = runnerFalso(() => ({ stdout: 'BITLOCKER|C:|FullyEncrypted|On|100|XtsAes128|ELEV=False', stderr: '', codigo: 0 }));
    const r = await ejecutor.diagnosticar('bitlocker_estado', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.activado, true);
    assert.strictEqual(r.datos.fuente, 'Get-BitLockerVolume');
    assert.strictEqual(runner.pasos.length, 1);
  });

  await test('bitlocker: sin cmdlet cae a CIM y luego a manage-bde en espanol', async () => {
    let n = 0;
    const runner = runnerFalso(() => {
      n++;
      if (n === 1) return { stdout: 'BITLOCKER|NO-CMDLET|ELEV=True', stderr: '', codigo: 0 };
      if (n === 2) return { stdout: 'BITLOCKER-CIM|ERROR|clase no valida|ELEV=True', stderr: '', codigo: 0 };
      return {
        stdout: 'Volumen C:\n    Estado de conversion: Totalmente cifrado\n    Porcentaje cifrado: 100.0%\n    Estado de proteccion: Proteccion activada\n',
        stderr: '', codigo: 0,
      };
    });
    const r = await ejecutor.diagnosticar('bitlocker_estado', {}, conRunner(WIN, runner));
    assert.strictEqual(r.datos.activado, true);
    assert.strictEqual(r.datos.fuente, 'manage-bde');
    assert.strictEqual(runner.pasos.length, 3);
    assert.deepStrictEqual(runner.pasos[2].args, ['-status', 'C:']);
  });

  await test('bitlocker: sin elevacion y sin verificar => requiereAdmin, activado=null', async () => {
    const runner = runnerFalso((paso, i) => {
      if (i === 1) return { stdout: 'BITLOCKER|ERROR|Acceso denegado|ELEV=False', stderr: '', codigo: 0 };
      if (i === 2) return { stdout: 'BITLOCKER-CIM|ERROR|Acceso denegado|ELEV=False', stderr: '', codigo: 0 };
      return { stdout: 'ERROR: debe tener privilegios de administrador', stderr: '', codigo: 1 };
    });
    const r = await ejecutor.diagnosticar('bitlocker_estado', {}, conRunner(WIN, runner));
    assert.strictEqual(r.disponible, false);
    assert.strictEqual(r.datos.activado, null);
    assert.strictEqual(r.datos.requiereAdmin, true);
    assert.strictEqual(r.datos.motivo, 'sinPermisos');
  });

  await test('bitlocker: elevado y edicion sin BitLocker no dice requiere admin', async () => {
    const runner = runnerFalso((paso, i) => {
      if (i === 1) return { stdout: 'BITLOCKER|NO-CMDLET|ELEV=True', stderr: '', codigo: 0 };
      if (i === 2) return { stdout: 'BITLOCKER-CIM|SIN-VOLUMEN|ELEV=True', stderr: '', codigo: 0 };
      return { stdout: 'ERROR: caracteristica no disponible', stderr: '', codigo: 1 };
    });
    const r = await ejecutor.diagnosticar('bitlocker_estado', {}, conRunner(WIN, runner));
    assert.strictEqual(r.datos.requiereAdmin, false);
    assert.strictEqual(r.datos.motivo, 'sinBitLocker');
    assert.ok(/no está disponible en esta edición/.test(r.datos.detalle));
  });

  // ---------- Plataforma no disponible ----------
  await test('no disponible en Linux con motivo y sin runner (defender, sfc, bsod)', async () => {
    const runner = runnerFalso();
    for (const [fn, id] of [['diagnosticar', 'defender_estado'], ['diagnosticar', 'pantallas_azules_recientes'],
      ['diagnosticar', 'windows_update'], ['diagnosticar', 'bitlocker_estado'],
      ['reparar', 'sfc_scannow'], ['reparar', 'dism_restorehealth'], ['reparar', 'chkdsk_escaneo'],
      ['reparar', 'renovar_ip'], ['reparar', 'limpiar_cola_impresion_reiniciar_spooler']]) {
      const r = await ejecutor[fn](id, {}, conRunner(LIN, runner));
      assert.strictEqual(r.ok, false, id);
      assert.strictEqual(r.disponible, false, id);
      assert.strictEqual(r.error.codigo, 'NO_DISPONIBLE', id);
      assert.ok(r.datos.motivo.length > 10, id);
    }
    assert.strictEqual(runner.pasos.length, 0);
  });

  await test('plataforma no soportada (darwin) no disponible sin runner', async () => {
    const runner = runnerFalso();
    const r = await ejecutor.diagnosticar('red_ip_gateway_dns', {}, conRunner({ platform: 'darwin' }, runner));
    assert.strictEqual(r.error.codigo, 'NO_DISPONIBLE');
    assert.strictEqual(runner.pasos.length, 0);
  });

  // ---------- Dry-run ----------
  await test('dry-run SFC: plan con punto de restauracion y UAC, sin runner', async () => {
    const runner = runnerFalso();
    const r = await ejecutor.reparar('sfc_scannow', {}, conRunner(WIN, runner, { simulado: true }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.simulado, true);
    assert.strictEqual(runner.pasos.length, 0);
    assert.strictEqual(r.pasos.length, 2);
    assert.strictEqual(r.pasos[0].rol, 'punto-restauracion');
    assert.strictEqual(r.pasos[1].file, 'sfc.exe');
    assert.deepStrictEqual(r.pasos[1].args, ['/scannow']);
    assert.strictEqual(r.pasos[1].elevado, true);
    assert.deepStrictEqual(r.verificacionSugerida, ['eventos_errores_recientes']);
  });

  await test('dry-run diagnostico y alias dryRun', async () => {
    const runner = runnerFalso();
    const r = await ejecutor.diagnosticar('disco_espacio_salud', {}, conRunner(LIN, runner, { dryRun: true }));
    assert.strictEqual(r.simulado, true);
    assert.strictEqual(runner.pasos.length, 0);
    assert.ok(r.pasos.length >= 1);
  });

  // ---------- Reparaciones Windows ----------
  await test('reparar vaciar-dns Windows OK con registro estructurado', async () => {
    const registros = [];
    const runner = runnerFalso(() => ({ stdout: '{"ok":true,"metodo":"Clear-DnsClientCache"}', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('vaciar_cache_dns', {},
      conRunner(WIN, runner, { onRegistro: (reg) => registros.push(reg) }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.codigoSalida, 0);
    assert.deepStrictEqual(r.verificacionSugerida, ['red_ip_gateway_dns']);
    assert.strictEqual(registros.length, 1);
    assert.strictEqual(registros[0].id, 'vaciar_cache_dns');
    assert.strictEqual(registros[0].tipo, 'reparacion');
    assert.ok(!('stdout' in registros[0]));
  });

  await test('reparar limpiar-cola sin elevar: comprueba admin y marca UAC', async () => {
    const runner = runnerFalso((paso) => {
      if (paso.rol === 'comprobacion-admin') return { stdout: 'False', stderr: '', codigo: 0 };
      return { stdout: '{"ok":true,"archivosBorrados":3,"spooler":"Running"}', stderr: '', codigo: 0 };
    });
    const r = await ejecutor.reparar('limpiar_cola_impresion_reiniciar_spooler', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.archivosBorrados, 3);
    const principal = runner.pasos.find((p) => p.rol === 'principal');
    assert.strictEqual(principal.elevado, true);
    assert.ok(principal.psScript.includes('Stop-Service -Name Spooler'));
    assert.ok(principal.psScript.includes('spool\\\\PRINTERS') || principal.psScript.includes('spool\\PRINTERS'));
  });

  await test('reparar ya elevado: no comprueba admin ni pide UAC', async () => {
    const runner = runnerFalso(() => ({ stdout: '{"ok":true,"servicio":"bits","nombreWindows":"BITS","estado":"Running"}', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('reiniciar_servicio', { servicio: 'bits' },
      conRunner(WIN, runner, { elevado: true }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(runner.pasos.length, 1);
    assert.strictEqual(runner.pasos[0].elevado, false);
    assert.ok(runner.pasos[0].psScript.includes("Restart-Service -Name 'BITS'"));
  });

  await test('lanzador UAC: Start-Process -Verb RunAs con rutas escapadas', () => {
    const s = ejecutor.construirLanzadorElevado("C:\\Temp\\a'b.ps1", 'C:\\Temp\\o.txt', 'C:\\Temp\\e.txt');
    assert.ok(s.includes('Start-Process powershell -Verb RunAs'));
    assert.ok(s.includes("a''b.ps1"));
    assert.ok(s.includes('-RedirectStandardOutput'));
    assert.ok(s.includes('PS-EXIT:'));
  });

  await test('UAC cancelado: error UAC_CANCELADO sin afirmar reparacion', async () => {
    const runner = runnerFalso((paso) => {
      if (paso.rol === 'comprobacion-admin') return { stdout: 'False', stderr: '', codigo: 0 };
      return { stdout: '', stderr: 'The operation was canceled by the user.', codigo: -1223 };
    });
    const r = await ejecutor.reparar('limpiar_cola_impresion_reiniciar_spooler', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'UAC_CANCELADO');
  });

  await test('punto de restauracion que falla no bloquea SFC y queda registrado', async () => {
    const runner = runnerFalso((paso) => {
      if (paso.rol === 'punto-restauracion') {
        return { stdout: '{"ok":false,"error":"La restauracion del sistema esta desactivada"}', stderr: '', codigo: 1 };
      }
      return { stdout: 'Windows Resource Protection did not find any integrity violations.', stderr: '', codigo: 0 };
    });
    const r = await ejecutor.reparar('sfc_scannow', {}, conRunner(WIN, runner, { elevado: true }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.puntoRestauracion.intentado, true);
    assert.strictEqual(r.puntoRestauracion.ok, false);
    assert.strictEqual(runner.pasos.length, 2);
  });

  await test('punto de restauracion se puede omitir con puntoRestauracion=false', async () => {
    const runner = runnerFalso(() => ({ stdout: 'ok', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('dism_restorehealth', {},
      conRunner(WIN, runner, { elevado: true, puntoRestauracion: false }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(runner.pasos.length, 1);
    assert.strictEqual(runner.pasos[0].file, 'dism.exe');
    assert.deepStrictEqual(runner.pasos[0].args, ['/Online', '/Cleanup-Image', '/RestoreHealth']);
    assert.strictEqual(r.puntoRestauracion, null);
  });

  await test('chkdsk solo escaneo: args sin /f ni /r', async () => {
    const runner = runnerFalso(() => ({ stdout: 'Windows has scanned the file system and found no problems.', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('chkdsk_escaneo', { unidad: 'd:' },
      conRunner(WIN, runner, { elevado: true }));
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(runner.pasos[0].args, ['D:']);
  });

  await test('pagina de prueba Windows con nombre valido con espacios y parentesis', async () => {
    const runner = runnerFalso(() => ({ stdout: '{"ok":true,"impresora":"HP LaserJet (Oficina)"}', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('pagina_prueba_impresora', { impresora: 'HP LaserJet (Oficina)' }, conRunner(WIN, runner));
    assert.strictEqual(r.ok, true);
    assert.ok(runner.pasos[0].psScript.includes("Name='HP LaserJet (Oficina)'"));
    assert.ok(runner.pasos[0].psScript.includes('PrintTestPage'));
  });

  await test('pagina de prueba Linux exige nombre de cola CUPS', async () => {
    const runner = runnerFalso(() => ({ stdout: 'request id is HP-1', stderr: '', codigo: 0 }));
    const ok = await ejecutor.reparar('pagina_prueba_impresora', { impresora: 'HP_Oficina' }, conRunner(LIN, runner));
    assert.strictEqual(ok.ok, true);
    assert.deepStrictEqual(runner.pasos[0].args, ['-d', 'HP_Oficina', '/usr/share/cups/data/testprint']);
    const mal = await ejecutor.reparar('pagina_prueba_impresora', { impresora: 'HP Oficina' }, conRunner(LIN, runner));
    assert.strictEqual(mal.error.codigo, 'PARAMETRO_INVALIDO');
    assert.strictEqual(runner.pasos.length, 1);
  });

  await test('limpiar-temporales Windows solo rutas TEMP, nunca Descargas', async () => {
    const runner = runnerFalso(() => ({ stdout: '{"ok":true,"archivosBorrados":10,"bytesLiberados":1234,"rutas":["C:\\\\Temp"]}', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('limpieza_temporales', { antiguedadDias: 3 }, conRunner(WIN, runner));
    assert.strictEqual(r.ok, true);
    const script = runner.pasos[0].psScript;
    assert.ok(script.includes('$env:TEMP'));
    assert.ok(!/Downloads|Descargas|Documents|Documentos/.test(script));
    assert.ok(script.includes('AddDays(-3)'));
    assert.strictEqual(r.salidaResumen, 'Archivos temporales borrados: 10');
  });

  await test('limpiar-temporales Linux: find /tmp propio con uid y antiguedad', async () => {
    const runner = runnerFalso(() => ({ stdout: '/tmp/a.tmp\n/tmp/b.tmp\n', stderr: '', codigo: 0 }));
    const r = await ejecutor.reparar('limpieza_temporales', { antiguedadDias: 7 }, conRunner(LIN, runner));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.archivosBorrados, 2);
    assert.deepStrictEqual(runner.pasos[0].args,
      ['/tmp', '-maxdepth', '1', '-type', 'f', '-user', '1000', '-mtime', '+7', '-print', '-delete']);
    assert.ok(!r.salidaResumen.includes('a.tmp')); // sin nombres de archivo
  });

  // ---------- Fallos, timeout, salida inválida ----------
  await test('timeout: runner lento produce error TIMEOUT', async () => {
    const runner = async () => {
      await new Promise((res) => setTimeout(res, 200));
      return { stdout: '{}', stderr: '', codigo: 0 };
    };
    const r = await ejecutor.diagnosticar('red_ip_gateway_dns', {}, conRunner(WIN, runner, { timeoutMs: 30 }));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'TIMEOUT');
  });

  await test('fallo de comando: codigo de salida y resumen truncado', async () => {
    const runner = runnerFalso(() => ({ stdout: 'x'.repeat(5000), stderr: '', codigo: 5 }));
    const r = await ejecutor.reparar('vaciar_cache_dns', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'COMANDO_FALLO');
    assert.strictEqual(r.codigoSalida, 5);
    assert.ok(r.salidaResumen.length <= 2100);
    assert.ok(r.salidaResumen.includes('resumen truncado'));
  });

  await test('salida no JSON donde se esperaba JSON: SALIDA_INVALIDA', async () => {
    const runner = runnerFalso(() => ({ stdout: 'esto no es json', stderr: '', codigo: 0 }));
    const r = await ejecutor.diagnosticar('red_ip_gateway_dns', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'SALIDA_INVALIDA');
  });

  await test('error JSON de PowerShell: COMANDO_FALLO con mensaje', async () => {
    const runner = runnerFalso(() => ({ stdout: '{"error":"Acceso denegado al servicio"}', stderr: '', codigo: 0 }));
    const r = await ejecutor.diagnosticar('servicios_clave', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'COMANDO_FALLO');
    assert.ok(r.error.mensaje.includes('Acceso denegado'));
  });

  await test('runner que lanza excepcion no rompe el ejecutor', async () => {
    const runner = async () => { throw new Error('spawn powershell ENOENT'); };
    const r = await ejecutor.diagnosticar('red_ip_gateway_dns', {}, conRunner(WIN, runner));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.codigo, 'COMANDO_FALLO');
  });

  await test('crearEjecutor fija dependencias', async () => {
    const runner = runnerFalso(() => ({ stdout: '{"ok":true}', stderr: '', codigo: 0 }));
    const ex = ejecutor.crearEjecutor({ platform: 'win32', runner: runner });
    assert.strictEqual(ex.listarCatalogo().plataforma, 'win32');
    const r = await ex.reparar('vaciar_cache_dns');
    assert.strictEqual(r.ok, true);
  });

  await test('DISM codigo 3010 es exito con reinicio requerido', async () => {
    const runner = runnerFalso(() => ({ stdout: 'The restore operation completed successfully.', stderr: '', codigo: 3010 }));
    const r = await ejecutor.reparar('dism_restorehealth', {},
      conRunner(WIN, runner, { elevado: true, puntoRestauracion: false }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.reinicioRequerido, true);
    assert.strictEqual(r.codigoSalida, 3010);
  });

  await test('CHKDSK escaneo con errores hallados (codigo 1) no es fallo', async () => {
    const runner = runnerFalso(() => ({ stdout: 'Windows has checked the file system and found problems.', stderr: '', codigo: 1 }));
    const r = await ejecutor.reparar('chkdsk_escaneo', {}, conRunner(WIN, runner, { elevado: true }));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.datos.erroresEncontrados, true);
  });

  await test('Linux sin herramientas: disponible=false con motivo, no lista vacia sana', async () => {
    const runner = runnerFalso(() => ({ stdout: '', stderr: 'command not found', codigo: 127 }));
    const imp = await ejecutor.diagnosticar('impresoras_cola_spooler', {}, conRunner(LIN, runner));
    assert.strictEqual(imp.disponible, false);
    assert.ok(/CUPS/.test(imp.datos.motivo));
    const disp = await ejecutor.diagnosticar('dispositivos_problema', {}, conRunner(LIN, runner));
    assert.strictEqual(disp.disponible, false);
    assert.ok(/lsusb/.test(disp.datos.motivo));
  });

  await test('resumirSalida quita nulos UTF-16 de SFC', () => {
    assert.strictEqual(ejecutor.resumirSalida('S\u0000F\u0000C\u0000 ok'), 'SFC ok');
  });

  // ---------- Lectura real inocua en Linux ----------
  if (process.platform === 'linux') {
    await test('real Linux (solo lectura): cpu-ram con runner real', async () => {
      const r = await ejecutor.diagnosticar('cpu_ram', {}, { platform: 'linux' });
      assert.strictEqual(r.ok, true, JSON.stringify(r.error));
      assert.ok(r.datos.ram.totalBytes > 0);
      assert.ok(Array.isArray(r.datos.procesosTop));
    });
  }

  console.log('---');
  console.log('RESULTADO: ' + pass + ' pass, ' + fail + ' fail, ' + (pass + fail) + ' total');
  if (fallos.length) {
    console.log('Fallos:');
    fallos.forEach((f) => console.log('  - ' + f));
  }
  process.exitCode = fail ? 1 : 0;
}

main().catch((e) => {
  console.error('Error fatal en tests:', e);
  process.exitCode = 1;
});
