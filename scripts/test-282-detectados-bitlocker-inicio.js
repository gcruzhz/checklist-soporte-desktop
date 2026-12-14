// Pruebas 2.5.32 (282) de escritorio con salidas SIMULADAS (sin PC
// Windows real): parsers de BitLocker (Get-BitLockerVolume y
// manage-bde, inglés/español), detectBitLocker con respaldo y error de
// administrador, detectChecks dejando detalles.bitlocker, y la
// limpieza del menú Inicio (script seguro con respaldo, parseo del
// resultado, solo Windows, timeout).
//   node scripts/test-282-detectados-bitlocker-inicio.js
'use strict';
const fs = require('fs');
const path = require('path');
const {
  PS_BITLOCKER,
  parseBitLockerOutput,
  parseManageBdeOutput,
  detectBitLocker,
  detectChecks,
  buildLimpiarMenuInicioScript,
  parseLimpiarMenuInicioOutput,
  limpiarMenuInicio,
  LIMPIAR_INICIO_TIMEOUT_MS,
} = require('../detect');

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond) {
  if (cond) pass++;
  else { fail++; failures.push(name); console.log('FALLO:', name); }
}

(async () => {
  // --- BitLocker: Get-BitLockerVolume ---
  check('282 script PS usa Get-BitLockerVolume y volumen del sistema',
    PS_BITLOCKER.includes('Get-BitLockerVolume') && PS_BITLOCKER.includes('$env:SystemDrive'));
  const on = parseBitLockerOutput('BITLOCKER|C:|FullyEncrypted|On|100|XTS-AES-256');
  check('282 BL activado protegido 100%',
    on.disponible === true && on.activado === true && on.estadoProteccion === 'activada' &&
    on.estadoVolumen === 'cifrado' && on.porcentajeCifrado === 100 && on.volumen === 'C:' &&
    on.fuente === 'Get-BitLockerVolume' && on.requiereAdmin === false);
  const off = parseBitLockerOutput('BITLOCKER|C:|FullyDecrypted|Off|0|None');
  check('282 BL desactivado',
    off.disponible === true && off.activado === false && off.estadoProteccion === 'desactivada' &&
    off.estadoVolumen === 'descifrado' && off.porcentajeCifrado === 0);
  const parcial = parseBitLockerOutput('BITLOCKER|C:|EncryptionInProgress|On|47|XTS-AES-128');
  check('282 BL cifrando parcial 47%',
    parcial.activado === true && parcial.estadoVolumen === 'cifrando' && parcial.porcentajeCifrado === 47);
  const suspendido = parseBitLockerOutput('BITLOCKER|C:|FullyEncrypted|Off|100|XTS-AES-256');
  check('282 BL cifrado con protección desactivada (suspendido)',
    suspendido.activado === true && suspendido.estadoProteccion === 'desactivada' && suspendido.porcentajeCifrado === 100);
  const noCmdlet = parseBitLockerOutput('BITLOCKER|NO-CMDLET');
  check('282 BL cmdlet no disponible no afirma apagado',
    noCmdlet.disponible === false && noCmdlet.activado === null && noCmdlet.requiereAdmin === false);
  const errAdmin = parseBitLockerOutput('BITLOCKER|ERROR|Access is denied. Administrator privileges are required.');
  check('282 BL error requiere administrador',
    errAdmin.disponible === false && errAdmin.activado === null && errAdmin.requiereAdmin === true);
  const vacio = parseBitLockerOutput('');
  check('282 BL salida vacía no verificada', vacio.disponible === false && vacio.activado === null);

  // --- BitLocker: manage-bde (inglés y español) ---
  const bdeEn = parseManageBdeOutput([
    'Volume C: [OS]',
    '    Conversion Status:    Fully Encrypted',
    '    Percentage Encrypted: 100.0%',
    '    Protection Status:    Protection On',
  ].join('\n'));
  check('282 manage-bde EN activado 100%',
    bdeEn.disponible === true && bdeEn.activado === true && bdeEn.estadoProteccion === 'activada' &&
    bdeEn.porcentajeCifrado === 100 && bdeEn.volumen === 'C:' && bdeEn.fuente === 'manage-bde');
  const bdeEs = parseManageBdeOutput([
    'Volumen C: [OS]',
    '    Estado de conversión:    Totalmente cifrado',
    '    Porcentaje cifrado:      100,0 %',
    '    Estado de protección:    Protección activada',
  ].join('\n'));
  check('282 manage-bde ES activado 100%',
    bdeEs.activado === true && bdeEs.estadoProteccion === 'activada' && bdeEs.porcentajeCifrado === 100);
  const bdeOff = parseManageBdeOutput('Volume C:\n Conversion Status: Fully Decrypted\n Percentage Encrypted: 0.0%\n Protection Status: Protection Off');
  check('282 manage-bde desactivado', bdeOff.activado === false && bdeOff.porcentajeCifrado === 0);
  const bdeParcial = parseManageBdeOutput('Volume C:\n Conversion Status: Encryption in Progress\n Percentage Encrypted: 63.5%\n Protection Status: Protection On');
  check('282 manage-bde cifrando parcial', bdeParcial.activado === true && bdeParcial.estadoVolumen === 'cifrando' && bdeParcial.porcentajeCifrado === 64);
  const bdeAdmin = parseManageBdeOutput('ERROR: An attempt to access a required resource was denied.\nCheck that you have administrative rights on the computer.');
  check('282 manage-bde sin admin no afirma apagado',
    bdeAdmin.disponible === false && bdeAdmin.activado === null && bdeAdmin.requiereAdmin === true);

  // --- detectBitLocker: flujo con respaldo ---
  const directo = await detectBitLocker({
    platform: 'win32',
    runPs: async () => 'BITLOCKER|C:|FullyEncrypted|On|100|XTS-AES-256',
    runCmd: async () => { throw new Error('no debe llamarse'); },
  });
  check('282 detectBitLocker directo por PS', directo.activado === true && directo.fuente === 'Get-BitLockerVolume');
  let cmdArgs = null;
  const respaldo = await detectBitLocker({
    platform: 'win32',
    systemDrive: 'C:',
    runPs: async () => 'BITLOCKER|NO-CMDLET',
    runCmd: async (cmd, args) => { cmdArgs = [cmd, args]; return 'Volume C:\n Conversion Status: Fully Encrypted\n Percentage Encrypted: 100.0%\n Protection Status: Protection On'; },
  });
  check('282 detectBitLocker cae a manage-bde -status C:',
    respaldo.activado === true && respaldo.fuente === 'manage-bde' &&
    cmdArgs[0] === 'manage-bde' && cmdArgs[1].join(' ') === '-status C:');
  const sinAdmin = await detectBitLocker({
    platform: 'win32',
    runPs: async () => 'BITLOCKER|ERROR|Access is denied',
    runCmd: async () => 'ERROR: access denied, administrative rights required',
  });
  check('282 detectBitLocker sin admin: no verificado + requiereAdmin',
    sinAdmin.disponible === false && sinAdmin.activado === null && sinAdmin.requiereAdmin === true);
  const linux = await detectBitLocker({ platform: 'linux', runPs: async () => { throw new Error('no'); } });
  check('282 detectBitLocker en Linux no verificado', linux.disponible === false && linux.activado === null);
  const driveRaro = await detectBitLocker({
    platform: 'win32',
    systemDrive: 'C:; del /s',
    runPs: async () => 'BITLOCKER|NO-CMDLET',
    runCmd: async (cmd, args) => { cmdArgs = [cmd, args]; return 'Volume C:\n Percentage Encrypted: 0.0%\n Protection Status: Protection Off'; },
  });
  check('282 systemDrive inválido se fuerza a C: (sin inyección)',
    cmdArgs[1][1] === 'C:' && driveRaro.activado === false);

  // --- detectChecks deja detalles.bitlocker (Windows simulado) ---
  const checksRes = await detectChecks({
    platform: 'win32',
    serial: 'SERIE282',
    runPs: async (script) => {
      if (script.includes('Get-BitLockerVolume')) return 'BITLOCKER|C:|FullyEncrypted|On|100|XTS-AES-256';
      return '';
    },
    runCmd: async () => '',
    fileExists: () => false,
    listDir: () => [],
    desktopDirs: [],
    startMenuDirs: [],
    userProfile: 'C:\\Users\\Test',
    programFiles: [],
  });
  check('282 detectChecks detalles.bitlocker activado 100%',
    !!(checksRes.detalles && checksRes.detalles.bitlocker) &&
    checksRes.detalles.bitlocker.activado === true &&
    checksRes.detalles.bitlocker.porcentajeCifrado === 100);
  const checksLinux = await detectChecks({ platform: 'linux', serial: 'SERIE282' });
  check('282 detectChecks Linux sin bitlocker inventado',
    !(checksLinux.detalles && checksLinux.detalles.bitlocker));

  // --- Limpiar menú Inicio: script seguro ---
  const script = buildLimpiarMenuInicioScript();
  check('282 script pinnedList vacío en LayoutModification y ConfigureStartPins',
    (script.match(/pinnedList/g) || []).length >= 2 && script.includes('LayoutModification.json') &&
    script.includes('ConfigureStartPins'));
  check('282 script oculta recomendaciones',
    script.includes('HideRecommendedSection') && script.includes('Start_TrackProgs') &&
    script.includes('Start_TrackDocs') && script.includes('Start_IrisRecommendations'));
  check('282 script respalda con marca de tiempo antes de tocar',
    script.includes('respaldo-menu-inicio') && script.includes("Get-Date -Format 'yyyyMMdd-HHmmss'") &&
    script.includes('Copy-Item -LiteralPath $layout') && script.includes('Copy-Item -LiteralPath $start2'));
  check('282 script solo borra start2.bin exacto, sin recursivo ni comodines',
    (script.match(/Remove-Item/g) || []).length === 1 &&
    script.includes('Remove-Item -LiteralPath $start2 -Force') &&
    !script.includes('-Recurse') && !/Remove-Item[^\n]*\*/.test(script));
  check('282 script no desinstala ni toca programas/archivos del usuario',
    !/Uninstall|msiexec|winget|Remove-AppxPackage/i.test(script) &&
    !script.includes('$env:USERPROFILE\\Documents') && !script.includes('Desktop\\'));
  check('282 script reinicia solo StartMenuExperienceHost',
    script.includes("Stop-Process -Name 'StartMenuExperienceHost'") && !script.includes('Stop-Process -Name explorer'));
  check('282 script usuario actual sin UAC ni HKLM',
    !script.includes('RunAs') && !script.includes('HKLM:') && script.includes('HKCU:'));
  check('282 timeout limpieza 60s', LIMPIAR_INICIO_TIMEOUT_MS === 60000);

  // --- Limpiar menú Inicio: parseo y flujo ---
  const okRes = parseLimpiarMenuInicioOutput([
    'PASO|Anclados vacíos (LayoutModification.json con pinnedList []).',
    'PASO|Proceso del menú Inicio reiniciado (StartMenuExperienceHost).',
    'RESPALDO|C:\\Users\\Test\\AppData\\Local\\ChecklistSoporte\\respaldo-menu-inicio\\20261214-100000\\start2-20261214-100000.bin',
    'INICIO-OK',
  ].join('\n'));
  check('282 parseo OK con pasos/respaldo/cerrar sesión',
    okRes.ok === true && okRes.parcial === false && okRes.pasos.length === 2 &&
    okRes.respaldos.length === 1 && okRes.requiereCerrarSesion === true && okRes.error === '');
  const parcialRes = parseLimpiarMenuInicioOutput('PASO|Anclados vacíos.\nAVISO|No se pudo regenerar start2.bin.\nINICIO-PARCIAL');
  check('282 parseo parcial con avisos',
    parcialRes.ok === false && parcialRes.parcial === true && parcialRes.advertencias.length === 1);
  const errRes = parseLimpiarMenuInicioOutput('AVISO|Todo falló.\nINICIO-ERROR');
  check('282 parseo error', errRes.ok === false && errRes.parcial === false && !!errRes.error);

  let llamadas = 0;
  const noWin = await limpiarMenuInicio({
    platform: 'linux',
    runPsLong: async () => { llamadas++; return 'INICIO-OK'; },
  });
  check('282 limpiar en Linux no ejecuta nada',
    noWin.ok === false && llamadas === 0 && /solo.*Windows/i.test(noWin.error));
  let timeoutVisto = null;
  const winOk = await limpiarMenuInicio({
    platform: 'win32',
    runPsLong: async (s, t) => { llamadas++; timeoutVisto = t; return 'PASO|Anclados vacíos.\nINICIO-OK'; },
  });
  check('282 limpiar en Windows ejecuta con timeout 60s',
    winOk.ok === true && llamadas === 1 && timeoutVisto === 60000);
  const winErr = await limpiarMenuInicio({
    platform: 'win32',
    runPsLong: async () => { throw new Error('powershell caído'); },
  });
  check('282 limpiar con PS caído devuelve error estructurado',
    winErr.ok === false && winErr.parcial === false && /powershell caído/.test(winErr.error));

  // --- IPC main/preload ---
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  check('282 IPC desktop-limpiar-menu-inicio en main y preload',
    main.includes("ipcMain.handle('desktop-limpiar-menu-inicio'") &&
    preload.includes('limpiarMenuInicio:') && preload.includes("'desktop-limpiar-menu-inicio'"));

  console.log('\n== resumen 282 escritorio: ' + pass + ' pasaron, ' + fail + ' fallaron ==');
  if (fail) {
    console.log('Fallos: ' + failures.join(', '));
    process.exit(1);
  }
  process.exit(0);
})().catch((e) => {
  console.error('La prueba 282 rompió:', e);
  process.exit(1);
});
