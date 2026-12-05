# Parche escritorio 2.5.27: AnyDesk (conectar por ID) + pantalla remota.
# - detect.js: validarAnydeskId(id) y conectarAnydesk(id, deps) con
#   deps inyectables para pruebas ({platform, execFile, openExternal}).
#   En Windows intenta AnyDesk.exe <id> (execFile sin shell, argumento
#   único) y cae al esquema anydesk:<id>; fuera de Windows va directo
#   al esquema. Si nada abre (openExternal false o error), error claro
#   «AnyDesk no está instalado en esta PC.».
# - main.js: IPC desktop-conectar-anydesk (valida y delega en
#   conectarAnydesk), desktop-listar-pantallas y desktop-elegir-pantalla
#   (desktopCapturer); setDisplayMediaRequestHandler en createWindow
#   para servir la pantalla elegida (o la primera) al getDisplayMedia
#   del renderer — SOLO video, sin audio. El visor nunca controla nada.
# - preload.js: window.Desktop.conectarAnydesk / listarPantallas /
#   elegirPantalla.
# - package.json 2.5.26 -> 2.5.27.
# Uso: python3 patch_20277_desktop.py (corre desde scripts/)
import os

BASE = '/home/hatch/workspace/android/checklist-desktop'
MAIN = os.path.join(BASE, 'main.js')
PRE = os.path.join(BASE, 'preload.js')
DET = os.path.join(BASE, 'detect.js')
PKG = os.path.join(BASE, 'package.json')
main = open(MAIN, encoding='utf-8').read()
pre = open(PRE, encoding='utf-8').read()
det = open(DET, encoding='utf-8').read()
pkg = open(PKG, encoding='utf-8').read()


def rep_main(old, new, n=1):
    global main
    c = main.count(old)
    assert c == n, 'MAIN NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    main = main.replace(old, new)


def rep_pre(old, new, n=1):
    global pre
    c = pre.count(old)
    assert c == n, 'PRELOAD NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    pre = pre.replace(old, new)


def rep_det(old, new, n=1):
    global det
    c = det.count(old)
    assert c == n, 'DETECT NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    det = det.replace(old, new)


def rep_pkg(old, new, n=1):
    global pkg
    c = pkg.count(old)
    assert c == n, 'PKG NO ENCONTRADO x%d (esperado %d): %r' % (c, n, old[:140])
    pkg = pkg.replace(old, new)


# --- detect.js: validar + conectar AnyDesk (después de parseAnydeskConf).
rep_det(
    "  return {\n    id: idMatch ? idMatch[1] : '',\n    alias: /^\\S+@\\S+$/.test(alias) ? alias : '',\n  };\n}",
    "  return {\n    id: idMatch ? idMatch[1] : '',\n    alias: /^\\S+@\\S+$/.test(alias) ? alias : '',\n  };\n}\n\n"
    "// --- AnyDesk: conectar (277) ---\n"
    "// Valida el ID (9-10 dígitos, como parseAnydeskId). Devuelve true\n"
    "// solo con 9 o 10 dígitos exactos (sin letras ni espacios; los\n"
    "// espacios y guiones se ignoran antes de validar).\n"
    "function validarAnydeskId(id) {\n"
    "  return /^\\d{9,10}$/.test(String(id || '').replace(/\\D/g, ''));\n"
    "}\n\n"
    "// Lanza AnyDesk con el ID (277). deps inyectables para pruebas:\n"
    "// { platform, execFile, openExternal }. En Windows intenta\n"
    "// AnyDesk.exe <id> y cae al esquema anydesk:<id>; fuera de Windows\n"
    "// va directo al esquema. Si nada abre (openExternal devuelve false\n"
    "// o falla), error claro de que AnyDesk no está instalado. Nunca\n"
    "// ejecuta nada con el ID como shell (execFile sin shell, con el ID\n"
    "// como argumento único ya validado).\n"
    "async function conectarAnydesk(id, deps) {\n"
    "  const d = String(id || '').replace(/\\D/g, '');\n"
    "  if (!validarAnydeskId(d)) throw new Error('ID de AnyDesk inválido: deben ser 9 o 10 dígitos.');\n"
    "  const dep = deps || {};\n"
    "  const platform = dep.platform || process.platform;\n"
    "  const openExternal = dep.openExternal;\n"
    "  const execFileFn = dep.execFile;\n"
    "  if (platform === 'win32' && execFileFn) {\n"
    "    try {\n"
    "      await new Promise((resolve, reject) => {\n"
    "        execFileFn('AnyDesk.exe', [d], { windowsHide: true }, (err) => (err ? reject(err) : resolve()));\n"
    "      });\n"
    "      return { metodo: 'exe', id: d };\n"
    "    } catch (e) { /* cae al esquema anydesk:<id> */ }\n"
    "  }\n"
    "  try {\n"
    "    if (!openExternal) throw new Error('sin-openExternal');\n"
    "    const ok = await openExternal('anydesk:' + d);\n"
    "    if (ok === false) throw new Error('openExternal devolvió false');\n"
    "    return { metodo: 'url', id: d };\n"
    "  } catch (e) {\n"
    "    throw new Error('AnyDesk no está instalado en esta PC.');\n"
    "  }\n"
    "}")
rep_det("  parseAnydeskConf,\n", "  parseAnydeskConf,\n  validarAnydeskId,\n  conectarAnydesk,\n")

# --- main.js: imports.
rep_main(
    "const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');",
    "const { app, BrowserWindow, ipcMain, shell, dialog, desktopCapturer } = require('electron');")
rep_main(
    "const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones, diagnosticarProblemas, solucionarProblemas, revisarEnVivo } = require('./detect');",
    "const { detectMachine, detectChecks, getMachineId, verificarPasswordSistemas, cambiarPasswordSistemas, buscarActualizaciones, instalarActualizaciones, diagnosticarProblemas, solucionarProblemas, revisarEnVivo, validarAnydeskId, conectarAnydesk } = require('./detect');")
rep_main(
    "const fs = require('fs');",
    "const fs = require('fs');\nconst { execFile } = require('child_process');")
rep_main(
    "const isSmoke = !!process.env.CHECKLIST_DESKTOP_SMOKE;",
    "const isSmoke = !!process.env.CHECKLIST_DESKTOP_SMOKE;\n\n// Pantalla remota (277): id de la pantalla elegida en la vista remota\n// (null = la primera). Lo lee setDisplayMediaRequestHandler.\nlet pantallaRemotaId = null;")

# --- main.js: setDisplayMediaRequestHandler (antes de cargar la web).
rep_main(
    "  win.loadFile(path.join(__dirname, 'www', 'index.html'));",
    "  // Pantalla remota (277): servir la pantalla al getDisplayMedia del\n"
    "  // renderer. SOLO video, sin audio; la pantalla elegida en la vista\n"
    "  // remota o la primera pantalla. El visor nunca controla nada: esto\n"
    "  // solo entrega el video de la pantalla.\n"
    "  win.webContents.session.setDisplayMediaRequestHandler((request, callback) => {\n"
    "    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {\n"
    "      const elegida = sources.find((s) => s.id === pantallaRemotaId) || sources[0];\n"
    "      if (!elegida) { callback({}); return; }\n"
    "      callback({ video: elegida });\n"
    "    }).catch(() => callback({}));\n"
    "  });\n\n"
    "  win.loadFile(path.join(__dirname, 'www', 'index.html'));")

# --- main.js: IPC nuevos (después de desktop-open-external).
rep_main(
    "ipcMain.handle('desktop-open-external', async (event, url) => {\n"
    "  const u = String(url || '');\n"
    "  if (!/^https?:\\/\\//i.test(u)) throw new Error('URL no permitida');\n"
    "  await shell.openExternal(u);\n"
    "  return true;\n"
    "});",
    "ipcMain.handle('desktop-open-external', async (event, url) => {\n"
    "  const u = String(url || '');\n"
    "  if (!/^https?:\\/\\//i.test(u)) throw new Error('URL no permitida');\n"
    "  await shell.openExternal(u);\n"
    "  return true;\n"
    "});\n\n"
    "// AnyDesk (277): conectar con un equipo por su ID (9-10 dígitos).\n"
    "// La validación y el lanzamiento viven en detect.js (conectarAnydesk)\n"
    "// para poder probarlos en node; aquí solo se pasan las dependencias\n"
    "// reales de Electron.\n"
    "ipcMain.handle('desktop-conectar-anydesk', async (event, id) => {\n"
    "  if (!validarAnydeskId(id)) throw new Error('ID de AnyDesk inválido: deben ser 9 o 10 dígitos.');\n"
    "  return conectarAnydesk(id, { platform: process.platform, execFile, openExternal: (u) => shell.openExternal(u) });\n"
    "});\n\n"
    "// Pantalla remota (277): listar pantallas para elegir cuál compartir\n"
    "// y guardar la elegida (la sirve setDisplayMediaRequestHandler).\n"
    "ipcMain.handle('desktop-listar-pantallas', async () => {\n"
    "  const sources = await desktopCapturer.getSources({ types: ['screen'] });\n"
    "  return sources.map((s) => ({ id: s.id, name: s.name }));\n"
    "});\n"
    "ipcMain.handle('desktop-elegir-pantalla', async (event, id) => {\n"
    "  pantallaRemotaId = String(id || '') || null;\n"
    "  return true;\n"
    "});")

# --- preload.js: exponer los tres métodos nuevos.
rep_pre(
    "  solucionarProblemas: (area, accion, params) => ipcRenderer.invoke('desktop-solucionar-problemas', area, accion, params || {}),",
    "  solucionarProblemas: (area, accion, params) => ipcRenderer.invoke('desktop-solucionar-problemas', area, accion, params || {}),\n"
    "  // AnyDesk (277): conectar con un equipo por su ID (9-10 dígitos).\n"
    "  conectarAnydesk: (id) => ipcRenderer.invoke('desktop-conectar-anydesk', id),\n"
    "  // Pantalla remota (277): listar pantallas y elegir cuál compartir.\n"
    "  // El video lo sirve main con setDisplayMediaRequestHandler.\n"
    "  listarPantallas: () => ipcRenderer.invoke('desktop-listar-pantallas'),\n"
    "  elegirPantalla: (id) => ipcRenderer.invoke('desktop-elegir-pantalla', id),")

# --- package.json 2.5.26 -> 2.5.27.
rep_pkg('"version": "2.5.26"', '"version": "2.5.27"')

open(MAIN, 'w', encoding='utf-8').write(main)
open(PRE, 'w', encoding='utf-8').write(pre)
open(DET, 'w', encoding='utf-8').write(det)
open(PKG, 'w', encoding='utf-8').write(pkg)
print('escritorio 2.5.27 parcheado: main.js, preload.js, detect.js, package.json')
