'use strict';
/*
 * tecnico-ia-desktop.js — Técnico IA en el proceso main de Electron
 * (Checklist de Soporte 2.5.35). Listo para pegar en la raíz de
 * checklist-desktop/, junto a main.js/preload.js/detect.js.
 *
 * Qué hace: expone el ejecutor reconciliado (tecnico-ia/ejecutor/,
 * lista blanca cerrada, sin comandos libres) por IPC, con:
 *  - candado de UNA reparación a la vez (la segunda recibe OCUPADO),
 *  - machineId en cada registro (la misma PC que creó la sesión),
 *  - registro estructurado de cada diagnóstico/reparación/rechazo.
 *
 * Qué NO hace: no aprueba nada. La aprobación vive en Firestore
 * (celular) y la orquesta www; aquí solo se ejecuta lo que www pide
 * tras la aprobación registrada. Como segunda barrera, el ejecutor
 * vuelve a validar id/parámetros contra el catálogo cerrado.
 *
 * Uso en main.js (snippet exacto en SNIPPET-main-preload.md):
 *   const { crearTecnicoIA, registrarCanalesTecnicoIA } =
 *     require('./tecnico-ia-desktop');
 *   registrarCanalesTecnicoIA(ipcMain, crearTecnicoIA({ getMachineId }));
 */

function esObjetoPlano(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function crearTecnicoIA(opciones) {
  opciones = opciones || {};
  var ejecutor = opciones.ejecutor || require('./tecnico-ia/ejecutor');
  var getMachineId = typeof opciones.getMachineId === 'function'
    ? opciones.getMachineId : function () { return Promise.resolve(''); };
  var alRegistrar = typeof opciones.alRegistrar === 'function'
    ? opciones.alRegistrar : null;
  var ahora = typeof opciones.ahora === 'function' ? opciones.ahora : Date.now;

  var reparando = false;
  var machineIdCache = null;
  var registros = []; // últimos 100, sin stdout ni parámetros

  function machineId() {
    if (machineIdCache !== null) return Promise.resolve(machineIdCache);
    return Promise.resolve(getMachineId())
      .then(function (id) { machineIdCache = String(id || ''); return machineIdCache; })
      .catch(function () { machineIdCache = ''; return ''; });
  }

  function registrar(entrada) {
    registros.push(entrada);
    if (registros.length > 100) registros.splice(0, registros.length - 100);
    if (alRegistrar) {
      try { alRegistrar(entrada); } catch (e) { /* registro opcional */ }
    }
  }

  function validarEntrada(id, parametros) {
    if (typeof id !== 'string' || !id) {
      return { ok: false, disponible: false, id: String(id || ''),
        error: { codigo: 'ID_DESCONOCIDO', mensaje: 'Falta el id de la herramienta.' } };
    }
    if (parametros !== undefined && !esObjetoPlano(parametros)) {
      return { ok: false, disponible: false, id: id,
        error: { codigo: 'PARAMETRO_INVALIDO', mensaje: 'Los parámetros deben ser un objeto.' } };
    }
    return null;
  }

  function conRegistro(tipo, id, promesaResultado) {
    return machineId().then(function (mid) {
      return Promise.resolve(promesaResultado).then(function (r) {
        registrar({
          ts: new Date(ahora()).toISOString(),
          tipo: tipo, id: id, machineId: mid,
          plataforma: process.platform,
          ok: !!(r && r.ok),
          disponible: !r || r.disponible !== false,
          codigoSalida: r && r.codigoSalida !== undefined ? r.codigoSalida : null,
          duracionMs: r && r.duracionMs !== undefined ? r.duracionMs : null,
          errorCodigo: r && r.error ? (r.error.codigo || 'ERROR') : null
        });
        return r;
      });
    });
  }

  return {
    /* Catálogo cerrado con metadatos canon (riesgo/admin/reinicio,
     * plataformas y motivo si no está en Linux). */
    catalogo: function () {
      return ejecutor.listarCatalogo(process.platform);
    },

    diagnosticar: function (id, parametros) {
      var invalida = validarEntrada(id, parametros);
      if (invalida) return conRegistro('diagnostico', id, invalida);
      return conRegistro('diagnostico', id,
        ejecutor.diagnosticar(id, parametros || {}));
    },

    reparar: function (id, parametros) {
      var invalida = validarEntrada(id, parametros);
      if (invalida) return conRegistro('reparacion', id, invalida);
      if (reparando) {
        return conRegistro('reparacion', id, {
          ok: false, disponible: true, id: id, tipo: 'reparacion',
          plataforma: process.platform,
          error: { codigo: 'OCUPADO',
            mensaje: 'Ya hay una reparación en curso en esta PC. Espera a que termine.' }
        });
      }
      reparando = true;
      return conRegistro('reparacion', id,
        ejecutor.reparar(id, parametros || {}))
        .then(function (r) { reparando = false; return r; },
              function (e) { reparando = false; throw e; });
    },

    estado: function () {
      return machineId().then(function (mid) {
        return {
          plataforma: process.platform,
          machineId: mid,
          reparando: reparando,
          registros: registros.slice()
        };
      });
    }
  };
}

/* Canales IPC (patrón fino de main.js: validar poco y delegar).
 * Nombres desktop-tecnico-ia-* como pidió el diseño 2.5.35. */
function registrarCanalesTecnicoIA(ipcMain, tecnico) {
  ipcMain.handle('desktop-tecnico-ia-catalogo', async function () {
    return tecnico.catalogo();
  });
  ipcMain.handle('desktop-tecnico-ia-diagnosticar', async function (event, id, params) {
    return tecnico.diagnosticar(id, params || {});
  });
  ipcMain.handle('desktop-tecnico-ia-reparar', async function (event, id, params) {
    return tecnico.reparar(id, params || {});
  });
  ipcMain.handle('desktop-tecnico-ia-estado', async function () {
    return tecnico.estado();
  });
}

module.exports = {
  crearTecnicoIA: crearTecnicoIA,
  registrarCanalesTecnicoIA: registrarCanalesTecnicoIA
};
