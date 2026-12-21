// Checklist de Soporte 2.4.0 — app de escritorio (Electron).
// Carga el mismo www/index.html de checklist-cloud (copiado a ./www
// por scripts/copy-www.js; el original nunca se modifica) y expone
// window.Desktop.detect() al renderer mediante el preload.
'use strict';

const { app, BrowserWindow, ipcMain, shell, dialog, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones, diagnosticarProblemas, solucionarProblemas, revisarEnVivo, validarAnydeskId, conectarAnydesk, limpiarMenuInicio, seleccionarImpresoraZebra, construirHtmlEtiquetaZebra, opcionesImpresionEtiquetaZebra } = require('./detect');

const isSmoke = !!process.env.CHECKLIST_DESKTOP_SMOKE;

// Pantalla remota (277): id de la pantalla elegida en la vista remota
// (null = la primera). Lo lee setDisplayMediaRequestHandler.
let pantallaRemotaId = null;

// En este entorno la app corre como root: Chromium se niega a arrancar
// sin --no-sandbox. Solo se añade en ese caso; en un PC normal no aplica.
if (typeof process.getuid === 'function' && process.getuid() === 0) {
  app.commandLine.appendSwitch('no-sandbox');
}
// /dev/shm pequeño en VMs: que Chromium use /tmp en vez de fallar.
app.commandLine.appendSwitch('disable-dev-shm-usage');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'Checklist de Soporte',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Seguridad: la app web no debe abrir ventanas nuevas por su cuenta.
  // Los enlaces http(s) se abren en el navegador del sistema; el resto se deniega.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  // Descargas (respaldo de escritorio del "Abrir" de Excel): se guardan en
  // Descargas con su nombre, sin preguntar, para no bloquear el flujo.
  win.webContents.session.on('will-download', (event, item) => {
    const filename = item.getFilename() || 'checklist-descarga';
    const downloads = app.getPath('downloads');
    let savePath = path.join(downloads, filename);
    try {
      if (fs.existsSync(savePath)) {
        const ext = path.extname(filename);
        const base = path.basename(filename, ext);
        savePath = path.join(downloads, base + '-' + Date.now() + ext);
      }
    } catch (e) { /* se usa el nombre tal cual */ }
    item.setSavePath(savePath);
    item.once('done', (e, state) => {
      console.log('[Checklist Desktop] descarga ' + state + ': ' + savePath);
    });
  });

  win.webContents.on('render-process-gone', (event, details) => {
    console.error('[Checklist Desktop] el proceso del renderer terminó:', details.reason);
  });

  // Pantalla remota (277): servir la pantalla al getDisplayMedia del
  // renderer. SOLO video, sin audio; la pantalla elegida en la vista
  // remota o la primera pantalla. El visor nunca controla nada: esto
  // solo entrega el video de la pantalla.
  win.webContents.session.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      const elegida = sources.find((s) => s.id === pantallaRemotaId) || sources[0];
      if (!elegida) { callback({}); return; }
      callback({ video: elegida });
    }).catch(() => callback({}));
  });

  win.loadFile(path.join(__dirname, 'www', 'index.html'));

  if (isSmoke) {
    // Prueba de arranque (solo con CHECKLIST_DESKTOP_SMOKE=1): tras cargar,
    // comprueba que el login existe y es visible, que window.Desktop está
    // presente, toma una captura y cierra con código 0.
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const info = await win.webContents.executeJavaScript(
            '(' +
              function () {
                var loginView = document.getElementById('loginView');
                var loginForm = document.getElementById('loginForm');
                return {
                  title: document.title,
                  hasDesktop: !!window.Desktop,
                  hasDesktopDetect: !!(window.Desktop && window.Desktop.detect),
                  hasCapacitor: !!window.Capacitor,
                  loginViewHidden: loginView ? loginView.hidden : null,
                  loginFormPresent: !!loginForm,
                  loginEmailPresent: !!document.getElementById('loginEmail'),
                  splashPresent: !!document.getElementById('splash'),
                  bodyTextStart: (document.body.innerText || '').slice(0, 120),
                };
              }.toString() +
              ')()',
            true
          );
          console.log('[Checklist Desktop] SMOKE ' + JSON.stringify(info));
          const shotPath = process.env.CHECKLIST_DESKTOP_SMOKE_SHOT || '/tmp/checklist-desktop-smoke.png';
          const image = await win.webContents.capturePage();
          fs.writeFileSync(shotPath, image.toPNG());
          console.log('[Checklist Desktop] SMOKE captura guardada en ' + shotPath);
          app.exit(0);
        } catch (e) {
          console.error('[Checklist Desktop] SMOKE falló:', e && e.message ? e.message : e);
          app.exit(2);
        }
      }, 8000);
    });
  }

  return win;
}

ipcMain.handle('desktop-detect', async () => {
  const machine = await detectMachine();
  const { checks, detalles, versiones, anydeskId, anydeskAlias } = await detectChecks({ serial: machine.serie });
  // Objeto plano: la app web hace Object.assign({}, info) y pasa todo a
  // Cloud.reportDetected, así que checks, detalles y versiones van como
  // propiedades junto a los campos del equipo (no como objeto anidado
  // aparte). discoTipo, ip e ipTipo ya vienen dentro de `machine` (nivel
  // superior, junto a cpu/ramGB/discoGB); discoTipo se repite explícito
  // aquí para dejar claro en el contrato que va al nivel superior.
  // anydeskId / anydeskAlias también van al nivel superior, junto a la
  // información de la máquina, solo cuando se determinaron (si AnyDesk
  // no está instalado o no se pudo leer el ID, no van).
  return {
    ...machine,
    checks,
    detalles,
    versiones,
    discoTipo: machine.discoTipo,
    ...(anydeskId ? { anydeskId } : {}),
    ...(anydeskAlias ? { anydeskAlias } : {}),
  };
});

// machineId determinista (2.3.3): el teléfono lo usa para el bloqueo del
// botón "Detectar este equipo" por máquina. Contrato exacto:
// window.Desktop.getMachineId() -> Promise<string>.
ipcMain.handle('desktop-get-machine-id', async () => getMachineId());

// Contraseña del usuario local de Windows (257). Las contraseñas nunca
// se guardan ni se registran: solo viajan del renderer al proceso main
// y de ahí a PowerShell, en esta PC.
ipcMain.handle('desktop-verificar-password-sistemas', async (event, usuario, actual) => verificarPasswordSistemas({}, usuario, actual));
ipcMain.handle('desktop-cambiar-password-sistemas', async (event, usuario, actual, nueva) => cambiarPasswordSistemas({}, usuario, actual, nueva));

// Actualizaciones de Windows (258): búsqueda e instalación con la API
// WUA. La instalación pide permiso de administrador si hace falta; la
// app nunca reinicia sola (solo avisa si Windows pide reinicio).
ipcMain.handle('desktop-buscar-actualizaciones', async () => buscarActualizaciones({}));
ipcMain.handle('desktop-instalar-actualizaciones', async () => instalarActualizaciones({}));

// Solucionar problemas (274): diagnóstico y arreglos del chat. La
// confirmación ya la pidió el chat (modal showConfirm) antes de llamar.
ipcMain.handle('desktop-diagnosticar-problemas', async (event, area, params) => diagnosticarProblemas(area, params, {}));
ipcMain.handle('desktop-revisar-en-vivo', async (event, checkId, params) => revisarEnVivo(checkId, params, {}));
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

ipcMain.handle('desktop-open-external', async (event, url) => {
  const u = String(url || '');
  if (!/^https?:\/\//i.test(u)) throw new Error('URL no permitida');
  await shell.openExternal(u);
  return true;
});

// AnyDesk (277): conectar con un equipo por su ID (9-10 dígitos).
// La validación y el lanzamiento viven en detect.js (conectarAnydesk)
// para poder probarlos en node; aquí solo se pasan las dependencias
// reales de Electron.
ipcMain.handle('desktop-conectar-anydesk', async (event, id) => {
  if (!validarAnydeskId(id)) throw new Error('ID de AnyDesk inválido: deben ser 9 o 10 dígitos.');
  return conectarAnydesk(id, { platform: process.platform, execFile, openExternal: (u) => shell.openExternal(u) });
});

// Limpiar menú Inicio de Windows 11 (282): la confirmación ya la
// pidió la app (modal showConfirm) antes de llamar. Sin UAC: cambios
// del usuario actual con respaldo recuperable (ver detect.js).
ipcMain.handle('desktop-limpiar-menu-inicio', async () => limpiarMenuInicio({ platform: process.platform }));

// Pantalla remota (277): listar pantallas para elegir cuál compartir
// y guardar la elegida (la sirve setDisplayMediaRequestHandler).
ipcMain.handle('desktop-listar-pantallas', async () => {
  const sources = await desktopCapturer.getSources({ types: ['screen'] });
  return sources.map((s) => ({ id: s.id, name: s.name }));
});
ipcMain.handle('desktop-elegir-pantalla', async (event, id) => {
  pantallaRemotaId = String(id || '') || null;
  return true;
});

// Impresión directa de etiqueta a la Zebra GC420t (293): ventana
// oculta de 56 × 25 mm e impresión silenciosa por el driver del
// sistema a la Zebra encontrada por nombre. Si no aparece y no se
// pidió diálogo, no imprime nada y lo reporta para que la app
// avise y ofrezca el diálogo normal.
ipcMain.handle('desktop-imprimir-etiqueta-zebra', async (event, payload) => {
  const datos = payload || {};
  const usarDialogo = !!datos.usarDialogo;
  const win = new BrowserWindow({
    width: 212,
    height: 95,
    show: false,
    title: 'Etiqueta de inventario',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  try {
    const html = construirHtmlEtiquetaZebra(datos);
    await win.loadURL('data:text/html;charset=utf-8,' +
      encodeURIComponent(html));
    let impresoras = [];
    try {
      impresoras = await win.webContents.getPrintersAsync();
    } catch (e) {
      impresoras = [];
    }
    const zebra = seleccionarImpresoraZebra(impresoras);
    if (!zebra && !usarDialogo) {
      return {
        ok: false,
        razon: 'zebra-no-encontrada',
        impresoras: impresoras.map((p) => p.displayName || p.name || '')
          .filter(Boolean),
      };
    }
    const opciones = opcionesImpresionEtiquetaZebra(
      usarDialogo ? null : zebra, usarDialogo);
    const resultado = await new Promise((resolve) => {
      let terminado = false;
      const terminar = (r) => {
        if (!terminado) { terminado = true; resolve(r); }
      };
      const limite = usarDialogo ? 5 * 60 * 1000 : 30 * 1000;
      const temporizador = setTimeout(() => terminar({
        ok: false, razon: 'error',
        error: 'La impresora no respondió a tiempo.',
      }), limite);
      try {
        win.webContents.print(opciones, (success, failureReason) => {
          clearTimeout(temporizador);
          if (success) {
            terminar({
              ok: true,
              impresora: usarDialogo
                ? 'la impresora elegida'
                : (zebra.displayName || zebra.name),
              dialogo: usarDialogo,
            });
          } else if (/cancel/i.test(String(failureReason || ''))) {
            terminar({ ok: false, razon: 'cancelado' });
          } else {
            terminar({
              ok: false, razon: 'error',
              error: String(failureReason || 'error de impresión'),
            });
          }
        });
      } catch (e) {
        clearTimeout(temporizador);
        terminar({
          ok: false, razon: 'error',
          error: e && e.message ? e.message : 'error al imprimir',
        });
      }
    });
    return resultado;
  } catch (e) {
    return {
      ok: false, razon: 'error',
      error: e && e.message ? e.message : 'error al imprimir',
    };
  } finally {
    if (!win.isDestroyed()) win.close();
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
