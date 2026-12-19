'use strict';
/*
 * invgate-desktop.js — Transporte Invgate del proceso main (2.5.36).
 *
 * El renderer NO hace fetch a Invgate (CORS no documentado): manda
 * {metodo, ruta, instancia, usuario, token, query, form} por IPC y
 * aquí se valida contra una lista cerrada de endpoints y se hace el
 * HTTPS nativo. Nunca se acepta una URL libre: la URL se construye
 * aquí como https://{instancia}/api/v1/{ruta}. El token solo viaja
 * en el header Authorization; nunca se registra en consola ni va en
 * los errores que vuelven al renderer.
 *
 * incident.solution.accept/reject NO están permitidos a propósito:
 * la aceptación es del usuario en Invgate; la app solo la consulta.
 */
const https = require('https');

const INSTANCIA_DEFECTO = 'lapi-it.sd.cloud.invgate.net';

const ENDPOINTS_PERMITIDOS = [
  { metodo: 'GET', ruta: 'sd.version' },
  { metodo: 'GET', ruta: 'incident' },
  { metodo: 'GET', ruta: 'incidents.by.agent' },
  { metodo: 'GET', ruta: 'incident.attributes.status' },
  { metodo: 'GET', ruta: 'user.by' },
  { metodo: 'GET', ruta: 'user' },
  { metodo: 'POST', ruta: 'incident.comment' }
];

function endpointPermitido(metodo, ruta) {
  const m = String(metodo || '').toUpperCase();
  const r = String(ruta || '');
  return ENDPOINTS_PERMITIDOS.some((e) => e.metodo === m && e.ruta === r);
}

function normalizarInstancia(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s)) return '';
  return s;
}

function codificarForm(datos) {
  const partes = [];
  Object.keys(datos || {}).forEach((k) => {
    const v = datos[k];
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) {
      v.forEach((item) => {
        partes.push(encodeURIComponent(k + '[]') + '=' +
          encodeURIComponent(typeof item === 'boolean' ? (item ? '1' : '0') : String(item)));
      });
    } else {
      partes.push(encodeURIComponent(k) + '=' +
        encodeURIComponent(typeof v === 'boolean' ? (v ? '1' : '0') : String(v)));
    }
  });
  return partes.join('&');
}

/* Valida y construye la petición. Lanza Error con .codigo si algo
 * no cuadra (método/ruta fuera de la lista, instancia inválida,
 * sin token). El mensaje nunca lleva el token. */
function construirPeticion(datos) {
  datos = datos || {};
  const metodo = String(datos.metodo || '').toUpperCase();
  const ruta = String(datos.ruta || '');
  if (!endpointPermitido(metodo, ruta)) {
    const e = new Error('Esa operación de Invgate no está permitida en esta app.');
    e.codigo = 'ruta-no-permitida';
    throw e;
  }
  const instancia = normalizarInstancia(datos.instancia) || INSTANCIA_DEFECTO;
  const usuario = String(datos.usuario || 'api').trim() || 'api';
  const token = String(datos.token || '');
  if (!token) {
    const e = new Error('Invgate no está configurado: falta el token.');
    e.codigo = 'sin-token';
    throw e;
  }
  let url = 'https://' + instancia + '/api/v1/' + ruta;
  const qs = datos.query ? codificarForm(datos.query) : '';
  if (qs) url += '?' + qs;
  const cabeceras = {
    Authorization: 'Basic ' + Buffer.from(usuario + ':' + token, 'utf8').toString('base64'),
    Accept: 'application/json'
  };
  let cuerpo = null;
  if (datos.form) {
    cuerpo = codificarForm(datos.form);
    cabeceras['Content-Type'] = 'application/x-www-form-urlencoded';
    cabeceras['Content-Length'] = Buffer.byteLength(cuerpo);
  }
  const timeoutMs = Math.min(Math.max(Number(datos.timeoutMs) || 15000, 1000), 60000);
  return { metodo, ruta, instancia, url, cabeceras, cuerpo, timeoutMs };
}

/* HTTPS real. Devuelve {status, cuerpo} (cuerpo texto crudo; el
 * cliente www lo parsea). Errores de red/timeout con .codigo para
 * que el cliente los traduzca a español. Inyectable en tests. */
function peticionHttps(peticion, httpsImpl) {
  const impl = httpsImpl || https;
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = impl.request(peticion.url, {
        method: peticion.metodo,
        headers: peticion.cabeceras,
        timeout: peticion.timeoutMs
      }, (res) => {
        const trozos = [];
        res.on('data', (t) => trozos.push(t));
        res.on('end', () => resolve({
          status: res.statusCode || 0,
          cuerpo: Buffer.concat(trozos.map((t) => Buffer.isBuffer(t) ? t : Buffer.from(String(t)))).toString('utf8')
        }));
      });
    } catch (e) {
      const err = new Error('No se pudo preparar la llamada a Invgate.');
      err.codigo = 'red';
      reject(err);
      return;
    }
    req.on('timeout', () => {
      const err = new Error('Invgate tardó demasiado en responder.');
      err.codigo = 'timeout';
      req.destroy(err);
    });
    req.on('error', (e) => {
      if (e && e.codigo) { reject(e); return; }
      const err = new Error('No se pudo llegar a Invgate.');
      err.codigo = 'red';
      reject(err);
    });
    if (peticion.cuerpo) req.write(peticion.cuerpo);
    req.end();
  });
}

async function invgatePeticion(datos, deps) {
  deps = deps || {};
  const peticion = construirPeticion(datos);
  const transporte = deps.transporte || ((p) => peticionHttps(p, deps.httpsImpl));
  return transporte(peticion);
}

function registrarCanalInvgate(ipcMain, deps) {
  ipcMain.handle('desktop-invgate-peticion', async (event, datos) => {
    try {
      return await invgatePeticion(datos, deps);
    } catch (e) {
      /* Solo código + mensaje seguro de vuelta; nada de token ni
       * cabeceras. Va como dato (no throw) porque Electron no
       * conserva las propiedades extra de un Error por IPC; el
       * transporte www lo convierte en error tipado por .codigo. */
      return { errorCodigo: (e && e.codigo) || 'red',
        errorMensaje: e && e.message ? e.message : 'No se pudo llamar a Invgate.' };
    }
  });
}

module.exports = {
  INSTANCIA_DEFECTO,
  ENDPOINTS_PERMITIDOS,
  endpointPermitido,
  normalizarInstancia,
  codificarForm,
  construirPeticion,
  peticionHttps,
  invgatePeticion,
  registrarCanalInvgate
};
