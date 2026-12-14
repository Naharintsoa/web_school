import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { apiChangeMiddleware } from '../dataSync.js';

async function withServer(run) {
  const events = [];
  const namespace = {
    emit: (event, payload) => events.push({ event, payload, room: null }),
    except: room => ({
      emit: (event, payload) => events.push({ event, payload, room }),
    }),
  };
  const app = express();
  app.locals.dataSync = namespace;
  app.use(apiChangeMiddleware(app));
  const mountedRouter = express.Router();
  mountedRouter.post('/', (_req, res) => res.status(201).json({ id: 'mounted-1' }));
  app.use('/api/mounted-students', mountedRouter);
  app.post('/api/students', (_req, res) => res.status(201).json({ id: 'student-1' }));
  app.put('/api/grades', (_req, res) => res.status(409).json({ message: 'Conflict.' }));
  app.get('/api/students', (_req, res) => res.json([]));
  app.post('/api/auth/login', (_req, res) => res.json({ ok: true }));

  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    await run(`http://127.0.0.1:${server.address().port}`, events);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('notifie une écriture réussie aux autres clients sans inclure son auteur', () => withServer(async (baseUrl, events) => {
  const response = await fetch(`${baseUrl}/api/students`, {
    method: 'POST',
    headers: { 'X-Client-Id': 'client-local' },
  });
  assert.equal(response.status, 201);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'data:changed');
  assert.equal(events[0].payload.resource, 'students');
  assert.equal(events[0].room, 'client:client-local');
}));

test('préserve le chemin API complet après le traitement d’un routeur monté', () => withServer(async (baseUrl, events) => {
  const response = await fetch(`${baseUrl}/api/mounted-students`, {
    method: 'POST',
    headers: { 'X-Client-Id': 'client-local' },
  });
  assert.equal(response.status, 201);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(events.length, 1);
  assert.equal(events[0].payload.resource, 'mounted-students');
  assert.equal(events[0].room, 'client:client-local');
}));

test('ne notifie pas les lectures, erreurs ni opérations d’authentification', () => withServer(async (baseUrl, events) => {
  await fetch(`${baseUrl}/api/students`);
  await fetch(`${baseUrl}/api/grades`, { method: 'PUT' });
  await fetch(`${baseUrl}/api/auth/login`, { method: 'POST' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, []);
}));
