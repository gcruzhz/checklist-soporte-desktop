// Preload de Checklist de Soporte 2.4.0 (Electron).
// Expone window.Desktop a la app web (www/index.html) sin darle acceso a
// Node: contextBridge + ipcRenderer. La app web ya sabe usarlo:
//  - btnDetectar llama a window.Desktop.detect()
//  - btnDetectar solo se muestra si window.Desktop existe
// Además deja respaldos de escritorio para los plugins Capacitor, que no
// existen en Electron (la app web ya trae sus propios respaldos web;
// estos parches solo hacen que esos respaldos funcionen bien aquí):
//  - window.open('blob:...') (respaldo de "Abrir" Excel) -> descarga del
//    archivo en vez de abrir una ventana en blanco.
//  - window.open('https://wa.me/...') (respaldo de WhatsApp) -> se abre
//    en el navegador del sistema.
//  - navigator.share no existe en Electron: la app web ya cae a wa.me.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('Desktop', {
  isDesktop: true,
  platform: process.platform,
  detect: () => ipcRenderer.invoke('desktop-detect'),
  // machineId determinista (2.3.3) -> Promise<string>. Lo usa el teléfono
  // para el bloqueo del botón "Detectar este equipo" por máquina.
  getMachineId: () => ipcRenderer.invoke('desktop-get-machine-id'),
  // Contraseña del usuario local de Windows (257): verificar la actual
  // y cambiarla. Las contraseñas solo viajan al proceso main; nunca se
  // guardan ni se mandan a la nube.
  verificarPasswordSistemas: (usuario, actual) => ipcRenderer.invoke('desktop-verificar-password-sistemas', usuario, actual),
  cambiarPasswordSistemas: (usuario, actual, nueva) => ipcRenderer.invoke('desktop-cambiar-password-sistemas', usuario, actual, nueva),
  // Actualizaciones de Windows (258): buscar las pendientes e
  // instalarlas (pide permiso de administrador). Nunca reinicia sola.
  buscarActualizaciones: () => ipcRenderer.invoke('desktop-buscar-actualizaciones'),
  instalarActualizaciones: () => ipcRenderer.invoke('desktop-instalar-actualizaciones'),
  // Solucionar problemas (274): diagnóstico y arreglos del chat.
  diagnosticarProblemas: (area, params) => ipcRenderer.invoke('desktop-diagnosticar-problemas', area, params || {}),
  // Solucionar problemas (276): revisiones en vivo de solo lectura.
  // La lista fija de revisiones permitidas vive en detect.js; aquí
  // solo viaja el id de la revisión y su parámetro.
  revisarEnVivo: (checkId, params) => ipcRenderer.invoke('desktop-revisar-en-vivo', checkId, params || {}),
  solucionarProblemas: (area, accion, params) => ipcRenderer.invoke('desktop-solucionar-problemas', area, accion, params || {}),
  // Técnico IA (285): catálogo cerrado, diagnóstico y reparación de
  // lista blanca. Solo viaja el id de la herramienta y sus parámetros
  // validados; nunca comandos. La aprobación se pide en el celular.
  tecnicoCatalogo: () => ipcRenderer.invoke('desktop-tecnico-ia-catalogo'),
  tecnicoDiagnosticar: (id, params) => ipcRenderer.invoke('desktop-tecnico-ia-diagnosticar', id, params || {}),
  tecnicoReparar: (id, params) => ipcRenderer.invoke('desktop-tecnico-ia-reparar', id, params || {}),
  tecnicoEstado: () => ipcRenderer.invoke('desktop-tecnico-ia-estado'),
  // Tickets Invgate (286): solo método/ruta de la lista cerrada +
  // datos; el main construye la URL y hace el HTTPS (sin CORS).
  invgatePeticion: (datos) => ipcRenderer.invoke('desktop-invgate-peticion', datos || {}),
  // AnyDesk (277): conectar con un equipo por su ID (9-10 dígitos).
  conectarAnydesk: (id) => ipcRenderer.invoke('desktop-conectar-anydesk', id),
  // Limpiar menú Inicio de Windows 11 (282): solo Windows; la
  // confirmación la pide la app antes de llamar.
  limpiarMenuInicio: () => ipcRenderer.invoke('desktop-limpiar-menu-inicio'),
  // Pantalla remota (277): listar pantallas y elegir cuál compartir.
  // El video lo sirve main con setDisplayMediaRequestHandler.
  listarPantallas: () => ipcRenderer.invoke('desktop-listar-pantallas'),
  elegirPantalla: (id) => ipcRenderer.invoke('desktop-elegir-pantalla', id),
  abrirUbicacion: (ruta) => ipcRenderer.invoke('desktop-abrir-ubicacion', ruta),
  openExternal: (url) => ipcRenderer.invoke('desktop-open-external', url),
});

// Parche de window.open: corre antes que los scripts de la página.
const originalOpen = window.open.bind(window);
window.open = function (url, target, features) {
  try {
    const u = String(url || '');
    if (u.startsWith('blob:')) {
      // Excel (u otro blob): descargar con nombre .xlsx en Descargas.
      const a = document.createElement('a');
      a.href = u;
      a.download = 'checklist.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return null;
    }
    if (/^https?:\/\//i.test(u)) {
      // wa.me y demás enlaces externos: navegador del sistema.
      ipcRenderer.invoke('desktop-open-external', u).catch(() => {});
      return null;
    }
  } catch (e) {
    /* si algo falla, se intenta el comportamiento normal */
  }
  return originalOpen(url, target, features);
};
