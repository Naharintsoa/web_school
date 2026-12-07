import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { io as connect } from 'socket.io-client';
import { pool } from '../db.js';
import { createSession, sessions } from '../councilSessions.js';
import { attachSocketIO } from '../socketServer.js';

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
    owner: { id: 'owner', username: 'owner', full_name: 'Organisateur', role_id: 'professeur', role_label: 'Professeur', is_active: true, is_super_admin: false, permissions: ['grades:view', 'grades:edit'] },
    viewer: { id: 'viewer', username: 'viewer', full_name: 'Lecteur', role_id: 'professeur', role_label: 'Professeur', is_active: true, is_super_admin: false, permissions: ['grades:view'] },
    parent: { id: 'parent', username: 'parent', full_name: 'Parent', role_id: 'parent', role_label: 'Parent', is_active: true, is_super_admin: false, permissions: ['grades:view'] },
  };
  pool.query = async (_sql, params) => ({ rows: users[params[0]] ? [users[params[0]]] : [] });
  const server = attachSocketIO(express(), 'http://localhost:5173');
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
