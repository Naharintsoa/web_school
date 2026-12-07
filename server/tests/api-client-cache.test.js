import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ApiClient, ApiError } from '../../src/services/api/clientCore.ts';

async function withServer(run) {
  const app = express();
  app.use(express.json());
  const state = { value: 1, authorized: true, requests: [], holdRead: null, holdWrite: null, failWrite: false };
  app.use((req, res, next) => {
    const request = { method: req.method, etag: req.get('If-None-Match'), status: 0 };
    state.requests.push(request);
    res.on('finish', () => { request.status = res.statusCode; });
    next();
  });
  app.get('/api/students', async (_req, res) => {
    if (!state.authorized) return res.status(401).json({ message: 'Session expirée.' });
    const value = state.value;
    if (state.holdRead) await state.holdRead();
    return res.json([{ value }]);
  });
  app.post('/api/students', async (req, res) => {
    if (state.failWrite) return req.socket.destroy();
    if (state.holdWrite) await state.holdWrite();
    state.value = req.body.value;
    return res.json({ value: state.value });
  });

  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    await run(new ApiClient(baseUrl), state, baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('réutilise une réponse validée et détecte une modification extérieure', () => withServer(async (client, state) => {
  const first = await client.request('/students');
  first[0].value = 99;
  assert.deepEqual(await client.request('/students'), [{ value: 1 }]);
  assert.equal(state.requests[1].status, 304);
  assert.ok(state.requests[1].etag);

  state.value = 2;
  assert.deepEqual(await client.request('/students'), [{ value: 2 }]);
  assert.equal(state.requests[2].status, 200);
}));

test('un second client voit la modification lors de sa prochaine lecture', () => withServer(async (client, state, baseUrl) => {
  const second = new ApiClient(baseUrl);
  assert.deepEqual(await second.request('/students'), [{ value: 1 }]);
  await client.request('/students', { method: 'POST', body: JSON.stringify({ value: 7 }) });
  assert.deepEqual(await second.request('/students'), [{ value: 7 }]);
  assert.equal(state.requests.at(-1).status, 200);
}));

test('regroupe les lectures simultanées sans partager leurs objets', () => withServer(async (client, state) => {
  const gate = deferred();
  state.holdRead = () => gate.promise;
  const first = client.request('/students');
  const second = client.request('/students');
  gate.resolve();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(state.requests.length, 1);
  a[0].value = 42;
  assert.deepEqual(b, [{ value: 1 }]);
}));

test('invalide après une écriture et attend les écritures en cours', () => withServer(async (client, state) => {
  await client.request('/students');
  const gate = deferred();
  const started = deferred();
  state.holdWrite = () => { started.resolve(); return gate.promise; };
  const write = client.request('/students', { method: 'POST', body: JSON.stringify({ value: 3 }) });
  await started.promise;
  const read = client.request('/students');
  gate.resolve();
  await write;
  assert.deepEqual(await read, [{ value: 3 }]);
  assert.equal(state.requests.at(-1).etag, undefined);
}));

test('relance une lecture chevauchant une écriture', () => withServer(async (client, state) => {
  const gate = deferred();
  const started = deferred();
  state.holdRead = () => { started.resolve(); return gate.promise; };
  const read = client.request('/students');
  await started.promise;
  await client.request('/students', { method: 'POST', body: JSON.stringify({ value: 4 }) });
  state.holdRead = null;
  gate.resolve();
  assert.deepEqual(await read, [{ value: 4 }]);
  assert.equal(state.requests.filter(request => request.method === 'GET').length, 2);
}));

test('attend aussi les écritures démarrées pendant son attente', () => withServer(async (client, state) => {
  const gates = [deferred(), deferred()];
  const started = [deferred(), deferred()];
  let index = 0;
  state.holdWrite = () => {
    const current = index++;
    started[current].resolve();
    return gates[current].promise;
  };
  const first = client.request('/students', { method: 'POST', body: JSON.stringify({ value: 1 }) });
  await started[0].promise;
  const read = client.request('/students');
  const second = client.request('/students', { method: 'POST', body: JSON.stringify({ value: 2 }) });
  await started[1].promise;
  gates[0].resolve();
  await first;
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(state.requests.filter(request => request.method === 'GET').length, 0);
  gates[1].resolve();
  await second;
  assert.deepEqual(await read, [{ value: 2 }]);
}));

test('ne rejoue pas une écriture dont la réponse réseau est perdue', t => withServer(async (client, state) => {
  t.mock.method(console, 'error', () => {});
  state.failWrite = true;
  await assert.rejects(
    client.request('/students', { method: 'POST', body: JSON.stringify({ value: 3 }) }),
    /Connexion au serveur impossible/
  );
  assert.equal(state.requests.filter(request => request.method === 'POST').length, 1);
}));

test('ne restitue pas le cache après expiration de session', () => withServer(async (client, state) => {
  await client.request('/students');
  state.authorized = false;
  await assert.rejects(client.request('/students'), error => error instanceof ApiError && error.status === 401);
  state.authorized = true;
  await client.request('/students');
  assert.equal(state.requests.at(-1).etag, undefined);
}));
