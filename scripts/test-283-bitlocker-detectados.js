// Pruebas 2.5.33 (283) de escritorio con salidas SIMULADAS (sin PC
// Windows real): BitLocker con administrador detecta el estado real
// (Get-BitLockerVolume, CIM Win32_EncryptableVolume y manage-bde en
// español/inglés, con mojibake OEM), el mensaje de permisos solo sale
// cuando de verdad falta elevación y la causa real (edición sin
// BitLocker / error) se distingue en `motivo`.
//   node scripts/test-283-bitlocker-detectados.js
'use strict';
const {
  PS_BITLOCKER,
  PS_BITLOCKER_CIM,
  parseBitLockerOutput,
  parseBitLockerCimOutput,
  parseManageBdeOutput,
  detectBitLocker,
} = require('../detect');

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond) {
  if (cond) pass++;
  else { fail++; failures.push(name); console.log('FALLO:', name); }
}

(async () => {
  // --- Scripts: elevación real + tres vías ---
  check('283 script PS reporta elevación (IsInRole) y ELEV=',
    PS_BITLOCKER.includes('IsInRole') && PS_BITLOCKER.includes('ELEV=') &&
    PS_BITLOCKER.includes('Get-BitLockerVolume') && PS_BITLOCKER.includes('$env:SystemDrive'));
  check('283 script CIM namespace/clase/método y elevación',
    PS_BITLOCKER_CIM.includes('microsoftvolumeencryption') &&
    PS_BITLOCKER_CIM.includes('Win32_EncryptableVolume') &&
    PS_BITLOCKER_CIM.includes('GetConversionStatus') && PS_BITLOCKER_CIM.includes('ELEV='));

  // --- Get-BitLockerVolume con admin: estado real ---
  const on = parseBitLockerOutput('BITLOCKER|C:|FullyEncrypted|On|100|XTS-AES-256|ELEV=True');
  check('283 BL con admin activado protegido 100%',
    on.disponible === true && on.activado === true && on.estadoProteccion === 'activada' &&
    on.porcentajeCifrado === 100 && on.elevado === true && on.motivo === '' && on.requiereAdmin === false);
  const off = parseBitLockerOutput('BITLOCKER|C:|FullyDecrypted|Off|0|None|ELEV=True');
  check('283 BL con admin desactivado 0%',
    off.disponible === true && off.activado === false && off.porcentajeCifrado === 0 && off.elevado === true);
  const errAdminElevado = parseBitLockerOutput('BITLOCKER|ERROR|Acceso denegado|ELEV=True');
  check('283 BL error con admin NO se etiqueta sinPermisos',
    errAdminElevado.disponible === false && errAdminElevado.motivo === 'error' &&
    errAdminElevado.requiereAdmin === false && errAdminElevado.elevado === true &&
    errAdminElevado.detalle === 'Acceso denegado');
  const errSinAdmin = parseBitLockerOutput('BITLOCKER|ERROR|Acceso denegado|ELEV=False');
  check('283 BL error sin admin sí es sinPermisos',
    errSinAdmin.motivo === 'sinPermisos' && errSinAdmin.requiereAdmin === true && errSinAdmin.elevado === false);
  const noCmdlet = parseBitLockerOutput('BITLOCKER|NO-CMDLET|ELEV=True');
  check('283 BL cmdlet ausente con admin = sinBitLocker',
    noCmdlet.motivo === 'sinBitLocker' && noCmdlet.requiereAdmin === false && noCmdlet.activado === null);

  // --- CIM Win32_EncryptableVolume ---
  const cimOn = parseBitLockerCimOutput('BITLOCKER-CIM|C:|1|1|100|ELEV=True');
  check('283 CIM cifrado protección activada 100%',
    cimOn.disponible === true && cimOn.activado === true && cimOn.estadoVolumen === 'cifrado' &&
    cimOn.estadoProteccion === 'activada' && cimOn.porcentajeCifrado === 100 &&
    cimOn.fuente === 'Win32_EncryptableVolume' && cimOn.elevado === true);
  const cimOff = parseBitLockerCimOutput('BITLOCKER-CIM|C:|0|0|0|ELEV=True');
  check('283 CIM descifrado protección desactivada',
    cimOff.activado === false && cimOff.estadoVolumen === 'descifrado' && cimOff.estadoProteccion === 'desactivada');
  const cimParcial = parseBitLockerCimOutput('BITLOCKER-CIM|C:|2|1|47|ELEV=False');
  check('283 CIM cifrando parcial 47%',
    cimParcial.activado === true && cimParcial.estadoVolumen === 'cifrando' && cimParcial.porcentajeCifrado === 47);
  const cimSinVol = parseBitLockerCimOutput('BITLOCKER-CIM|SIN-VOLUMEN|ELEV=True');
  check('283 CIM sin volumen = sinBitLocker',
    cimSinVol.disponible === false && cimSinVol.motivo === 'sinBitLocker' && cimSinVol.requiereAdmin === false);
  const cimNs = parseBitLockerCimOutput('BITLOCKER-CIM|ERROR|Espacio de nombres no válido|ELEV=True');
  check('283 CIM namespace inválido con admin no es sinPermisos',
    cimNs.motivo !== 'sinPermisos' && cimNs.requiereAdmin === false);

  // --- manage-bde español/inglés, mojibake y errores ---
  const bdeEs = parseManageBdeOutput([
    'Cifrado de unidad BitLocker: Herramienta de configuración versión 10.0.26100',
    'Volumen C: [OS]',
    '    Estado de conversión:    Totalmente cifrado',
    '    Porcentaje cifrado:      100,0 %',
    '    Estado de protección:    Protección activada',
  ].join('\n'));
  check('283 manage-bde ES activado 100%',
    bdeEs.disponible === true && bdeEs.activado === true && bdeEs.estadoProteccion === 'activada' && bdeEs.porcentajeCifrado === 100);
  const bdeMojibake = parseManageBdeOutput([
    'Volumen C: [OS]',
    '    Estado de conversi�n:    Totalmente cifrado',
    '    Porcentaje cifrado:      100,0 %',
    '    Estado de protecci�n:    Protecci�n activada',
  ].join('\n'));
  check('283 manage-bde ES con mojibake OEM activado 100%',
    bdeMojibake.activado === true && bdeMojibake.estadoProteccion === 'activada' &&
    bdeMojibake.estadoVolumen === 'cifrado' && bdeMojibake.porcentajeCifrado === 100);
  const bdeSoloPct = parseManageBdeOutput('Volumen C:\n    63,5 %\n');
  check('283 manage-bde solo porcentaje (sin idioma) cifrando',
    bdeSoloPct.activado === true && bdeSoloPct.estadoVolumen === 'cifrando' && bdeSoloPct.porcentajeCifrado === 64);
  const bdeEnOff = parseManageBdeOutput('Volume C:\n Conversion Status: Fully Decrypted\n Percentage Encrypted: 0.0%\n Protection Status: Protection Off');
  check('283 manage-bde EN desactivado', bdeEnOff.activado === false && bdeEnOff.porcentajeCifrado === 0);
  const bdeHome = parseManageBdeOutput([
    'Cifrado de unidad BitLocker: Herramienta de configuración versión 10.0.26100',
    'ERROR: La característica de BitLocker no está disponible en esta versión de Windows.',
    'NOTA: para obtener acceso a esta información, debe tener privilegios de administrador.',
  ].join('\n'));
  check('283 manage-bde Home: causa real sinBitLocker y detalle = línea ERROR',
    bdeHome.disponible === false && bdeHome.motivo === 'sinBitLocker' && bdeHome.requiereAdmin === false &&
    bdeHome.detalle.indexOf('ERROR:') === 0 && bdeHome.detalle.indexOf('Herramienta') === -1);
  const bdeSinAdmin = parseManageBdeOutput([
    'Cifrado de unidad BitLocker: Herramienta de configuración versión 10.0.26100',
    'ERROR: se produjo un error (código 0x80070005):',
    'Acceso denegado.',
    'NOTA: para obtener acceso a esta información, debe tener privilegios de administrador.',
  ].join('\n'));
  check('283 manage-bde 0x80070005 = sinPermisos con detalle ERROR',
    bdeSinAdmin.motivo === 'sinPermisos' && bdeSinAdmin.requiereAdmin === true &&
    bdeSinAdmin.detalle.indexOf('0x80070005') !== -1);

  // --- detectBitLocker: flujo completo ---
  // Admin + cmdlet OK: estado real, sin tocar las otras vías.
  let cmdLlamado = false;
  const directo = await detectBitLocker({
    platform: 'win32',
    runPs: async () => 'BITLOCKER|C:|FullyEncrypted|On|100|XTS-AES-256|ELEV=True',
    runCmd: async () => { cmdLlamado = true; return ''; },
  });
  check('283 flujo admin cmdlet OK estado real',
    directo.activado === true && directo.elevado === true && directo.motivo === '' && cmdLlamado === false);
  // Admin + sin cmdlet (Home) + CIM OK: estado real por CIM.
  const porCim = await detectBitLocker({
    platform: 'win32',
    runPs: async (s) => (s.includes('Win32_EncryptableVolume')
      ? 'BITLOCKER-CIM|C:|1|1|100|ELEV=True'
      : 'BITLOCKER|NO-CMDLET|ELEV=True'),
    runCmd: async () => { throw new Error('no debe llamarse'); },
  });
  check('283 flujo admin sin cmdlet cae a CIM y detecta',
    porCim.activado === true && porCim.fuente === 'Win32_EncryptableVolume' && porCim.requiereAdmin === false);
  // Admin + sin cmdlet + CIM sin volumen + manage-bde Home:
  // sinBitLocker, NUNCA «requiere administrador» (el reporte real).
  const home = await detectBitLocker({
    platform: 'win32',
    runPs: async (s) => (s.includes('Win32_EncryptableVolume')
      ? 'BITLOCKER-CIM|SIN-VOLUMEN|ELEV=True'
      : 'BITLOCKER|NO-CMDLET|ELEV=True'),
    runCmd: async () => 'ERROR: La característica de BitLocker no está disponible en esta versión de Windows.\nNOTA: debe tener privilegios de administrador.',
  });
  check('283 flujo admin edición Home = sinBitLocker, no permisos',
    home.disponible === false && home.motivo === 'sinBitLocker' && home.requiereAdmin === false &&
    home.elevado === true && home.detalle.indexOf('no está disponible') !== -1);
  // Admin + acceso denegado en todo: error con causa real.
  const denegadoAdmin = await detectBitLocker({
    platform: 'win32',
    runPs: async (s) => (s.includes('Win32_EncryptableVolume')
      ? 'BITLOCKER-CIM|ERROR|Acceso denegado|ELEV=True'
      : 'BITLOCKER|ERROR|Acceso denegado|ELEV=True'),
    runCmd: async () => 'ERROR: 0x80070005 Acceso denegado. NOTA: privilegios de administrador.',
  });
  check('283 flujo admin acceso denegado = error real, no sinPermisos',
    denegadoAdmin.motivo === 'error' && denegadoAdmin.requiereAdmin === false &&
    denegadoAdmin.detalle.indexOf('Acceso denegado') !== -1);
  // Sin admin de verdad: único caso sinPermisos.
  const sinAdmin = await detectBitLocker({
    platform: 'win32',
    runPs: async (s) => (s.includes('Win32_EncryptableVolume')
      ? 'BITLOCKER-CIM|ERROR|Acceso denegado|ELEV=False'
      : 'BITLOCKER|ERROR|Acceso denegado|ELEV=False'),
    runCmd: async () => 'ERROR: 0x80070005 Acceso denegado.',
  });
  check('283 flujo sin admin = sinPermisos requiere administrador',
    sinAdmin.motivo === 'sinPermisos' && sinAdmin.requiereAdmin === true &&
    sinAdmin.detalle === 'requiere administrador' && sinAdmin.elevado === false);
  // Sin admin pero CIM responde: estado real sin exigir admin.
  const cimSinAdmin = await detectBitLocker({
    platform: 'win32',
    runPs: async (s) => (s.includes('Win32_EncryptableVolume')
      ? 'BITLOCKER-CIM|C:|0|0|0|ELEV=False'
      : 'BITLOCKER|ERROR|Acceso denegado|ELEV=False'),
    runCmd: async () => { throw new Error('no debe llamarse'); },
  });
  check('283 flujo sin admin CIM detecta desactivado',
    cimSinAdmin.disponible === true && cimSinAdmin.activado === false && cimSinAdmin.requiereAdmin === false);
  // Respaldo manage-bde ES con admin y sin cmdlet/CIM.
  const porBde = await detectBitLocker({
    platform: 'win32',
    systemDrive: 'C:',
    runPs: async (s) => (s.includes('Win32_EncryptableVolume')
      ? 'BITLOCKER-CIM|ERROR|sin namespace|ELEV=True'
      : 'BITLOCKER|NO-CMDLET|ELEV=True'),
    runCmd: async () => 'Volumen C:\n Estado de conversión: Totalmente cifrado\n Porcentaje cifrado: 100,0 %\n Estado de protección: Protección activada',
  });
  check('283 flujo admin respaldo manage-bde ES detecta',
    porBde.activado === true && porBde.fuente === 'manage-bde' && porBde.porcentajeCifrado === 100);
  const linux = await detectBitLocker({ platform: 'linux', runPs: async () => { throw new Error('no'); } });
  check('283 Linux no verificado sinBitLocker',
    linux.disponible === false && linux.activado === null && linux.motivo === 'sinBitLocker');

  console.log('\n== resumen 283 escritorio: ' + pass + ' pasaron, ' + fail + ' fallaron ==');
  if (fail) {
    console.log('Fallos: ' + failures.join(', '));
    process.exit(1);
  }
  process.exit(0);
})().catch((e) => {
  console.error('La prueba 283 rompió:', e);
  process.exit(1);
});
