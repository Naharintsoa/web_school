import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { io as connect } from 'socket.io-client';
import { pool } from '../db.js';
import { createSession, sessions } from '../councilSessions.js';
import { attachSocketIO } from '../socketServer.js';
import { apiChangeMiddleware } from '../dataSync.js';
import { requireAnyPermission, requireAuth } from '../middleware/auth.js';

function once(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Délai dépassé : ${event}`)), 3000);
    socket.once(event, value => { clearTimeout(timer); resolve(value); });
  });
}

test('conseil : authentification, droits et contrôle de l’organisateur', async () => {
  const originalQuery = pool.query;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-council';
  const users = {
    owner: { id: 'owner', username: 'owner', full_name: 'Organisateur', role_id: 'professeur', role_label: 'Professeur', is_active: true, is_super_admin: false, permissions: ['grades:view', 'grades:edit', 'students:view', 'students:create', 'students:edit', 'students:delete'] },
    viewer: { id: 'viewer', username: 'viewer', full_name: 'Lecteur', role_id: 'professeur', role_label: 'Professeur', is_active: true, is_super_admin: false, permissions: ['grades:view', 'students:view'] },
    parent: { id: 'parent', username: 'parent', full_name: 'Parent', role_id: 'parent', role_label: 'Parent', is_active: true, is_super_admin: false, permissions: ['grades:view'] },
  };
  pool.query = async (_sql, params) => ({ rows: users[params[0]] ? [users[params[0]]] : [] });
  const app = express();
  const students = new Map();
  app.use(express.json());
  app.use(cookieParser());
  app.use(apiChangeMiddleware(app));
  app.get('/api/students/:id', requireAuth, requireAnyPermission('students:view'), (req, res) => {
    const student = students.get(req.params.id);
    if (!student) return res.sendStatus(404);
    return res.json(student);
  });
  app.post('/api/students', requireAuth, requireAnyPermission('students:create'), (req, res) => {
    const student = { id: 'student-1', name: req.body.name };
    students.set(student.id, student);
    return res.status(201).json(student);
  });
  app.put('/api/students/:id', requireAuth, requireAnyPermission('students:edit'), (req, res) => {
    const student = students.get(req.params.id);
    if (!student) return res.sendStatus(404);
    student.name = req.body.name;
    return res.json(student);
  });
  app.delete('/api/students/:id', requireAuth, requireAnyPermission('students:delete'), (req, res) => {
    if (!students.delete(req.params.id)) return res.sendStatus(404);
    return res.sendStatus(204);
  });
  const server = attachSocketIO(app, 'http://localhost:5173');
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  function client(userId) {
    const token = userId ? jwt.sign({ userId }, process.env.JWT_SECRET) : null;
    const socket = connect(base, {
      transports: ['websocket'], forceNew: true, reconnection: false,
      extraHeaders: token ? { Cookie: `token=${token}` } : {},
    });
    clients.push(socket);
    return socket;
  }
  async function syncClient(userId, clientId) {
    const socket = connect(`${base}/sync`, {
      transports: ['websocket'], forceNew: true, reconnection: false,
      extraHeaders: { Cookie: `token=${jwt.sign({ userId }, process.env.JWT_SECRET)}` },
      auth: { clientId },
    });
    clients.push(socket);
    const ready = once(socket, 'sync:ready');
    await once(socket, 'connect');
    await ready;
    return socket;
  }
  const tokenFor = userId => jwt.sign({ userId }, process.env.JWT_SECRET);
  const writeHeaders = (userId, clientId) => ({
    Cookie: `token=${tokenFor(userId)}`,
    'X-Client-Id': clientId,
    'Content-Type': 'application/json',
  });
  try {
    const anonymous = client(null);
    assert.match((await once(anonymous, 'connect_error')).message, /authentifié/i);
    const parent = client('parent');
    assert.match((await once(parent, 'connect_error')).message, /permission/i);

    const session = createSession({
      grade: '6EME', term: 1, schoolYear: '2026-2027',
      students: [{ id: 'student-1' }], ownerId: 'owner',
    });
    const owner = client('owner');
    await once(owner, 'connect');
    owner.emit('join-council', { sessionId: session.id, name: 'Faux nom', role: 'admin' });
    const ownerState = await once(owner, 'council-state');
    assert.equal(ownerState.participants[0].name, 'Organisateur');
    assert.equal(ownerState.participants[0].role, 'admin');

    const viewer = client('viewer');
    await once(viewer, 'connect');
    viewer.emit('join-council', { sessionId: session.id, role: 'admin' });
    const viewerState = await once(viewer, 'council-state');
    assert.equal(viewerState.participants.find(p => p.name === 'Lecteur').role, 'Professeur');
    viewer.emit('close-session', { sessionId: session.id });
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.notEqual(session.phase, 'closed');

    users.viewer.permissions = [];
    const disconnected = once(viewer, 'disconnect');
    viewer.emit('set-student', { sessionId: session.id, index: 0 });
    await disconnected;
    users.viewer.permissions = ['grades:view', 'students:view'];

    const syncAnonymous = connect(`${base}/sync`, {
      transports: ['websocket'], forceNew: true, reconnection: false,
    });
    clients.push(syncAnonymous);
    assert.match((await once(syncAnonymous, 'connect_error')).message, /authentifié/i);

    let syncViewer = await syncClient('viewer', 'test-sync-viewer');
    const syncOwner = await syncClient('owner', 'test-sync-owner');
    const ownerChanges = [];
    syncOwner.on('data:changed', change => ownerChanges.push(change));

    const peerChange = once(syncViewer, 'data:changed');
    const response = await fetch(`${base}/api/students`, {
      method: 'POST',
      headers: writeHeaders('owner', 'test-sync-owner'),
      body: JSON.stringify({ name: 'Élève initial' }),
    });
    assert.equal(response.status, 201);
    const createdChange = await peerChange;
    assert.equal(createdChange.resource, 'students');
    assert.deepEqual(Object.keys(createdChange).sort(), ['changedAt', 'resource']);
    assert.deepEqual(await (await fetch(`${base}/api/students/student-1`, {
      headers: { Cookie: `token=${tokenFor('viewer')}` },
    })).json(), { id: 'student-1', name: 'Élève initial' });

    const deniedUpdate = await fetch(`${base}/api/students/student-1`, {
      method: 'PUT',
      headers: writeHeaders('viewer', 'test-sync-viewer'),
      body: JSON.stringify({ name: 'Modification non autorisée' }),
    });
    assert.equal(deniedUpdate.status, 403);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(ownerChanges.length, 0);

    const updateChange = once(syncViewer, 'data:changed');
    const updateResponse = await fetch(`${base}/api/students/student-1`, {
      method: 'PUT',
      headers: writeHeaders('owner', 'test-sync-owner'),
      body: JSON.stringify({ name: 'Élève modifié' }),
    });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateChange).resource, 'students');
    assert.deepEqual(await (await fetch(`${base}/api/students/student-1`, {
      headers: { Cookie: `token=${tokenFor('viewer')}` },
    })).json(), { id: 'student-1', name: 'Élève modifié' });

    const deleteChange = once(syncViewer, 'data:changed');
    const deleteResponse = await fetch(`${base}/api/students/student-1`, {
      method: 'DELETE',
      headers: writeHeaders('owner', 'test-sync-owner'),
    });
    assert.equal(deleteResponse.status, 204);
    assert.equal((await deleteChange).resource, 'students');
    assert.equal((await fetch(`${base}/api/students/student-1`, {
      headers: { Cookie: `token=${tokenFor('viewer')}` },
    })).status, 404);

    const viewerDisconnected = once(syncViewer, 'disconnect');
    syncViewer.disconnect();
    await viewerDisconnected;
    const offlineWrite = await fetch(`${base}/api/students`, {
      method: 'POST',
      headers: writeHeaders('owner', 'test-sync-owner'),
      body: JSON.stringify({ name: 'Élève créé pendant la coupure' }),
    });
    assert.equal(offlineWrite.status, 201);
    syncViewer = await syncClient('viewer', 'test-sync-viewer');
    assert.deepEqual(await (await fetch(`${base}/api/students/student-1`, {
      headers: { Cookie: `token=${tokenFor('viewer')}` },
    })).json(), { id: 'student-1', name: 'Élève créé pendant la coupure' });

    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(ownerChanges.length, 0);
    sessions.delete(session.id);
  } finally {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => server.close(resolve));
    pool.query = originalQuery;
    await pool.end();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
