// Tests del transporte Invgate de escritorio (286): lista cerrada de
// endpoints, construcción de URL (nunca URL libre), form-urlencoded,
// Basic auth y errores sin token. Sin red real: transporte inyectado.
// Correr: node scripts/test-286-invgate.js
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const inv = require('../invgate-desktop');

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

async function main() {
  await test('lista cerrada: endpoints usados sí, accept/reject y rutas libres no', () => {
    assert.strictEqual(inv.endpointPermitido('GET', 'sd.version'), true);
    assert.strictEqual(inv.endpointPermitido('GET', 'incident'), true);
    assert.strictEqual(inv.endpointPermitido('GET', 'incidents.by.agent'), true);
    assert.strictEqual(inv.endpointPermitido('GET', 'incident.attributes.status'), true);
    assert.strictEqual(inv.endpointPermitido('GET', 'user.by'), true);
    assert.strictEqual(inv.endpointPermitido('POST', 'incident.comment'), true);
    assert.strictEqual(inv.endpointPermitido('PUT', 'incident.solution.accept'), false);
    assert.strictEqual(inv.endpointPermitido('PUT', 'incident.solution.reject'), false);
    assert.strictEqual(inv.endpointPermitido('GET', 'incident.comment'), false);
    assert.strictEqual(inv.endpointPermitido('POST', 'incident'), false);
    assert.strictEqual(inv.endpointPermitido('GET', '../sd.version'), false);
    assert.strictEqual(inv.endpointPermitido('GET', 'https://evil.example/x'), false);
  });

  await test('construirPeticion: URL de la instancia + /api/v1 + ruta con puntos', () => {
    const p = inv.construirPeticion({ metodo: 'GET', ruta: 'incident',
      instancia: 'https://lapi-it.sd.cloud.invgate.net/', usuario: 'api',
      token: 'token-286', query: { id: 6358, date_format: 'iso8601', comments: 'true' } });
    assert.strictEqual(p.url,
      'https://lapi-it.sd.cloud.invgate.net/api/v1/incident?id=6358&date_format=iso8601&comments=true');
    assert.strictEqual(p.cabeceras.Authorization,
      'Basic ' + Buffer.from('api:token-286', 'utf8').toString('base64'));
    assert.strictEqual(p.cuerpo, null);
  });

  await test('construirPeticion: comentario form-urlencoded con banderas 1/0', () => {
    const p = inv.construirPeticion({ metodo: 'POST', ruta: 'incident.comment',
      instancia: 'lapi-it.sd.cloud.invgate.net', token: 'token-286',
      form: { request_id: 6358, comment: 'lo reviso', author_id: 77,
        customer_visible: 1, is_solution: 0 } });
    assert.strictEqual(p.cuerpo,
      'request_id=6358&comment=lo%20reviso&author_id=77&customer_visible=1&is_solution=0');
    assert.strictEqual(p.cabeceras['Content-Type'], 'application/x-www-form-urlencoded');
    assert.strictEqual(p.cabeceras['Content-Length'], Buffer.byteLength(p.cuerpo));
  });

  await test('construirPeticion: sin token y ruta no permitida lanzan sin filtrar token', () => {
    assert.throws(() => inv.construirPeticion({ metodo: 'GET', ruta: 'sd.version', token: '' }),
      (e) => e.codigo === 'sin-token');
    assert.throws(() => inv.construirPeticion({ metodo: 'PUT',
        ruta: 'incident.solution.accept', token: 'token-secreto-286' }),
      (e) => e.codigo === 'ruta-no-permitida' && !e.message.includes('token-secreto-286'));
  });

  await test('instancia inválida cae a la de defecto; nunca URL libre', () => {
    const p = inv.construirPeticion({ metodo: 'GET', ruta: 'sd.version',
      instancia: 'evil.example@otro.example', token: 't' });
    assert.strictEqual(p.url, 'https://lapi-it.sd.cloud.invgate.net/api/v1/sd.version');
    assert.strictEqual(inv.normalizarInstancia('no es host'), '');
  });

  await test('invgatePeticion con transporte mock (sin red)', async () => {
    let vista = null;
    const resp = await inv.invgatePeticion(
      { metodo: 'GET', ruta: 'sd.version', token: 'token-286' },
      { transporte: async (p) => { vista = p; return { status: 200, cuerpo: '{"version":"9.9"}' }; } });
    assert.strictEqual(resp.status, 200);
    assert.strictEqual(vista.ruta, 'sd.version');
  });

  await test('IPC: handler registrado y errores como dato sin token', async () => {
    const handlers = {};
    const ipcFalso = { handle: (canal, fn) => { handlers[canal] = fn; } };
    inv.registrarCanalInvgate(ipcFalso, {
      transporte: async () => { const e = new Error('sin red'); e.codigo = 'red'; throw e; }
    });
    assert.strictEqual(typeof handlers['desktop-invgate-peticion'], 'function');
    const err = await handlers['desktop-invgate-peticion'](null,
      { metodo: 'GET', ruta: 'sd.version', token: 'token-secreto-286' });
    assert.strictEqual(err.errorCodigo, 'red');
    assert.ok(!JSON.stringify(err).includes('token-secreto-286'));
    const prohibido = await handlers['desktop-invgate-peticion'](null,
      { metodo: 'PUT', ruta: 'incident.solution.accept', token: 'token-secreto-286' });
    assert.strictEqual(prohibido.errorCodigo, 'ruta-no-permitida');
  });

  await test('main/preload/package: canal expuesto y archivo en build.files, versión 2.5.36', () => {
    const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
    const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
    const pkg = fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8');
    assert.ok(main.includes("require('./invgate-desktop')"));
    assert.ok(main.includes('registrarCanalInvgate(ipcMain)'));
    assert.ok(preload.includes('invgatePeticion'));
    assert.ok(preload.includes('desktop-invgate-peticion'));
    assert.ok(pkg.includes('"invgate-desktop.js"'));
    assert.ok(pkg.includes('"version": "2.5.36"'));
  });

  await test('www copiado: cliente Invgate y vista presentes', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
    assert.ok(html.includes('id="viewInvgate"'));
    assert.ok(html.includes('src="invgate/invgate-cliente.js"'));
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'www', 'invgate', 'invgate-cliente.js')));
  });

  console.log('RESULTADO: ' + pass + ' pass, ' + fail + ' fail');
  if (fallos.length) console.log(fallos.join('\n'));
  process.exitCode = fail ? 1 : 0;
}
main();
