import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import studentRoutes from '../routes/students.js';
import cameraRoutes from '../routes/camera.js';

const secret = 'test-secret';
const originalSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = secret;

const token = jwt.sign({
  userId: 'user-1',
  permissions: ['admin:users'],
  isSuperAdmin: true,
}, secret);
const activeUser = {
  id: 'user-1', username: 'test', full_name: 'Test',
  role_id: 'teacher', role_label: 'Professeur', is_active: true,
  is_super_admin: false, permissions: ['grades:view'],
};

test('authentification et erreurs de base de données', async t => {
  const originalQuery = pool.query;
  const app = express();
  app.use(express.json(), cookieParser());
  app.get('/session', requireAuth, (req, res) => res.json(req.user));
  app.use('/students', studentRoutes);
  app.use('/camera', cameraRoutes);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { Cookie: `token=${token}`, 'Content-Type': 'application/json' };

  try {
    await t.test('refuse les téléchargements de photos sans session', async () => {
      const response = await fetch(`${base}/camera/remove-bg`, { method: 'POST' });
      assert.equal(response.status, 401);
    });

    await t.test('utilise les permissions actuelles et non celles du jeton', async () => {
      pool.query = async () => ({ rows: [activeUser] });
      const response = await fetch(`${base}/session`, { headers });
      const session = await response.json();
      assert.equal(response.status, 200);
      assert.equal(session.isSuperAdmin, false);
      assert.deepEqual(session.permissions, ['grades:view']);
    });

    await t.test('refuse un compte désactivé', async () => {
      pool.query = async () => ({ rows: [{ ...activeUser, is_active: false }] });
      const response = await fetch(`${base}/session`, { headers });
      assert.equal(response.status, 401);
    });

    await t.test('signale une panne de base de données', async () => {
      pool.query = async () => { throw new Error('database unavailable'); };
      const response = await fetch(`${base}/session`, { headers });
      assert.equal(response.status, 500);
    });

    for (const method of ['POST', 'PUT']) {
      await t.test(`${method} élève signale les erreurs de recherche de famille`, async () => {
        let calls = 0;
        pool.query = async () => {
          if (calls++ === 0) return { rows: [activeUser] };
          throw new Error('database unavailable');
        };
        const path = method === 'POST' ? '/students' : '/students/student-1';
        const response = await fetch(`${base}${path}`, {
          method, headers, body: JSON.stringify({ parentInfo: { fatherPhone: '123' } }),
        });
        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), { message: 'Erreur serveur.' });
      });
    }
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
