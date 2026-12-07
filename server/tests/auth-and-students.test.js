import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import studentRoutes from '../routes/students.js';
import gradeRoutes from '../routes/grades.js';
import cameraRoutes from '../routes/camera.js';
import archiveRoutes from '../routes/archive.js';
import subjectRoutes from '../routes/subjects.js';
import remarksRoutes from '../routes/bulletin-remarks.js';
import classTeachersRoutes from '../routes/class-teachers.js';
import templateRoutes from '../routes/templates.js';
import chatRoutes from '../routes/chat.js';
import councilRoutes from '../routes/council-sessions.js';
import roleRoutes from '../routes/roles.js';
import userRoutes from '../routes/users.js';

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
  app.use('/grades', gradeRoutes);
  app.use('/camera', cameraRoutes);
  app.use('/archive', archiveRoutes);
  app.use('/subjects', subjectRoutes);
  app.use('/remarks', remarksRoutes);
  app.use('/class-teachers', classTeachersRoutes);
  app.use('/templates', templateRoutes);
  app.use('/chat', chatRoutes);
  app.use('/council', councilRoutes);
  app.use('/roles', roleRoutes);
  app.use('/users', userRoutes);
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

    await t.test('refuse les écritures sans permission sans accéder aux données', async () => {
      let queries = 0;
      pool.query = async () => { queries += 1; return { rows: [activeUser] }; };
      for (const [path, method] of [
        ['/students', 'POST'], ['/students/id', 'PUT'], ['/students/id', 'DELETE'],
        ['/grades', 'POST'], ['/grades/id', 'DELETE'], ['/archive', 'POST'],
        ['/subjects', 'POST'], ['/subjects/id', 'PUT'], ['/subjects/id', 'DELETE'],
        ['/subjects/reorder', 'PATCH'], ['/remarks/id/1', 'PUT'],
        ['/class-teachers/sully/6EME', 'PUT'], ['/templates/id', 'PUT'],
        ['/templates/id/reset', 'POST'], ['/council', 'POST'],
      ]) {
        const before = queries;
        const response = await fetch(`${base}${path}`, { method, headers, body: '{}' });
        assert.equal(response.status, 403, `${method} ${path}`);
        assert.equal(queries, before + 1, `${method} ${path} ne doit exécuter que la vérification de session`);
      }
    });

    await t.test('bloque les parents même si leur rôle inclut la lecture', async () => {
      pool.query = async () => ({ rows: [{ ...activeUser, role_id: 'parent', permissions: ['students:view', 'grades:view', 'bulletin:view'] }] });
      for (const [path, method] of [
        ['/students', 'GET'], ['/grades', 'GET'], ['/remarks/id/1', 'GET'],
        ['/remarks/batch', 'POST'], ['/chat', 'POST'], ['/council/abc', 'GET'],
      ]) {
        const response = await fetch(`${base}${path}`, {
          method, headers, ...(method === 'POST' ? { body: '{}' } : {}),
        });
        assert.equal(response.status, 403, `${method} ${path}`);
      }
    });

    await t.test('refuse la délégation de permissions supérieures', async () => {
      pool.query = async sql => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['admin:roles', 'admin:users'] }] };
        if (sql.includes('FROM roles')) return { rows: [{ permissions: ['admin:roles', 'grades:edit'] }] };
        throw new Error('Une écriture ne doit pas être exécutée.');
      };
      const role = await fetch(`${base}/roles`, { method: 'POST', headers, body: JSON.stringify({ name: 'test', label: 'Test', permissions: ['grades:edit'] }) });
      assert.equal(role.status, 403);
      const user = await fetch(`${base}/users`, { method: 'POST', headers, body: JSON.stringify({ username: 'test', fullName: 'Test', password: 'pass', roleId: 'privileged' }) });
      assert.equal(user.status, 403);
    });

    await t.test('filtre les notes par année, établissement et classe', async () => {
      let gradeQuery;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [activeUser] };
        gradeQuery = { sql, params };
        return { rows: [] };
      };
      const response = await fetch(`${base}/grades?year=2026-2027&school=sully&grade=6EME`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), []);
      assert.deepEqual(gradeQuery.params, ['2026-2027', 'sully', '6EME']);
      assert.match(gradeQuery.sql, /JOIN students/);
      assert.match(gradeQuery.sql, /s\.grade = \$3/);
    });

    await t.test('refuse un filtre de notes incomplet', async () => {
      pool.query = async () => ({ rows: [activeUser] });
      const response = await fetch(`${base}/grades?year=2026-2027`, { headers });
      assert.equal(response.status, 400);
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
          if (calls++ === 0) return { rows: [{ ...activeUser, permissions: ['students:create', 'students:edit'] }] };
          throw new Error('database unavailable');
        };
        const path = method === 'POST' ? '/students' : '/students/student-1';
        const response = await fetch(`${base}${path}`, {
          method, headers, body: JSON.stringify({ version: 1, parentInfo: { fatherPhone: '123' } }),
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
