import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import students from '../routes/students.js';
import grades from '../routes/grades.js';
import archive from '../routes/archive.js';

test('versions et archivage transactionnel : vérification des requêtes', async t => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-versions';
  const user = {
    id: 'manager', username: 'manager', full_name: 'Manager', role_id: 'gestionnaire',
    role_label: 'Gestionnaire', is_active: true, is_super_admin: false,
    permissions: ['students:view', 'students:create', 'students:edit', 'students:delete', 'archive:manage', 'grades:view', 'grades:edit'],
  };
  const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
  const headers = { Cookie: `token=${token}`, 'Content-Type': 'application/json' };
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/students', students);
  app.use('/grades', grades);
  app.use('/archive', archive);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await t.test('refuse une mise à jour sans version et une version obsolète', async () => {
      const queries = [];
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [user] };
        queries.push({ sql, params });
        if (sql.startsWith('SELECT family_id')) return { rows: [{ family_id: 'family' }] };
        return { rows: [] };
      };
      const missing = await fetch(`${base}/students/s1`, { method: 'PUT', headers, body: '{}' });
      assert.equal(missing.status, 428);
      assert.equal(queries.length, 0);
      const stale = await fetch(`${base}/students/s1`, {
        method: 'PUT', headers, body: JSON.stringify({ version: 1 }),
      });
      assert.equal(stale.status, 409);
      assert.match(queries.at(-1).sql, /version=\$23/);
      assert.equal(queries.at(-1).params.at(-1), 1);
    });

    await t.test('refuse une création ou modification de note devenue obsolète', async () => {
      const queries = [];
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [user] };
        queries.push({ sql, params });
        return { rows: [], rowCount: 0 };
      };
      const note = { id: 'g1', studentId: 's1', subjectId: 'math', subjectName: 'Math', term: 1, score: 12 };
      const missing = await fetch(`${base}/grades`, { method: 'POST', headers, body: JSON.stringify(note) });
      assert.equal(missing.status, 428);
      for (const version of [0, 1]) {
        const response = await fetch(`${base}/grades`, {
          method: 'POST', headers, body: JSON.stringify({ ...note, version }),
        });
        assert.equal(response.status, 409);
      }
      assert.match(queries[0].sql, /DO NOTHING/);
      assert.match(queries[1].sql, /version=\$12/);
      const deletion = await fetch(`${base}/grades?studentId=s1&subjectId=math&term=1`, {
        method: 'DELETE', headers: { ...headers, 'If-Match': '1' },
      });
      assert.equal(deletion.status, 409);
    });

    await t.test('conserve le cadrage lors du passage dans une nouvelle année', async () => {
      const crop = { zoom: 160, x: 25, y: 75 };
      let inserted;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [user] };
        if (sql.startsWith('SELECT * FROM students')) return { rows: [{
          id: 's1', first_name: 'Test', last_name: 'Élève', grade: 'CP', badge_photo_crop: crop,
        }] };
        if (sql.startsWith('SELECT id FROM students')) return { rows: [] };
        if (sql.trim().startsWith('INSERT INTO students')) { inserted = params; return { rows: [] }; }
        throw new Error(`Unexpected query: ${sql}`);
      };
      const response = await fetch(`${base}/students/promote`, {
        method: 'POST', headers,
        body: JSON.stringify({ fromYear: '2025-2026', toYear: '2026-2027', decisions: [{ studentId: 's1', decision: 'promoted' }] }),
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).promoted, 1);
      assert.deepEqual(inserted.at(-1), crop);
    });

    await t.test('archive les notes et supprime l’élève dans la même transaction', async () => {
      const calls = [];
      const student = { id: 's1', version: 3, first_name: 'Test', last_name: 'Élève', parent_info: {} };
      const grade = { id: 'g1', student_id: 's1', subject_id: 'math', term: 1, score: 12, version: 2 };
      pool.query = async () => ({ rows: [user] });
      pool.connect = async () => ({
        async query(sql, params) {
          calls.push({ sql, params });
          if (sql.startsWith('SELECT * FROM students')) return { rows: [student] };
          if (sql.startsWith('SELECT * FROM grades')) return { rows: [grade] };
          if (sql.startsWith('INSERT INTO archive')) return { rows: [{ student_id: 's1' }], rowCount: 1 };
          return { rows: [], rowCount: 1 };
        },
        release() {},
      });
      const response = await fetch(`${base}/students/s1`, {
        method: 'DELETE', headers: { ...headers, 'If-Match': '3' }, body: JSON.stringify({ reason: 'test' }),
      });
      assert.equal(response.status, 204);
      const insert = calls.find(call => call.sql.startsWith('INSERT INTO archive'));
      assert.deepEqual(JSON.parse(insert.params[3]), [grade]);
      assert.equal(calls[0].sql, 'BEGIN');
      assert.equal(calls.at(-1).sql, 'COMMIT');
      assert.ok(calls.find(call => call.sql.startsWith('DELETE FROM students')));
    });

    await t.test('annule une suppression si la fiche a changé', async () => {
      const calls = [];
      pool.query = async () => ({ rows: [user] });
      pool.connect = async () => ({
        async query(sql) {
          calls.push(sql);
          if (sql.startsWith('SELECT * FROM students')) return { rows: [{ id: 's1', version: 4 }] };
          return { rows: [] };
        },
        release() {},
      });
      const response = await fetch(`${base}/students/s1`, {
        method: 'DELETE', headers: { ...headers, 'If-Match': '3' }, body: '{}',
      });
      assert.equal(response.status, 409);
      assert.equal(calls.at(-1), 'ROLLBACK');
      assert.ok(!calls.some(sql => sql.startsWith('DELETE')));
    });

    await t.test('restaure la fiche et ses notes avant de retirer l’archive', async () => {
      const calls = [];
      const saved = {
        student: { id: 's1', version: 3, firstName: 'Test', lastName: 'Élève', parentInfo: {},
          badgePhotoCrop: { zoom: 150, x: 30, y: 80 } },
        grade_rows: [{ id: 'g1', student_id: 's1', subject_id: 'math', subject_name: 'Math',
          term: 1, score: 12, coefficient: 1, version: 2 }],
      };
      pool.query = async () => ({ rows: [user] });
      pool.connect = async () => ({
        async query(sql, params) {
          calls.push({ sql, params });
          if (sql.startsWith('SELECT * FROM archive')) return { rows: [saved] };
          if (sql.startsWith('INSERT INTO students')) return { rows: [{ id: 's1', version: 4, parent_info: {} }] };
          return { rows: [], rowCount: 1 };
        },
        release() {},
      });
      const response = await fetch(`${base}/archive/s1/restore`, { method: 'POST', headers });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).version, 4);
      assert.deepEqual(JSON.parse(calls.find(call => call.sql.startsWith('INSERT INTO students')).params.at(-1)),
        saved.student.badgePhotoCrop);
      assert.equal(calls.find(call => call.sql.startsWith('INSERT INTO grades')).params.at(-1), 3);
      assert.equal(calls.at(-1).sql, 'COMMIT');
      assert.ok(calls.findIndex(call => call.sql.startsWith('INSERT INTO grades')) <
        calls.findIndex(call => call.sql.startsWith('DELETE FROM archive')));
    });

    await t.test('conserve l’archive si une note ne peut être restaurée', async () => {
      const calls = [];
      pool.query = async () => ({ rows: [user] });
      pool.connect = async () => ({
        async query(sql) {
          calls.push(sql);
          if (sql.startsWith('SELECT * FROM archive')) return { rows: [{
            student: { id: 's1', firstName: 'Test', lastName: 'Élève' },
            grade_rows: [{ id: 'g1', student_id: 's1' }],
          }] };
          if (sql.startsWith('INSERT INTO students')) return { rows: [{ id: 's1' }] };
          if (sql.startsWith('INSERT INTO grades')) {
            const error = new Error('duplicate');
            error.code = '23505';
            throw error;
          }
          return { rows: [] };
        },
        release() {},
      });
      const response = await fetch(`${base}/archive/s1/restore`, { method: 'POST', headers });
      assert.equal(response.status, 409);
      assert.equal(calls.at(-1), 'ROLLBACK');
      assert.ok(!calls.some(sql => sql.startsWith('DELETE FROM archive')));
    });
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
